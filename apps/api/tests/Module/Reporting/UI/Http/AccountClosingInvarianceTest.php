<?php

declare(strict_types=1);

namespace App\Tests\Module\Reporting\UI\Http;

use App\Module\Identity\Domain\PasswordHasher;
use App\Module\Reporting\Application\MonthlyKpi;
use App\Tests\Support\FreezesApplicationClock;
use App\Tests\Support\PortfolioFixture;
use App\Tests\Support\WorkspaceFixture;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;
use PHPUnit\Framework\Attributes\DataProvider;
use Psr\Cache\CacheItemPoolInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

/**
 * Closing an account says what happens after its closing day, and nothing about the days before it.
 * Every dated read of the application is therefore answered twice, before and after the closing
 * through the API, and has to come back identical up to and including the closing day.
 */
final class AccountClosingInvarianceTest extends WebTestCase
{
    use FreezesApplicationClock;

    private const string CURRENT = '00000000-0000-7000-8000-0000000000a1';
    private const string LEAVING = '00000000-0000-7000-8000-0000000000a2';
    private const string KEPT = '00000000-0000-7000-8000-0000000000a3';
    private const string GROUP = '00000000-0000-7000-8000-0000000000b1';
    private const string SALARY = '00000000-0000-7000-8000-0000000000c1';
    private const string FOOD = '00000000-0000-7000-8000-0000000000c2';
    private const string INTEREST = '00000000-0000-7000-8000-0000000000c3';

    private KernelBrowser $client;
    private Connection $connection;
    private WorkspaceFixture $fixture;
    private int $sequence = 0;

    protected function setUp(): void
    {
        WorkspaceFixture::requireDatabase();
        $this->client = self::createClient();
        $connection = self::getContainer()->get(Connection::class);
        self::assertInstanceOf(Connection::class, $connection);
        $this->connection = $connection;
        $this->fixture = new WorkspaceFixture($connection);
        $this->fixture->reset();
        $pool = self::getContainer()->get('cache.rate_limiter');
        self::assertInstanceOf(CacheItemPoolInterface::class, $pool);
        $pool->clear();
        $hasher = self::getContainer()->get(PasswordHasher::class);
        self::assertInstanceOf(PasswordHasher::class, $hasher);
        $this->fixture->seed($hasher);
        $this->freezeApplicationClock(self::FROZEN_INSTANT);
    }

    protected function tearDown(): void
    {
        $this->fixture->reset();
        parent::tearDown();
    }

    /** @return iterable<string, array{string, string, bool}> */
    public static function closings(): iterable
    {
        yield 'emptied savings account, last day of a month' => [self::LEAVING, '2026-06-30', true];
        yield 'emptied savings account, eve of the running month' => [self::LEAVING, '2026-08-31', true];
        yield 'emptied savings account, middle of a month' => [self::LEAVING, '2026-06-17', true];
        yield 'savings account closed with money left' => [self::LEAVING, '2026-06-30', false];
        yield 'current account' => [self::CURRENT, '2026-06-30', false];
    }

    #[DataProvider('closings')]
    public function testClosingAnAccountChangesNoFigureUpToItsClosingDay(string $account, string $closedOn, bool $emptied): void
    {
        $this->seedLedger($closedOn, $emptied, self::CURRENT === $account);

        $this->assertClosingIsInvisible($account, $closedOn, [
            ...self::datedReads($account, $closedOn),
            // Nothing leaves with an empty account, so the year it closed in does not move either.
            ...($emptied ? ['/api/v1/reports/annual/2026', '/api/v1/reports/multi-year?from=2025&to=2026'] : []),
        ]);
    }

