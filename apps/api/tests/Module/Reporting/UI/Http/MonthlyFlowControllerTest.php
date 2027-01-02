<?php

declare(strict_types=1);

namespace App\Tests\Module\Reporting\UI\Http;

use App\Module\Foundation\UI\Http\SignedCsrfToken;
use App\Module\Identity\Domain\PasswordHasher;
use App\Tests\Support\WorkspaceFixture;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;
use Psr\Cache\CacheItemPoolInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class MonthlyFlowControllerTest extends WebTestCase
{
    private const string CURRENT = '00000000-0000-7000-8000-0000000000a1';
    private const string SAVINGS = '00000000-0000-7000-8000-0000000000a2';
    private const string SECOND_SAVINGS = '00000000-0000-7000-8000-0000000000a3';
    private const string OTHER_ACCOUNT = '00000000-0000-7000-8000-0000000000a9';
    private const string SALARY = '00000000-0000-7000-8000-0000000000c1';
    private const string FOOD = '00000000-0000-7000-8000-0000000000c2';
    private const string TRANSPORT = '00000000-0000-7000-8000-0000000000c3';
    private const string FOOD_CHILD = '00000000-0000-7000-8000-0000000000c5';
    private const string OTHER_CATEGORY = '00000000-0000-7000-8000-0000000000c9';

    private KernelBrowser $client;
    private Connection $connection;
    private WorkspaceFixture $fixture;

    protected function setUp(): void
    {
        WorkspaceFixture::requireDatabase();
        $this->client = self::createClient();
        // BrowserKit asks for English by default; this suite reads the French texts.
        $this->client->setServerParameter('HTTP_ACCEPT_LANGUAGE', 'fr');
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
        $this->client->request('GET', '/api/v1/session');
        $csrf = $this->client->getCookieJar()->get(SignedCsrfToken::COOKIE_NAME);
        self::assertNotNull($csrf);
        $this->client->setServerParameter('HTTP_X_CSRF_TOKEN', $csrf->getValue());
    }

    protected function tearDown(): void
    {
        $this->fixture->reset();
        parent::tearDown();
    }

    public function testFlowRollsUpTheTreeAndItsTotalsEqualTheLedgerWithoutLeakingAnotherWorkspace(): void
    {
        $this->signIn();
        $this->account(self::CURRENT, WorkspaceFixture::OWN_WORKSPACE, 'Courant', 'CURRENT');
        $this->account(self::OTHER_ACCOUNT, WorkspaceFixture::OTHER_WORKSPACE, 'Secret', 'CURRENT');
        $this->category(self::SALARY, WorkspaceFixture::OWN_WORKSPACE, 'INCOME', 'Salaire', true, null, '#BB7733');
        $this->category(self::FOOD, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Alimentation', true, null, '#AA5500');
        $this->category(self::FOOD_CHILD, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Restaurants', true, null, null, self::FOOD, 2);
        $this->category(self::TRANSPORT, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Transport', false, null, null);
        $this->category(self::OTHER_CATEGORY, WorkspaceFixture::OTHER_WORKSPACE, 'EXPENSE', 'Secret', true, null, null);
        $this->transaction('01', self::CURRENT, '5000', 'INCOME', splits: [[self::SALARY, '5000', []]]);
        $this->transaction('02', self::CURRENT, '-100', 'EXPENSE', splits: [[self::FOOD, '-60', ['ESSENTIAL']], [self::FOOD_CHILD, '-40', ['ESSENTIAL']]]);
        $this->transaction('03', self::CURRENT, '20', 'REFUND', splits: [[self::FOOD_CHILD, '20', ['ESSENTIAL']]]);
        $this->transaction('04', self::CURRENT, '-50', 'EXPENSE', splits: [[self::TRANSPORT, '-50', []]]);
        $this->transaction('05', self::CURRENT, '-99', 'EXPENSE', state: 'PENDING', splits: [[self::FOOD, '-99', []]]);
        $this->transaction('09', self::OTHER_ACCOUNT, '-999999', 'EXPENSE', workspace: WorkspaceFixture::OTHER_WORKSPACE, splits: [[self::OTHER_CATEGORY, '-999999', []]]);

        $flow = $this->read('/api/v1/reports/monthly/flows?month=2026-09');

        self::assertSame('PENDING', $flow['state']);
        $total = self::fields($flow['total']);
        self::assertSame('5000.00', self::fields($total['income'])['value']);
        self::assertSame('80.00', self::fields($total['expenses'])['value']);
        self::assertSame('4920.00', self::fields($total['balance'])['value']);
        $links = [];
        foreach (self::rows($flow, 'links') as $link) {
            $links[sprintf('%s>%s', self::text($link['source']), self::text($link['target']))] = $link['amount'];
        }
        self::assertSame([
            'i:'.self::SALARY.'>total' => '5000.00',
            'total>e:'.self::FOOD => '80.00',
            'e:'.self::FOOD.'>e:'.self::FOOD.':direct' => '60.00',
            'e:'.self::FOOD.'>e:'.self::FOOD_CHILD => '20.00',
            'total>savings' => '4920.00',
        ], $links);
        self::assertStringNotContainsString('999999', (string) $this->client->getResponse()->getContent());
        self::assertStringNotContainsString('Transport', (string) $this->client->getResponse()->getContent());

        $ledger = $this->read('/api/v1/reports/monthly/ledger?month=2026-09');
        $ledgerExpenses = [];
        foreach (self::rows($ledger, 'expenseCategories') as $row) {
            if (true === $row['budgetIncluded'] && null !== self::fields($row['total'])['value']) {
                $ledgerExpenses[self::text($row['id'])] = self::text(self::fields($row['total'])['value']);
            }
        }
        // The ledger holds the same net figures per category: 40 booked on the child net of its refund, 60 direct.
        self::assertSame([self::FOOD => '60.00', self::FOOD_CHILD => '20.00'], $ledgerExpenses);

        $axis = $this->read('/api/v1/reports/monthly/flows?month=2026-09&axis=ESSENTIAL');
        self::assertSame('80.00', self::fields(self::fields($axis['total'])['expenses'])['value']);
    }

    public function testSavingsAreSplitByDestinationAccountWithTheRestStayingOnTheCurrentAccount(): void
    {
        $this->signIn();
        $this->account(self::CURRENT, WorkspaceFixture::OWN_WORKSPACE, 'Courant', 'CURRENT');
        $this->account(self::SAVINGS, WorkspaceFixture::OWN_WORKSPACE, 'Livret A', 'SAVINGS');
        $this->account(self::SECOND_SAVINGS, WorkspaceFixture::OWN_WORKSPACE, 'PEL', 'SAVINGS');
        $this->account(self::OTHER_ACCOUNT, WorkspaceFixture::OTHER_WORKSPACE, 'Secret', 'SAVINGS');
        $this->category(self::SALARY, WorkspaceFixture::OWN_WORKSPACE, 'INCOME', 'Salaire', true, null, null);
        $this->category(self::FOOD, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Alimentation', true, null, null);
        $this->transaction('01', self::CURRENT, '1000', 'INCOME', splits: [[self::SALARY, '1000', []]]);
        $this->transaction('02', self::CURRENT, '-300', 'EXPENSE', splits: [[self::FOOD, '-300', []]]);
        $this->transfer('a', self::CURRENT, self::SAVINGS, '200.50');
        $this->transfer('b', self::CURRENT, self::SECOND_SAVINGS, '100');
        // A withdrawal from a savings account nets against what it received.
        $this->transfer('c', self::SAVINGS, self::CURRENT, '50.50');
        $this->transfer('d', self::CURRENT, self::SAVINGS, '10', 'PENDING');

        $flow = $this->read('/api/v1/reports/monthly/flows?month=2026-09');
        $amounts = [];
        foreach (self::rows($flow, 'links') as $link) {
            $amounts[self::text($link['source']).'>'.self::text($link['target'])] = self::text($link['amount']);
        }
        self::assertSame('700.00', $amounts['total>savings']);
        self::assertSame('150.00', $amounts['savings>s:'.self::SAVINGS]);
        self::assertSame('100.00', $amounts['savings>s:'.self::SECOND_SAVINGS]);
        self::assertSame('450.00', $amounts['savings>s:remainder']);
        self::assertFalse($flow['savingsTransfersExceed']);
        $labels = array_column(self::rows($flow, 'nodes'), 'label');
        self::assertContains('Livret A', $labels);
        self::assertContains('Reste sur le compte courant', $labels);
        self::assertNotContains('Secret', $labels);
        $this->client->setServerParameter('HTTP_ACCEPT_LANGUAGE', 'en');
        self::assertContains('Left on the current account', array_column(self::rows($this->read('/api/v1/reports/monthly/flows?month=2026-09'), 'nodes'), 'label'));
        $this->client->setServerParameter('HTTP_ACCEPT_LANGUAGE', 'fr');

        $this->transfer('e', self::CURRENT, self::SAVINGS, '900');
        $exceeded = $this->read('/api/v1/reports/monthly/flows?month=2026-09');
        self::assertTrue($exceeded['savingsTransfersExceed']);
        self::assertNotContains('Reste sur le compte courant', array_column(self::rows($exceeded, 'nodes'), 'label'));
    }

    public function testASavingsAccountClosedBeforeItsLastTransferStaysADestinationOfTheFlow(): void
    {
        $this->signIn();
        $this->account(self::CURRENT, WorkspaceFixture::OWN_WORKSPACE, 'Courant', 'CURRENT');
        $this->account(self::SAVINGS, WorkspaceFixture::OWN_WORKSPACE, 'Épargne B', 'SAVINGS');
        $this->account(self::SECOND_SAVINGS, WorkspaceFixture::OWN_WORKSPACE, 'PEL', 'SAVINGS');
        $this->category(self::SALARY, WorkspaceFixture::OWN_WORKSPACE, 'INCOME', 'Salaire', true, null, null);
        $this->transaction('01', self::CURRENT, '1000', 'INCOME', splits: [[self::SALARY, '1000', []]]);
        $this->transfer('a', self::CURRENT, self::SAVINGS, '200');
        $this->transfer('b', self::CURRENT, self::SECOND_SAVINGS, '100');
        $this->connection->update('account_financial_accounts', ['closed_on' => '2026-08-31', 'updated_at' => '2026-09-30 12:00:00+00'], ['id' => self::SAVINGS]);

        $flow = $this->read('/api/v1/reports/monthly/flows?month=2026-09');
        $amounts = [];
        foreach (self::rows($flow, 'links') as $link) {
            $amounts[self::text($link['source']).'>'.self::text($link['target'])] = self::text($link['amount']);
        }
        self::assertSame('200.00', $amounts['savings>s:'.self::SAVINGS] ?? null);
        self::assertSame('100.00', $amounts['savings>s:'.self::SECOND_SAVINGS] ?? null);
    }

    public function testTransfersStayNeutralTheAxisFiltersAndPlannedRowsCountOnlyOnDemand(): void
    {
        $this->signIn();
        $this->account(self::CURRENT, WorkspaceFixture::OWN_WORKSPACE, 'Courant', 'CURRENT');
        $this->account(self::SAVINGS, WorkspaceFixture::OWN_WORKSPACE, 'Épargne', 'SAVINGS');
        $this->category(self::SALARY, WorkspaceFixture::OWN_WORKSPACE, 'INCOME', 'Salaire', true, null, null);
        $this->category(self::FOOD, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Alimentation', true, null, null);
        $this->category(self::TRANSPORT, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Transport', true, null, null);
        $this->transaction('01', self::CURRENT, '1000', 'INCOME', splits: [[self::SALARY, '1000', []]]);
        $this->transaction('02', self::CURRENT, '-300', 'EXPENSE', splits: [[self::FOOD, '-300', ['ESSENTIAL']]]);
        $this->transaction('03', self::CURRENT, '45', 'REFUND', splits: [[self::TRANSPORT, '45', ['VARIABLE']]]);
        $this->transfer('a', self::CURRENT, self::SAVINGS, '200');
        $this->transaction('05', self::CURRENT, '-99', 'EXPENSE', state: 'PENDING', splits: [[self::FOOD, '-99', ['ESSENTIAL']]]);

        $flow = $this->read('/api/v1/reports/monthly/flows?month=2026-09');
        $total = self::fields($flow['total']);
        self::assertSame('1000.00', self::fields($total['income'])['value']);
        // The refund of an earlier purchase lowers the expenses; the transfer is on neither side.
        self::assertSame('255.00', self::fields($total['expenses'])['value']);
        self::assertSame('745.00', self::fields($total['balance'])['value']);
        self::assertFalse($flow['includesUpcoming']);
        $refunded = self::rows($flow, 'nodes');
        self::assertContains('Transport (remboursement)', array_column($refunded, 'label'));
        $this->client->setServerParameter('HTTP_ACCEPT_LANGUAGE', 'en');
        $english = array_column(self::rows($this->read('/api/v1/reports/monthly/flows?month=2026-09'), 'nodes'), 'label');
        self::assertContains('Transport (refund)', $english);
        self::assertContains('Income', $english);
        self::assertContains('Savings', $english);
        $this->client->setServerParameter('HTTP_ACCEPT_LANGUAGE', 'fr');

        $essential = $this->read('/api/v1/reports/monthly/flows?month=2026-09&axis=ESSENTIAL');
        self::assertSame('300.00', self::fields(self::fields($essential['total'])['expenses'])['value']);
        self::assertNotContains('Transport (remboursement)', array_column(self::rows($essential, 'nodes'), 'label'));

        // Planned rows carry the booking marker: counted only when asked for.
        $this->connection->executeStatement("UPDATE transaction_transactions SET auto_book = true WHERE state = 'PENDING'");
        $upcoming = $this->read('/api/v1/reports/monthly/flows?month=2026-09&includeUpcoming=true');
        self::assertSame(1, $upcoming['upcomingCount']);
        self::assertSame('354.00', self::fields(self::fields($upcoming['total'])['expenses'])['value']);
        $without = $this->read('/api/v1/reports/monthly/flows?month=2026-09');
        self::assertSame('255.00', self::fields(self::fields($without['total'])['expenses'])['value']);
    }

    public function testUncategorizedSpendingIsDrawnAfterWhichSavingsBalanceInBothLanguagesAndStaysInTheWorkspace(): void
    {
        $this->signIn();
        $this->account(self::CURRENT, WorkspaceFixture::OWN_WORKSPACE, 'Courant', 'CURRENT');
        $this->account(self::OTHER_ACCOUNT, WorkspaceFixture::OTHER_WORKSPACE, 'Secret', 'CURRENT');
        $this->category(self::SALARY, WorkspaceFixture::OWN_WORKSPACE, 'INCOME', 'Salaire', true, null, null);
        $this->category(self::FOOD, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Alimentation', true, null, null);
        $this->transaction('01', self::CURRENT, '1000', 'INCOME', splits: [[self::SALARY, '1000', []]]);
        $this->transaction('02', self::CURRENT, '-300', 'EXPENSE', splits: [[self::FOOD, '-300', []]]);
        $this->transaction('03', self::CURRENT, '-70.25', 'EXPENSE');
        $this->transaction('04', self::CURRENT, '-9.99', 'FEE');
        $this->transaction('05', self::CURRENT, '20', 'REFUND');
        $this->transaction('06', self::CURRENT, '-500', 'EXPENSE', state: 'PENDING');
        $this->transaction('09', self::OTHER_ACCOUNT, '-999999', 'EXPENSE', workspace: WorkspaceFixture::OTHER_WORKSPACE);

        $flow = $this->read('/api/v1/reports/monthly/flows?month=2026-09');

        $links = [];
        foreach (self::rows($flow, 'links') as $link) {
            $links[sprintf('%s>%s', self::text($link['source']), self::text($link['target']))] = $link['amount'];
        }
        // 70.25 + 9.99 - 20 = 60.24 unsplit, after the 300 of the food category.
        self::assertSame('60.24', $links['total>e:uncategorized']);
        self::assertSame('639.76', $links['total>savings']);
        $total = self::fields($flow['total']);
        self::assertSame('360.24', self::fields($total['expenses'])['value']);
        self::assertSame('639.76', self::fields($total['balance'])['value']);
        $nodes = self::rows($flow, 'nodes');
        $node = array_values(array_filter($nodes, static fn (array $row): bool => 'e:uncategorized' === $row['id']))[0];
        self::assertSame('Sans catégorie', $node['label']);
        self::assertNull($node['categoryId']);
        self::assertNull($node['color']);
        self::assertStringNotContainsString('999999', (string) $this->client->getResponse()->getContent());

        $this->client->setServerParameter('HTTP_ACCEPT_LANGUAGE', 'en');
        self::assertContains('Uncategorized', array_column(self::rows($this->read('/api/v1/reports/monthly/flows?month=2026-09'), 'nodes'), 'label'));
        $this->client->setServerParameter('HTTP_ACCEPT_LANGUAGE', 'fr');

        // An analytic axis reads split amounts only: unsplit spending has none.
        $axis = $this->read('/api/v1/reports/monthly/flows?month=2026-09&axis=ESSENTIAL');
        self::assertNotContains('e:uncategorized', array_column(self::rows($axis, 'nodes'), 'id'));
    }

    public function testAMonthWithoutUncategorizedSpendingHasNoSuchNode(): void
    {
        $this->signIn();
        $this->account(self::CURRENT, WorkspaceFixture::OWN_WORKSPACE, 'Courant', 'CURRENT');
        $this->category(self::SALARY, WorkspaceFixture::OWN_WORKSPACE, 'INCOME', 'Salaire', true, null, null);
        $this->transaction('01', self::CURRENT, '1000', 'INCOME', splits: [[self::SALARY, '1000', []]]);

        $flow = $this->read('/api/v1/reports/monthly/flows?month=2026-09');

        self::assertNotContains('e:uncategorized', array_column(self::rows($flow, 'nodes'), 'id'));
        self::assertSame('1000.00', self::fields(self::fields($flow['total'])['balance'])['value']);
    }

    public function testInvalidQueriesAndAnonymousCallersAreRefused(): void
    {
        $this->client->request('GET', '/api/v1/reports/monthly/flows?month=2026-09');
        self::assertResponseStatusCodeSame(401);
        $this->signIn();
        $this->client->request('GET', '/api/v1/reports/monthly/flows?month=2026-13');
        self::assertResponseStatusCodeSame(400);
        $this->client->request('GET', '/api/v1/reports/monthly/flows?month=2026-09&axis=NOPE');
        self::assertResponseStatusCodeSame(400);
        $empty = $this->read('/api/v1/reports/monthly/flows?month=2026-09');
        self::assertSame('EMPTY', $empty['state']);
        self::assertSame([], $empty['nodes']);
        self::assertNull(self::fields(self::fields($empty['total'])['income'])['value']);
    }

    private function signIn(): void
    {
        $this->client->request('POST', '/api/v1/session', server: ['CONTENT_TYPE' => 'application/json'], content: json_encode([
            'email' => WorkspaceFixture::OWNER_EMAIL,
            'password' => WorkspaceFixture::OWNER_PASSWORD,
        ], JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame(204);
    }

    /** @return array<string, mixed> */
    private function read(string $uri): array
    {
        $this->client->request('GET', $uri);
        self::assertResponseIsSuccessful();
        $value = json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertIsArray($value);

        return self::fields($value);
    }

    private function account(string $id, string $workspace, string $label, string $kind): void
    {
        $this->connection->insert('account_financial_accounts', [
            'id' => $id, 'workspace_id' => $workspace, 'label' => $label, 'asset_code' => 'EUR', 'kind' => $kind,
            'valuation_mode' => 'TRANSACTIONS', 'liquidity_level' => 'IMMEDIATE', 'include_in_net_worth' => true,
            'include_in_emergency_fund' => false, 'opened_on' => '2026-01-01', 'version' => 1,
            'created_at' => '2026-01-01 12:00:00+00', 'updated_at' => '2026-01-01 12:00:00+00',
        ], ['include_in_net_worth' => ParameterType::BOOLEAN, 'include_in_emergency_fund' => ParameterType::BOOLEAN]);
    }

    private function category(string $id, string $workspace, string $type, string $label, bool $included, ?string $icon, ?string $color, ?string $parentId = null, int $depth = 1): void
    {
        $this->connection->insert('category_categories', [
            'id' => $id, 'workspace_id' => $workspace, 'type' => $type, 'label' => $label, 'parent_id' => $parentId,
            'icon' => $icon, 'color' => $color, 'default_analytic_axes' => '[]', 'budget_included' => $included,
            'sort_order' => 0, 'depth' => $depth, 'version' => 1,
            'created_at' => '2026-01-01 12:00:00+00', 'updated_at' => '2026-01-01 12:00:00+00',
        ], ['budget_included' => ParameterType::BOOLEAN]);
    }

    /** @param list<array{string, string, list<string>}> $splits */
    private function transaction(
        string $suffix,
        string $account,
        string $amount,
        string $nature,
        string $state = 'BOOKED',
        string $workspace = WorkspaceFixture::OWN_WORKSPACE,
        string $bookedOn = '2026-09-15',
        array $splits = [],
    ): void {
        $id = '00000000-0000-7000-8000-0000000001'.$suffix;
        $this->connection->transactional(function () use ($id, $workspace, $account, $amount, $state, $nature, $bookedOn, $suffix, $splits): void {
            $this->connection->insert('transaction_transactions', [
                'id' => $id, 'workspace_id' => $workspace, 'account_id' => $account, 'asset_code' => 'EUR',
                'amount_value' => $amount, 'amount_scale' => 2, 'state' => $state, 'nature' => $nature,
                'source' => 'MANUAL', 'booked_on' => $bookedOn, 'raw_label' => 'Ledger '.$suffix,
                'version' => 1, 'created_at' => $bookedOn.' 12:00:00+00', 'updated_at' => $bookedOn.' 12:00:00+00',
                'voided_at' => 'VOIDED' === $state ? $bookedOn.' 12:00:00+00' : null,
            ]);
            foreach ($splits as $index => [$category, $splitAmount, $axes]) {
                $this->connection->insert('transaction_splits', [
                    'id' => sprintf('00000000-0000-7000-8000-%012d', ((int) $suffix * 10) + $index),
                    'workspace_id' => $workspace, 'transaction_id' => $id, 'category_id' => $category,
                    'amount_value' => $splitAmount, 'amount_scale' => 2, 'asset_code' => 'EUR',
                    'analytic_axes' => json_encode($axes, JSON_THROW_ON_ERROR), 'position' => $index,
                    'created_at' => $bookedOn.' 12:00:00+00',
                ]);
            }
        });
    }

    /**
     * @param array<string, mixed> $value
     *
     * @return list<array<string, mixed>>
     */
    private static function rows(array $value, string $key): array
    {
        $rawRows = $value[$key] ?? null;
        self::assertIsArray($rawRows);
        $rows = [];
        foreach ($rawRows as $row) {
            $rows[] = self::fields($row);
        }

        return $rows;
    }

    private function transfer(string $suffix, string $source, string $target, string $amount, string $state = 'BOOKED'): void
    {
        $this->transaction($suffix.'1', $source, '-'.$amount, 'TRANSFER', $state);
        $this->transaction($suffix.'2', $target, $amount, 'TRANSFER', $state);
        $this->connection->insert('transaction_transfers', [
            'id' => '00000000-0000-7000-8000-0000000004'.$suffix.'3',
            'workspace_id' => WorkspaceFixture::OWN_WORKSPACE,
            'source_transaction_id' => '00000000-0000-7000-8000-0000000001'.$suffix.'1',
            'target_transaction_id' => '00000000-0000-7000-8000-0000000001'.$suffix.'2',
            'version' => 1, 'created_at' => '2026-09-15 12:00:00+00', 'updated_at' => '2026-09-15 12:00:00+00',
        ]);
    }

    private static function text(mixed $value): string
    {
        self::assertIsString($value);

        return $value;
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
