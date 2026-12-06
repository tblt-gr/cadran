<?php

declare(strict_types=1);

namespace App\Tests\Module\Reporting\UI\Http;

use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\ExactDecimal;
use App\Module\Identity\Domain\PasswordHasher;
use App\Tests\Support\FreezesApplicationClock;
use App\Tests\Support\WorkspaceFixture;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;
use Psr\Cache\CacheItemPoolInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

/** The clock is frozen on 2026-09-16: 2025 is a complete year and September 2026 is running. */
final class PeriodFlowControllerTest extends WebTestCase
{
    use FreezesApplicationClock;

    private const string CURRENT = '00000000-0000-7000-8000-0000000000a1';
    private const string DOLLARS = '00000000-0000-7000-8000-0000000000a2';
    private const string OTHER_ACCOUNT = '00000000-0000-7000-8000-0000000000a9';
    private const string SALARY = '00000000-0000-7000-8000-0000000000c1';
    private const string HOME = '00000000-0000-7000-8000-0000000000c2';
    private const string FOOD = '00000000-0000-7000-8000-0000000000c3';
    private const string RENT = '00000000-0000-7000-8000-0000000000c4';
    private const string OTHER_CATEGORY = '00000000-0000-7000-8000-0000000000c9';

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
        $this->account(self::CURRENT, WorkspaceFixture::OWN_WORKSPACE, 'EUR');
        $this->category(self::SALARY, WorkspaceFixture::OWN_WORKSPACE, 'INCOME', 'Salaire');
        $this->category(self::HOME, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Logement');
        $this->category(self::RENT, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Loyer', self::HOME);
        $this->category(self::FOOD, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Alimentation');
    }

    protected function tearDown(): void
    {
        $this->fixture->reset();
        parent::tearDown();
    }

    public function testTheTotalIsTheSumOfTheMonthlyFlowsAndACompleteYearAveragesOverTwelve(): void
    {
        for ($month = 1; $month <= 12; ++$month) {
            $day = sprintf('2025-%02d-10', $month);
            $this->income($day, '3000');
            $this->expense($day, self::RENT, (string) (900 + $month));
            $this->expense($day, self::HOME, '100');
            $this->expense($day, self::FOOD, '400.01');
        }

        $total = $this->flows('from=2025-01&to=2025-12&mode=TOTAL');

        self::assertSame(12, $total['monthCount']);
        self::assertSame([], $total['excludedMonths']);
        self::assertSame(['from' => '2025-01', 'to' => '2025-12'], $total['period']);
        self::assertSame('COMPLETE', $total['state']);
        self::assertSame('CURRENT', $total['quality']);
        self::assertNull($total['periodTotal']);
        $sums = [];
        for ($month = 1; $month <= 12; ++$month) {
            $monthly = $this->read(sprintf('/api/v1/reports/monthly/flows?month=2025-%02d', $month));
            foreach (self::amounts($monthly, 'amount') as $key => $amount) {
                $sums[$key] = ExactDecimal::add($sums[$key] ?? DecimalValue::zero(), DecimalValue::fromString($amount));
            }
        }
        $totals = self::amounts($total, 'amount');
        self::assertEqualsCanonicalizing(array_keys($sums), array_keys($totals));
        foreach ($totals as $key => $amount) {
            self::assertSame(0, DecimalValue::fromString($amount)->compareTo($sums[$key]), $key);
        }
        self::assertDecimal('36000', self::figure($total, 'total', 'income'));
        self::assertDecimal('16878.12', self::figure($total, 'total', 'expenses'));
        self::assertDecimal('19121.88', self::figure($total, 'total', 'balance'));

        $average = $this->flows('from=2025-01&to=2025-12&mode=MONTHLY_AVERAGE');

        self::assertSame(12, $average['monthCount']);
        self::assertSame($totals, self::amounts($average, 'periodAmount'));
        $averages = self::amounts($average, 'amount');
        foreach (['i:'.self::SALARY.'>total', 'e:'.self::HOME.'>e:'.self::RENT, 'total>e:'.self::FOOD, 'e:'.self::HOME.'>e:'.self::HOME.':direct'] as $leaf) {
            self::assertDecimal(
                ExactDecimal::divide(DecimalValue::fromString($totals[$leaf]), DecimalValue::fromString('12'))->toString(),
                $averages[$leaf],
            );
        }
        // Savings come from the averaged income and expenses, so the diagram balances to the decimal.
        self::assertDecimal(
            ExactDecimal::subtract(
                DecimalValue::fromString(self::figure($average, 'total', 'income')),
                DecimalValue::fromString(self::figure($average, 'total', 'expenses')),
            )->toString(),
            $averages['total>savings'],
        );
        self::assertDecimal(
            ExactDecimal::sum(
                DecimalValue::fromString($averages['total>e:'.self::HOME]),
                DecimalValue::fromString($averages['total>e:'.self::FOOD]),
                DecimalValue::fromString($averages['total>savings']),
            )->toString(),
            $averages['i:'.self::SALARY.'>total'],
        );
        self::assertDecimal('36000', self::figure($average, 'periodTotal', 'income'));
        self::assertDecimal('19121.88', self::figure($average, 'periodTotal', 'balance'));
    }

    public function testAYearInProgressDividesByItsCountedMonthsFollowingTheIncompleteMonthSetting(): void
    {
        for ($month = 1; $month <= 9; ++$month) {
            $this->income(sprintf('2026-%02d-05', $month), '100');
        }
        $this->expense('2026-09-06', self::FOOD, '90');

        // Without the parameter the stored annual preference applies, `exclude` by default.
        $excluded = $this->flows('from=2026-01&to=2026-12&mode=MONTHLY_AVERAGE');

        self::assertSame('exclude', $excluded['incompleteMonths']);
        self::assertSame(8, $excluded['monthCount']);
        self::assertSame([
            ['month' => '2026-09', 'state' => 'PROVISIONAL'],
            ['month' => '2026-10', 'state' => 'FUTURE'],
            ['month' => '2026-11', 'state' => 'FUTURE'],
            ['month' => '2026-12', 'state' => 'FUTURE'],
        ], $excluded['excludedMonths']);
        self::assertDecimal('100', self::figure($excluded, 'total', 'income'));
        self::assertDecimal('800', self::figure($excluded, 'periodTotal', 'income'));
        self::assertDecimal('0', self::figure($excluded, 'periodTotal', 'expenses'));

        $included = $this->flows('from=2026-01&to=2026-12&mode=MONTHLY_AVERAGE&incompleteMonths=include');
        self::assertSame(9, $included['monthCount']);
        self::assertDecimal('10', self::figure($included, 'total', 'expenses'));

        // The total keeps the running month whatever the setting, as every report total does.
        $total = $this->flows('from=2026-01&to=2026-12&mode=TOTAL&incompleteMonths=exclude');
        self::assertSame(9, $total['monthCount']);
        self::assertDecimal('900', self::figure($total, 'total', 'income'));
        self::assertDecimal('90', self::figure($total, 'total', 'expenses'));
    }

    public function testSeveralYearsAverageOverAllCountedMonthsAndMonthsBeforeTheDataDoNotCount(): void
    {
        $this->income('2024-04-10', '2100');
        $this->income('2025-05-10', '2100');

        $average = $this->flows('from=2024-01&to=2025-12&mode=MONTHLY_AVERAGE');

        self::assertSame(21, $average['monthCount']);
        self::assertSame(
            [['month' => '2024-01', 'state' => 'NO_DATA'], ['month' => '2024-02', 'state' => 'NO_DATA'], ['month' => '2024-03', 'state' => 'NO_DATA']],
            $average['excludedMonths'],
        );
        self::assertDecimal('200', self::figure($average, 'total', 'income'));

        $before = $this->flows('from=2020-01&to=2020-12&mode=TOTAL');
        self::assertSame(0, $before['monthCount']);
        self::assertSame('EMPTY', $before['state']);
        self::assertSame('CURRENT', $before['quality']);
        self::assertSame([], $before['nodes']);
        self::assertSame(['value' => null, 'assetCode' => null, 'reason' => 'EMPTY_POPULATION'], self::fields(self::fields($before['total'])['income']));
    }

    public function testTheResidualOfTheDivisionIsCarriedBySavingsOrByTheDeficit(): void
    {
        $this->income('2025-10-10', '100');
        $this->expense('2025-11-10', self::FOOD, '10');
        $this->expense('2025-12-10', self::RENT, '10');

        $savings = self::amounts($this->flows('from=2025-10&to=2025-12&mode=MONTHLY_AVERAGE'), 'amount');

        self::assertDecimal('33.333333333333333333333333', $savings['i:'.self::SALARY.'>total']);
        self::assertDecimal('3.333333333333333333333333', $savings['total>e:'.self::FOOD]);
        self::assertDecimal('26.666666666666666666666667', $savings['total>savings']);

        $this->expense('2025-12-11', self::FOOD, '200');
        $deficit = $this->flows('from=2025-10&to=2025-12&mode=MONTHLY_AVERAGE');
        $amounts = self::amounts($deficit, 'amount');
        self::assertDecimal('40.000000000000000000000000', $amounts['deficit>total']);
        self::assertDecimal('120', self::amounts($deficit, 'periodAmount')['deficit>total']);
        self::assertDecimal('-40.000000000000000000000000', self::figure($deficit, 'total', 'balance'));
    }

    public function testMixedPoliciesAndMixedAssetsDrawNoFlow(): void
    {
        $this->income('2025-01-10', '100');
        $this->income('2025-02-10', '100');
        $this->connection->insert('account_period_closures', [
            'id' => '00000000-0000-7000-8000-000000202501', 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE,
            'year' => 2025, 'month' => 1, 'closed_at' => '2025-02-10 10:00:00+00',
            'closed_by' => WorkspaceFixture::OWNER_ID, 'version' => 1,
        ]);
        $this->policyVersionTwoFrom('2025-06-01 00:00:00+00');

        $policies = $this->flows('from=2025-01&to=2025-02&mode=TOTAL');

        self::assertSame('MISSING', $policies['quality']);
        self::assertSame([], $policies['nodes']);
        self::assertSame(['value' => null, 'assetCode' => null, 'reason' => 'MIXED_METRIC_POLICIES'], self::fields(self::fields($policies['total'])['income']));

        $this->account(self::DOLLARS, WorkspaceFixture::OWN_WORKSPACE, 'USD');
        $this->transaction(self::DOLLARS, '5', 'INCOME', '2025-03-10', self::SALARY, asset: 'USD');
        $assets = $this->flows('from=2025-02&to=2025-03&mode=MONTHLY_AVERAGE');

        self::assertSame('MISSING', $assets['quality']);
        self::assertSame([], $assets['links']);
        self::assertSame(['value' => null, 'assetCode' => null, 'reason' => 'MIXED_ASSETS'], self::fields(self::fields($assets['periodTotal'])['expenses']));
    }

    public function testTheFlowStaysInsideTheCallerWorkspaceFollowsTheAxisAndCountsPendingRows(): void
    {
        $this->account(self::OTHER_ACCOUNT, WorkspaceFixture::OTHER_WORKSPACE, 'EUR');
        $this->category(self::OTHER_CATEGORY, WorkspaceFixture::OTHER_WORKSPACE, 'EXPENSE', 'Secret');
        $this->income('2025-01-10', '1000');
        $this->expense('2025-01-10', self::FOOD, '100', ['ESSENTIAL']);
        $this->expense('2025-01-10', self::RENT, '300');
        $this->transaction(self::CURRENT, '-55', 'EXPENSE', '2025-01-11', self::FOOD, state: 'PENDING');
        $this->transaction(self::OTHER_ACCOUNT, '-999999', 'EXPENSE', '2025-01-10', self::OTHER_CATEGORY, workspace: WorkspaceFixture::OTHER_WORKSPACE);

        $flow = $this->flows('from=2025-01&to=2025-01&mode=TOTAL');

        self::assertSame('PENDING', $flow['state']);
        self::assertSame(1, $flow['pendingCount']);
        self::assertDecimal('400', self::figure($flow, 'total', 'expenses'));
        self::assertStringNotContainsString('Secret', (string) $this->client->getResponse()->getContent());
        self::assertStringNotContainsString('999999', (string) $this->client->getResponse()->getContent());

        $essential = $this->flows('from=2025-01&to=2025-01&mode=TOTAL&axis=ESSENTIAL');
        self::assertSame('ESSENTIAL', $essential['axis']);
        self::assertDecimal('100', self::figure($essential, 'total', 'expenses'));
    }

    public function testForgedParametersOversizedPeriodsAndAnonymousCallersAreRefused(): void
    {
        foreach ([
            'to=2025-12&mode=TOTAL',
            'from=2025-01&mode=TOTAL',
            'from=2025-01&to=2025-12',
            'from=2025-13&to=2025-12&mode=TOTAL',
            'from=2025-02&to=2025-01&mode=TOTAL',
            'from=2025-01&to=2025-12&mode=MEDIAN',
            'from=2025-01&to=2025-12&mode=TOTAL&incompleteMonths=maybe',
            'from=2025-01&to=2025-12&mode=TOTAL&axis=NOPE',
            'from[]=2025-01&to=2025-12&mode=TOTAL',
        ] as $query) {
            $this->client->request('GET', '/api/v1/reports/flows?'.$query);
            self::assertResponseStatusCodeSame(400, $query);
        }
        $this->client->request('GET', '/api/v1/reports/flows?from=2007-01&to=2026-12&mode=TOTAL');
        self::assertResponseIsSuccessful();
        $this->client->request('GET', '/api/v1/reports/flows?from=2006-12&to=2026-12&mode=TOTAL');
        self::assertResponseStatusCodeSame(422);

        $this->client->request('DELETE', '/api/v1/session');
        $this->client->request('GET', '/api/v1/reports/flows?from=2025-01&to=2025-12&mode=TOTAL');
        self::assertResponseStatusCodeSame(401);
    }

    public function testUncategorizedSpendingIsSummedOverThePeriodAndAveragedOverItsMonths(): void
    {
        $this->account(self::OTHER_ACCOUNT, WorkspaceFixture::OTHER_WORKSPACE, 'EUR');
        for ($month = 1; $month <= 12; ++$month) {
            $this->income(sprintf('2025-%02d-10', $month), '3000');
        }
        $this->transaction(self::CURRENT, '-100.10', 'EXPENSE', '2025-02-10', null);
        $this->transaction(self::CURRENT, '-50', 'FEE', '2025-07-10', null);
        $this->transaction(self::CURRENT, '10.05', 'REFUND', '2025-07-11', null);
        $this->transaction(self::OTHER_ACCOUNT, '-999999', 'EXPENSE', '2025-02-10', null, workspace: WorkspaceFixture::OTHER_WORKSPACE);

        $total = $this->flows('from=2025-01&to=2025-12&mode=TOTAL');
        self::assertSame('140.05', self::amounts($total, 'amount')['total>e:uncategorized']);
        self::assertDecimal('36000', self::figure($total, 'total', 'income'));
        self::assertDecimal('140.05', self::figure($total, 'total', 'expenses'));
        self::assertDecimal('35859.95', self::figure($total, 'total', 'balance'));
        self::assertStringNotContainsString('999999', (string) $this->client->getResponse()->getContent());

        $average = $this->flows('from=2025-01&to=2025-12&mode=MONTHLY_AVERAGE');
        self::assertDecimal('11.670833333333333333333333', self::amounts($average, 'amount')['total>e:uncategorized']);
        self::assertSame('140.05', self::amounts($average, 'periodAmount')['total>e:uncategorized']);
    }

    private function income(string $day, string $amount): void
    {
        $this->transaction(self::CURRENT, $amount, 'INCOME', $day, self::SALARY);
    }

    /** @param list<string> $axes */
    private function expense(string $day, string $category, string $amount, array $axes = []): void
    {
        $this->transaction(self::CURRENT, '-'.$amount, 'EXPENSE', $day, $category, $axes);
    }

    private function policyVersionTwoFrom(string $activeFrom): void
    {
        $this->connection->insert('reporting_metric_policies', [
            'id' => '00000000-0000-7000-8000-000000000002', 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'version' => 2,
            'label' => 'Politique deux', 'cash_excluded_account_kinds' => '[]',
            'savings_rate_formula' => 'BUDGET_SURPLUS_OVER_CASH_INCOME',
            'net_savings_rate_formula' => 'NET_SAVINGS_TRANSFERS_OVER_CASH_INCOME',
            'created_at' => '2020-01-01 10:00:00+00', 'created_by' => WorkspaceFixture::OWNER_ID,
        ]);
        $this->connection->insert('reporting_metric_policy_activations', [
            'id' => '00000000-0000-7000-8000-000000000012', 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'policy_version' => 2,
            'active_from' => $activeFrom, 'created_by' => WorkspaceFixture::OWNER_ID,
        ]);
    }

    private function account(string $id, string $workspace, string $asset): void
    {
        $this->connection->insert('account_financial_accounts', [
            'id' => $id, 'workspace_id' => $workspace, 'label' => 'Compte '.$id, 'asset_code' => $asset, 'kind' => 'CURRENT',
            'valuation_mode' => 'TRANSACTIONS', 'liquidity_level' => 'IMMEDIATE', 'include_in_net_worth' => true,
            'include_in_emergency_fund' => false, 'opened_on' => '2020-01-01', 'version' => 1,
            'created_at' => '2020-01-01 12:00:00+00', 'updated_at' => '2020-01-01 12:00:00+00',
        ], ['include_in_net_worth' => ParameterType::BOOLEAN, 'include_in_emergency_fund' => ParameterType::BOOLEAN]);
    }

    private function category(string $id, string $workspace, string $type, string $label, ?string $parentId = null): void
    {
        $this->connection->insert('category_categories', [
            'id' => $id, 'workspace_id' => $workspace, 'type' => $type, 'label' => $label, 'parent_id' => $parentId,
            'icon' => null, 'color' => null, 'default_analytic_axes' => '[]', 'budget_included' => true,
            'sort_order' => 0, 'depth' => null === $parentId ? 1 : 2, 'version' => 1,
            'created_at' => '2020-01-01 12:00:00+00', 'updated_at' => '2020-01-01 12:00:00+00',
        ], ['budget_included' => ParameterType::BOOLEAN]);
    }

    /** @param list<string> $axes */
    private function transaction(
        string $account,
        string $amount,
        string $nature,
        string $bookedOn,
        ?string $category,
        array $axes = [],
        string $state = 'BOOKED',
        string $workspace = WorkspaceFixture::OWN_WORKSPACE,
        string $asset = 'EUR',
    ): void {
        $sequence = ++$this->sequence;
        $id = sprintf('00000000-0000-7000-8000-0001%08d', $sequence);
        $this->connection->transactional(function () use ($id, $sequence, $workspace, $account, $amount, $asset, $nature, $bookedOn, $state, $category, $axes): void {
            $this->connection->insert('transaction_transactions', [
                'id' => $id, 'workspace_id' => $workspace, 'account_id' => $account, 'asset_code' => $asset,
                'amount_value' => $amount, 'amount_scale' => 2, 'state' => $state, 'nature' => $nature,
                'source' => 'MANUAL', 'booked_on' => $bookedOn, 'raw_label' => 'Flux '.$sequence,
                'version' => 1, 'created_at' => $bookedOn.' 12:00:00+00', 'updated_at' => $bookedOn.' 12:00:00+00',
                'voided_at' => null,
            ]);
            if (null === $category) {
                return;
            }
            $this->connection->insert('transaction_splits', [
                'id' => sprintf('00000000-0000-7000-8000-0002%08d', $sequence),
                'workspace_id' => $workspace, 'transaction_id' => $id, 'category_id' => $category,
                'amount_value' => $amount, 'amount_scale' => 2, 'asset_code' => $asset,
                'analytic_axes' => json_encode($axes, JSON_THROW_ON_ERROR), 'position' => 0,
                'created_at' => $bookedOn.' 12:00:00+00',
            ]);
        });
    }

    /** @return array<string, mixed> */
    private function flows(string $query): array
    {
        return $this->read('/api/v1/reports/flows?'.$query);
    }

    /** @return array<string, mixed> */
    private function read(string $uri): array
    {
        $this->client->request('GET', $uri);
        self::assertResponseIsSuccessful();
        $value = json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);

        return self::fields($value);
    }

    /**
     * @param array<string, mixed> $flow
     *
     * @return array<string, string> the links keyed by `source>target`
     */
    private static function amounts(array $flow, string $field): array
    {
        $links = $flow['links'] ?? null;
        self::assertIsArray($links);
        $amounts = [];
        foreach ($links as $link) {
            $link = self::fields($link);
            $source = $link['source'] ?? null;
            $target = $link['target'] ?? null;
            $amount = $link[$field] ?? null;
            self::assertIsString($source);
            self::assertIsString($target);
            self::assertIsString($amount);
            $amounts[$source.'>'.$target] = $amount;
        }

        return $amounts;
    }

    /** @param array<string, mixed> $flow */
    private static function figure(array $flow, string $group, string $name): string
    {
        $value = self::fields(self::fields($flow[$group])[$name])['value'] ?? null;
        self::assertIsString($value);

        return $value;
    }

    private static function assertDecimal(string $expected, string $actual): void
    {
        self::assertSame(0, DecimalValue::fromString($actual)->compareTo(DecimalValue::fromString($expected)), sprintf('%s is not %s', $actual, $expected));
    }

    /** @return array<string, mixed> */
    private static function fields(mixed $value): array
    {
        self::assertIsArray($value);
        $fields = [];
        foreach ($value as $key => $item) {
            self::assertIsString($key);
            $fields[$key] = $item;
        }

        return $fields;
    }
}