    public function testClosingAPortfolioChangesNoFigureUpToItsClosingDay(): void
    {
        $this->seedLedger('2026-06-30', true, false);
        $portfolio = new PortfolioFixture($this->connection);
        $portfolio->account(label: 'Titres', openedOn: '2025-01-01');
        $this->connection->update('account_financial_accounts', ['include_in_net_worth' => 'true', 'primary_group_id' => self::GROUP], ['id' => PortfolioFixture::ACCOUNT]);
        $portfolio->instrument();
        $uri = '/api/v1/accounts/'.PortfolioFixture::ACCOUNT;
        $this->write('POST', $uri.'/portfolio-operations', ['type' => 'DEPOSIT', 'tradeDate' => '2026-03-02', 'grossAmount' => ['value' => '500.00', 'assetCode' => 'EUR']]);
        $this->write('POST', $uri.'/portfolio-operations', [
            'type' => 'BUY', 'tradeDate' => '2026-03-03', 'instrumentId' => PortfolioFixture::ETF,
            'quantity' => '4', 'unitPrice' => '100.00', 'grossAmount' => ['value' => '400.00', 'assetCode' => 'EUR'],
        ]);
        foreach (['2026-04-30' => '110.00', '2026-05-31' => '90.00', '2026-06-30' => '120.00'] as $day => $price) {
            $this->write('POST', $uri.'/portfolio-valuations', [
                'valuedOn' => $day, 'detail' => 'POSITIONS',
                'prices' => [['instrumentId' => PortfolioFixture::ETF, 'price' => $price, 'priceDate' => $day]],
            ]);
        }

        $this->assertClosingIsInvisible(PortfolioFixture::ACCOUNT, '2026-06-30', [
            ...self::datedReads(PortfolioFixture::ACCOUNT, '2026-06-30'),
            '/api/v1/holdings',
            '/api/v1/holdings/history?by=ACCOUNT',
            '/api/v1/holdings/history?by=INSTRUMENT',
            $uri.'/portfolio-operations',
            $uri.'/portfolio-valuations',
            $uri.'/portfolio-positions?asOf=2026-06-30',
            $uri.'/portfolio-summary?asOf=2026-06-30',
            $uri.'/portfolio-allocation?asOf=2026-06-30',
            $uri.'/portfolio-performance/annual?year=2026',
        ]);
    }

    /** @param list<string> $uris */
    private function assertClosingIsInvisible(string $account, string $closedOn, array $uris): void
    {
        $before = [];
        foreach ($uris as $uri) {
            $before[$uri] = $this->read($uri);
        }

        $this->close($account, $closedOn);

        $changes = [];
        foreach ($uris as $uri) {
            $differences = self::differences($before[$uri], $this->read($uri));
            if ([] !== $differences) {
                $changes[$uri] = $differences;
            }
        }
        self::assertSame([], $changes);
    }

