<?php

declare(strict_types=1);

namespace App\Tests\Performance;

use App\Module\Foundation\Domain\WorkspaceScope;
use App\Module\Transactions\Infrastructure\Persistence\DbalLabelSuggestionReader;
use App\Tests\Support\WorkspaceFixture;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

/**
 * The label suggestions over 100 000 transactions: the read behind a 2 and a 6 character query
 * stays under 100 ms at the 95th percentile (asserted with PERF_ASSERT=1), and a selective text
 * is served by the trigram index.
 */
final class LabelSuggestionPerformanceTest extends KernelTestCase
{
    private const string WORKSPACE = '00000000-0000-7000-8000-0000000000e0';
    private const string ACCOUNT = '00000000-0000-7000-8000-0000000000e2';
    private const int ROW_COUNT = 100_000;
    private const int SAMPLES = 40;
    private const int BUDGET_MS = 100;

    private Connection $connection;

    protected function setUp(): void
    {
        WorkspaceFixture::requireDatabase();
        self::bootKernel();
        $connection = self::getContainer()->get(Connection::class);
        self::assertInstanceOf(Connection::class, $connection);
        $this->connection = $connection;
        $this->purge();
    }

    protected function tearDown(): void
    {
        $this->purge();
        parent::tearDown();
    }

    public function testATwoAndASixCharacterQueryStayInBudgetOnAHundredThousandRows(): void
    {
        $this->seed();
        $this->connection->executeStatement('ANALYZE transaction_transactions');
        $this->connection->executeStatement("SELECT gin_clean_pending_list('transaction_transactions_label_trgm_index'), gin_clean_pending_list('transaction_transactions_user_label_trgm_index')");

        $reader = new DbalLabelSuggestionReader($this->connection);
        $workspace = WorkspaceScope::fromString(self::WORKSPACE);
        $since = new \DateTimeImmutable('2024-09-01');

        $report = [];
        foreach (['two_characters' => 'ca', 'six_characters' => 'carref'] as $name => $q) {
            $samples = [];
            for ($sample = 0; $sample < self::SAMPLES; ++$sample) {
                $start = hrtime(true);
                $rows = $reader->transactions($workspace, $q, $since);
                $samples[] = (hrtime(true) - $start) / 1_000_000;
                self::assertNotSame([], $rows);
            }
            $latency = new LatencyStatistics($samples);
            $report[$name] = ['p50_ms' => $latency->percentile(50), 'p95_ms' => $latency->percentile(95), 'rows' => count($rows)];
        }
        $report['six_characters']['plan'] = $this->plan('carref');

        fwrite(STDOUT, "\nPERF-RESULT-BEGIN\n".json_encode($report, \JSON_PRETTY_PRINT | \JSON_THROW_ON_ERROR)."\nPERF-RESULT-END\n");

        self::assertStringContainsString('transaction_transactions_label_trgm_index', $report['six_characters']['plan']);
        if ('1' === getenv('PERF_ASSERT')) {
            self::assertLessThan(self::BUDGET_MS, $report['two_characters']['p95_ms']);
            self::assertLessThan(self::BUDGET_MS, $report['six_characters']['p95_ms']);
        }
    }

    /** The match clause of {@see DbalLabelSuggestionReader}, explained. */
    private function plan(string $q): string
    {
        $rows = $this->connection->fetchAllAssociative(
            'EXPLAIN (ANALYZE) SELECT t.id FROM transaction_transactions t WHERE t.workspace_id = :workspace_id'
            .' AND t.state IN (\'BOOKED\', \'PENDING\') AND t.nature IN (\'EXPENSE\', \'INCOME\', \'FEE\') AND t.booked_on >= \'2024-09-01\''
            .' AND (t.normalized_label LIKE :prefix OR t.normalized_label LIKE :word OR lower(t.user_label) LIKE :prefix OR lower(t.user_label) LIKE :word)'
            .' ORDER BY t.booked_on DESC, t.created_at DESC, t.id DESC LIMIT 2000',
            ['workspace_id' => self::WORKSPACE, 'prefix' => $q.'%', 'word' => '% '.$q.'%'],
        );

        return implode("\n", array_map(static fn (array $row): string => (string) $row['QUERY PLAN'], $rows));
    }

    private function seed(): void
    {
        $this->connection->executeStatement(
            'INSERT INTO identity_workspaces (id, name, timezone, base_currency, created_at) VALUES (:id, \'Suggestion perf\', \'Europe/Paris\', \'EUR\', now())',
            ['id' => self::WORKSPACE],
        );
        $this->connection->executeStatement(
            'INSERT INTO account_financial_accounts (id, workspace_id, label, asset_code, kind, valuation_mode, liquidity_level, include_in_net_worth, include_in_emergency_fund, opened_on, version, created_at, updated_at)'
            .' VALUES (:id, :workspace, \'Perf account\', \'EUR\', \'CURRENT\', \'TRANSACTIONS\', \'IMMEDIATE\', false, false, \'2010-01-01\', 1, now(), now())',
            ['id' => self::ACCOUNT, 'workspace' => self::WORKSPACE],
        );
        // Fifteen years of movements; one in 500 is the merchant the long query looks for.
        $this->connection->executeStatement(
            'INSERT INTO transaction_transactions (id, workspace_id, account_id, asset_code, amount_value, amount_scale, state, nature, source, booked_on, raw_label, version, created_at, updated_at)'
            .' SELECT gen_random_uuid(), :workspace, :account, \'EUR\', -12.34, 2, \'BOOKED\', \'EXPENSE\', \'MANUAL\', DATE \'2026-08-31\' - (n / 19),'
            .' CASE WHEN n % 500 = 0 THEN \'CB CARREFOUR PARIS \' || (n % 5) WHEN n % 10 = 0 THEN \'CB CAFE \' || (n % 40) ELSE \'CB MARCHAND \' || (n % 300) END,'
            .' 1, now(), now() FROM generate_series(0, :count) AS n',
            ['workspace' => self::WORKSPACE, 'account' => self::ACCOUNT, 'count' => self::ROW_COUNT - 1],
        );
    }

    private function purge(): void
    {
        foreach (['transaction_transactions', 'account_financial_accounts'] as $table) {
            $this->connection->executeStatement('DELETE FROM '.$table.' WHERE workspace_id = :w', ['w' => self::WORKSPACE]);
        }
        $this->connection->executeStatement('DELETE FROM identity_workspaces WHERE id = :w', ['w' => self::WORKSPACE]);
    }
}