    /** @return list<string> every read that speaks of the days up to the closing one */
    private static function datedReads(string $account, string $closedOn): array
    {
        $closing = new \DateTimeImmutable($closedOn);
        $closingMonth = $closing->format('Y-m');
        $last = $closing->format('t') === $closing->format('d')
            ? $closingMonth
            : $closing->modify('first day of last month')->format('Y-m');
        $months = array_filter(
            ['2025-11', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08'],
            static fn (string $month): bool => $month <= $last,
        );
        $uris = [
            '/api/v1/reports/monthly/bounds',
            '/api/v1/reports/annual/2025',
            '/api/v1/reports/flows?from=2026-04&to='.$last.'&mode=TOTAL',
            '/api/v1/reports/flows?from=2026-04&to='.$last.'&mode=MONTHLY_AVERAGE',
            // A flow names the account whatever became of it, in the closing month as in the next ones.
            '/api/v1/reports/flows?from=2026-04&to=2026-09&mode=TOTAL&incompleteMonths=include',
            '/api/v1/reports/monthly/ledger?month='.$closingMonth,
            '/api/v1/reports/monthly/flows?month='.$closingMonth,
            '/api/v1/net-worth/history?asOf='.$closedOn.'&months=6',
            '/api/v1/accounts/'.$account.'/balances',
            '/api/v1/accounts/'.$account.'/valuation-history?from=2026-01-01&to='.$closedOn,
            '/api/v1/transactions?from=2026-01-01&to=2026-09-16',
            '/api/v1/transactions/count?from=2026-01-01&to=2026-09-16',
            '/api/v1/transactions/facets?from=2026-01-01&to=2026-09-16',
            '/api/v1/goals/evaluations?from=2026-04&to='.$last.'&granularity=MONTH',
        ];
        foreach ($months as $month) {
            $uris[] = '/api/v1/reports/monthly?month='.$month;
            $uris[] = '/api/v1/reports/monthly/recap?month='.$month;
            $uris[] = '/api/v1/reports/monthly/ledger?month='.$month;
            $uris[] = '/api/v1/reports/monthly/flows?month='.$month;
            $uris[] = '/api/v1/reports/monthly/ledger/account/'.$account.'/movements?month='.$month;
            $uris[] = '/api/v1/periods/'.$month;
            foreach (MonthlyKpi::cases() as $kpi) {
                $uris[] = '/api/v1/reports/monthly/'.$kpi->value.'/explain?month='.$month;
            }
        }
        foreach (['2026-04-30', '2026-06-10', $closedOn] as $day) {
            $uris[] = '/api/v1/net-worth?asOf='.$day;
            $uris[] = '/api/v1/account-groups/'.self::GROUP.'/composition?asOf='.$day;
            $uris[] = '/api/v1/accounts/overview/composition?asOf='.$day;
            $uris[] = '/api/v1/accounts/overview?includeClosed=true&asOf='.$day;
            $uris[] = '/api/v1/accounts/overview/'.self::GROUP.'/accounts?includeClosed=true&asOf='.$day;
            $uris[] = '/api/v1/accounts?includeClosed=true&asOf='.$day;
            $uris[] = '/api/v1/goals/emergency-fund?asOf='.$day;
            $uris[] = '/api/v1/accounts/'.$account.'/valuation?asOf='.$day;
        }

        return array_values(array_unique($uris));
    }

    /** @return list<string> */
    private static function differences(mixed $before, mixed $after, string $path = ''): array
    {
        if (!is_array($before) || !is_array($after)) {
            return $before === $after ? [] : [$path.': '.json_encode($before).' => '.json_encode($after)];
        }
        $found = [];
        foreach (array_keys($before + $after) as $key) {
            // The closing itself, and the valuations no longer expected after it, are all that may show.
            if (in_array($key, ['closedOn', 'version', 'dueMonths'], true) || ('status' === $key && 'CLOSED' === ($after[$key] ?? null))) {
                continue;
            }
            if (!array_key_exists($key, $before)) {
                $found[] = $path.'.'.$key.': added '.substr((string) json_encode($after[$key]), 0, 160);
            } elseif (!array_key_exists($key, $after)) {
                $found[] = $path.'.'.$key.': removed '.substr((string) json_encode($before[$key]), 0, 160);
            } else {
                $found = [...$found, ...self::differences($before[$key], $after[$key], $path.'.'.$key)];
            }
        }

        return $found;
    }

    private function seedLedger(string $closedOn, bool $emptied, bool $quietAfter): void
    {
        $this->connection->insert('account_groups', [
            'id' => self::GROUP, 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'label' => 'Réserves',
            'sort_order' => 0, 'depth' => 1, 'version' => 1,
            'created_at' => '2025-01-01 12:00:00+00', 'updated_at' => '2025-01-01 12:00:00+00',
        ]);
        $this->account(self::CURRENT, 'Quotidien', 'CURRENT');
        $this->account(self::LEAVING, 'Réserve A', 'SAVINGS');
        $this->account(self::KEPT, 'Réserve B', 'SAVINGS');
        $this->category(self::SALARY, 'INCOME', 'Revenus');
        $this->category(self::FOOD, 'EXPENSE', 'Courses');
        $this->category(self::INTEREST, 'INCOME', 'Produits');
        foreach ([self::CURRENT => '700.00', self::LEAVING => '300.00', self::KEPT => '100.00'] as $account => $amount) {
            $this->snapshot($account, '2025-12-31', $amount);
        }
        foreach (['2025-11', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'] as $month) {
            if ($quietAfter && $month.'-05' > $closedOn) {
                continue;
            }
            $this->transaction(self::CURRENT, $month.'-05', '1000.00', 'INCOME', self::SALARY);
            $this->transaction(self::CURRENT, $month.'-06', '-400.00', 'EXPENSE', self::FOOD);
            $this->transfer(self::CURRENT, self::KEPT, $month.'-07', '20.00');
            if ($month.'-08' <= $closedOn) {
                $this->transfer(self::CURRENT, self::LEAVING, $month.'-08', '50.00');
            }
        }
        $this->transaction(self::LEAVING, '2026-06-09', '5.00', 'INCOME', self::INTEREST);
        $this->transfer(self::LEAVING, self::KEPT, '2026-06-10', '30.00');
        foreach ([['NET_SAVINGS_TRANSFERS', 'WORKSPACE', null], ['NET_WORTH', 'WORKSPACE', null], ['ACCOUNT_BALANCE', 'ACCOUNT', self::LEAVING], ['ACCOUNT_CONTRIBUTIONS', 'ACCOUNT', self::LEAVING]] as [$metric, $scope, $reference]) {
            $this->goal($metric, $scope, $reference);
        }
        if ($emptied) {
            // 300.00 on 31 December + 50.00 in each month since April + 5.00 - 30.00: 425.00 in June, 525.00 in August.
            $this->transfer(self::LEAVING, self::CURRENT, $closedOn, $closedOn > '2026-08-01' ? '525.00' : '425.00');
            $this->snapshot(self::LEAVING, $closedOn, '0.00');
        }
    }

    private function close(string $account, string $closedOn): void
    {
        $this->client->request('GET', '/api/v1/accounts/'.$account);
        self::assertResponseIsSuccessful();
        $view = $this->decode();
        $body = ['closedOn' => $closedOn, 'isPrimary' => false];
        foreach (['label', 'institution', 'maskedIdentifier', 'primaryGroupId', 'kind', 'productCode', 'productModelId', 'valuationMode', 'liquidityLevel', 'includeInNetWorth', 'includeInEmergencyFund', 'openedOn', 'version'] as $field) {
            $body[$field] = $view[$field] ?? null;
        }
        $this->write('PUT', '/api/v1/accounts/'.$account, $body);
    }

    /** @param array<string, mixed> $body */
    private function write(string $method, string $uri, array $body): void
    {
        $this->client->request($method, $uri, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], content: json_encode($body, JSON_THROW_ON_ERROR));
        self::assertResponseIsSuccessful();
    }

    /** @return array<mixed> */
    private function read(string $uri): array
    {
        $this->client->request('GET', $uri);
        self::assertResponseIsSuccessful($uri);

        return $this->decode();
    }

    /** @return array<mixed> */
    private function decode(): array
    {
        $data = json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertIsArray($data);

        return $data;
    }

    private function account(string $id, string $label, string $kind): void
    {
        $this->connection->insert('account_financial_accounts', [
            'id' => $id, 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'label' => $label, 'asset_code' => 'EUR', 'kind' => $kind,
            'valuation_mode' => 'TRANSACTIONS', 'liquidity_level' => 'IMMEDIATE', 'include_in_net_worth' => true,
            'include_in_emergency_fund' => 'SAVINGS' === $kind, 'opened_on' => '2025-01-01', 'version' => 1,
            'created_at' => '2025-01-01 12:00:00+00', 'updated_at' => '2025-01-01 12:00:00+00', 'primary_group_id' => self::GROUP,
        ], ['include_in_net_worth' => ParameterType::BOOLEAN, 'include_in_emergency_fund' => ParameterType::BOOLEAN]);
    }

    private function category(string $id, string $type, string $label): void
    {
        $this->connection->insert('category_categories', [
            'id' => $id, 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'type' => $type, 'label' => $label,
            'default_analytic_axes' => '[]', 'budget_included' => true, 'sort_order' => 0, 'depth' => 1, 'version' => 1,
            'created_at' => '2025-01-01 12:00:00+00', 'updated_at' => '2025-01-01 12:00:00+00',
        ], ['budget_included' => ParameterType::BOOLEAN]);
    }

    private function goal(string $metric, string $scope, ?string $reference): void
    {
        $id = $this->identifier('6');
        $this->connection->transactional(function () use ($id, $metric, $scope, $reference): void {
            $this->connection->insert('budget_goals', [
                'id' => $id, 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'label' => 'Objectif '.$metric,
                'periodicity' => 'MONTHLY', 'metric' => $metric, 'scope_type' => $scope, 'scope_ref' => $reference,
                'asset_code' => 'EUR', 'start_period' => '2026-01', 'end_period' => null,
                'created_at' => '2026-01-01 12:00:00+00', 'created_by' => WorkspaceFixture::OWNER_ID, 'version' => 1,
            ]);
            $this->connection->insert('budget_goal_versions', [
                'id' => $this->identifier('7'), 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'goal_id' => $id,
                'version_no' => 1, 'effective_from' => '2026-01', 'value_type' => 'AMOUNT', 'target_amount' => '100.00',
                'target_scale' => 2, 'created_at' => '2026-01-01 12:00:00+00', 'created_by' => WorkspaceFixture::OWNER_ID,
            ]);
        });
    }

    private function snapshot(string $account, string $day, string $amount): void
    {
        $this->connection->insert('account_balance_snapshots', [
            'id' => $this->identifier('5'), 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'account_id' => $account,
            'as_of' => $day, 'amount_value' => $amount, 'amount_literal' => $amount, 'amount_asset' => 'EUR',
            'source' => 'MANUAL', 'reconciliation_status' => 'RECONCILED', 'version' => 1,
            'recorded_at' => $day.' 12:00:00+00', 'recorded_by' => WorkspaceFixture::OWNER_ID,
        ]);
    }

    private function transaction(string $account, string $day, string $amount, string $nature, ?string $category = null): string
    {
        $id = $this->identifier('1');
        $this->connection->transactional(function () use ($id, $account, $day, $amount, $nature, $category): void {
            $this->connection->insert('transaction_transactions', [
                'id' => $id, 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'account_id' => $account, 'asset_code' => 'EUR',
                'amount_value' => $amount, 'amount_scale' => 2, 'state' => 'BOOKED', 'nature' => $nature,
                'source' => 'MANUAL', 'booked_on' => $day, 'raw_label' => 'Mouvement', 'version' => 1,
                'created_at' => $day.' 12:00:00+00', 'updated_at' => $day.' 12:00:00+00',
            ]);
            if (null !== $category) {
                $this->connection->insert('transaction_splits', [
                    'id' => $this->identifier('2'), 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'transaction_id' => $id,
                    'category_id' => $category, 'amount_value' => $amount, 'amount_scale' => 2, 'asset_code' => 'EUR',
                    'analytic_axes' => '[]', 'position' => 0, 'created_at' => $day.' 12:00:00+00',
                ]);
            }
        });

        return $id;
    }

    private function transfer(string $source, string $target, string $day, string $amount): void
    {
        $this->connection->insert('transaction_transfers', [
            'id' => $this->identifier('4'), 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE,
            'source_transaction_id' => $this->transaction($source, $day, '-'.$amount, 'TRANSFER'),
            'target_transaction_id' => $this->transaction($target, $day, $amount, 'TRANSFER'),
            'version' => 1, 'created_at' => $day.' 12:00:00+00', 'updated_at' => $day.' 12:00:00+00',
        ]);
    }

    private function identifier(string $family): string
    {
        return sprintf('00000000-0000-7000-8000-%s%011d', $family, ++$this->sequence);
    }
}
