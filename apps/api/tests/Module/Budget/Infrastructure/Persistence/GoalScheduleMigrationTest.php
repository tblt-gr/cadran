<?php

declare(strict_types=1);

namespace App\Tests\Module\Budget\Infrastructure\Persistence;

use App\Module\Budget\Domain\Goals\GoalSchedule;
use App\Module\Budget\Domain\Goals\InvalidGoalSchedule;
use App\Module\Foundation\Domain\DecimalValue;
use App\Tests\Support\WorkspaceFixture;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Exception as DbalException;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Tester\CommandTester;

/**
 * Exercises the real upgrade boundary from GOAL-001 data to GOAL-003. The
 * regular migration gate proves empty and released-schema upgrades; this test
 * supplies the rows whose financial backfill and deferred count constraint
 * would otherwise remain unobserved.
 */
final class GoalScheduleMigrationTest extends KernelTestCase
{
    private const string MIGRATION = 'DoctrineMigrations\\Version20260928120000';
    /**
     * The goals unification dropped the columns this fixture writes. It and the
     * later migrations rewriting the same constraints are stepped back in this
     * order, then replayed in the opposite one, so the shared schema ends whole.
     */
    private const array LATER_MIGRATIONS = [
        'DoctrineMigrations\\Version20261112120000',
        'DoctrineMigrations\\Version20261111120000',
        'DoctrineMigrations\\Version20261108120000',
    ];
    private const string THREE_DECIMALS_ASSET = 'KWD';
    private const string EXACT_GOAL = '00000000-0000-7000-8000-0000000000d1';
    private const string EXACT_VERSION = '00000000-0000-7000-8000-0000000000d2';
    private const string IMPOSSIBLE_GOAL = '00000000-0000-7000-8000-0000000000d3';
    private const string IMPOSSIBLE_VERSION = '00000000-0000-7000-8000-0000000000d4';

    private Connection $connection;
    private WorkspaceFixture $fixture;
    private bool $migrationAtHead = true;
    /** @var list<string> */
    private array $steppedBack = [];

    protected function setUp(): void
    {
        WorkspaceFixture::requireDatabase();
        self::bootKernel();
        $connection = self::getContainer()->get(Connection::class);
        self::assertInstanceOf(Connection::class, $connection);
        $this->connection = $connection;
        $this->fixture = new WorkspaceFixture($connection);
        $this->fixture->reset();
        foreach (self::LATER_MIGRATIONS as $migration) {
            $this->runMigration($migration, 'down');
            $this->steppedBack[] = $migration;
        }
        $this->runMigration(self::MIGRATION, 'down');
        $this->migrationAtHead = false;
        $this->fixture->seed();
    }

    protected function tearDown(): void
    {
        if ($this->connection->isTransactionActive()) {
            $this->connection->rollBack();
        }
        if (!$this->migrationAtHead) {
            $this->runMigration(self::MIGRATION, 'up');
            $this->migrationAtHead = true;
        }
        // The rows of this test would not satisfy the later migrations.
        $this->fixture->reset();
        $this->connection->executeStatement('DELETE FROM reference_assets WHERE code = ?', [self::THREE_DECIMALS_ASSET]);
        while ([] !== $this->steppedBack) {
            $this->runMigration(array_pop($this->steppedBack), 'up');
        }
        parent::tearDown();
    }

    public function testItBackfillsExactSchedulesLeavesImpossibleTargetsNullAndEnforcesTwelveParts(): void
    {
        $this->insertAnnualVersion(self::EXACT_GOAL, self::EXACT_VERSION, '2000.00', 2);
        $this->insertAnnualVersion(self::IMPOSSIBLE_GOAL, self::IMPOSSIBLE_VERSION, '0.10', 2);

        $this->runMigration(self::MIGRATION, 'up');
        $this->migrationAtHead = true;

        self::assertSame('LINEAR', $this->connection->fetchOne('SELECT schedule_mode FROM budget_goal_versions WHERE id = ?', [self::EXACT_VERSION]));
        self::assertSame('12', $this->scalar('SELECT count(*) FROM budget_goal_schedule_parts WHERE goal_version_id = ?', [self::EXACT_VERSION]));
        self::assertTrue((bool) $this->connection->fetchOne('SELECT sum(amount) = 2000 FROM budget_goal_schedule_parts WHERE goal_version_id = ?', [self::EXACT_VERSION]));
        self::assertSame('166.67', $this->connection->fetchOne('SELECT round(amount, 2)::text FROM budget_goal_schedule_parts WHERE goal_version_id = ? AND month_index = 1', [self::EXACT_VERSION]));
        self::assertSame('166.63', $this->connection->fetchOne('SELECT round(amount, 2)::text FROM budget_goal_schedule_parts WHERE goal_version_id = ? AND month_index = 12', [self::EXACT_VERSION]));

        self::assertNull($this->connection->fetchOne('SELECT schedule_mode FROM budget_goal_versions WHERE id = ?', [self::IMPOSSIBLE_VERSION]));
        self::assertSame('0', $this->scalar('SELECT count(*) FROM budget_goal_schedule_parts WHERE goal_version_id = ?', [self::IMPOSSIBLE_VERSION]));

        $this->connection->beginTransaction();
        try {
            $this->connection->executeStatement('DELETE FROM budget_goal_schedule_parts WHERE goal_version_id = ? AND month_index = 12', [self::EXACT_VERSION]);
            $this->connection->commit();
            self::fail('The migrated schedule must retain exactly twelve parts.');
        } catch (DbalException) {
            if ($this->connection->isTransactionActive()) {
                $this->connection->rollBack();
            }
            $this->addToAssertionCount(1);
        }
        self::assertSame('12', $this->scalar('SELECT count(*) FROM budget_goal_schedule_parts WHERE goal_version_id = ?', [self::EXACT_VERSION]));
    }

    public function testTheSqlBackfillSplitsEveryReferenceTargetLikeTheDomainRule(): void
    {
        $this->connection->insert('reference_assets', ['code' => self::THREE_DECIMALS_ASSET, 'kind' => 'FIAT', 'display_name' => 'Kuwaiti dinar', 'storage_precision' => 8, 'display_precision' => 3, 'rounding_mode' => 'HALF_UP']);
        $cases = [
            ['2000.00', 2], ['1.00', 2], ['0.12', 2], ['0.13', 2], ['100.01', 2], ['99999999.99', 2],
            ['1.000', 3], ['0.002', 3],
            ['0.10', 2], ['10.005', 2],
        ];
        foreach ($cases as $index => [$target, $precision]) {
            $this->insertAnnualVersion(self::caseId('d', $index), self::caseId('e', $index), $target, 3 === $precision || '10.005' === $target ? 3 : 2, 3 === $precision ? self::THREE_DECIMALS_ASSET : 'EUR');
        }

        $this->runMigration(self::MIGRATION, 'up');
        $this->migrationAtHead = true;

        foreach ($cases as $index => [$target, $precision]) {
            $version = self::caseId('e', $index);
            try {
                $expected = GoalSchedule::linear(DecimalValue::fromString($target), $precision)->parts;
            } catch (InvalidGoalSchedule) {
                $expected = [];
            }
            $stored = $this->connection->fetchAllAssociative('SELECT month_index, round(amount, amount_scale)::text AS amount, amount_scale, amount = round(amount, amount_scale) AS exact FROM budget_goal_schedule_parts WHERE goal_version_id = ? ORDER BY month_index', [$version]);

            self::assertSame(
                array_map(static fn (DecimalValue $part): string => $part->toString(), $expected),
                array_column($stored, 'amount'),
                $target,
            );
            foreach ($stored as $part) {
                self::assertSame($precision, $part['amount_scale'], $target);
                self::assertTrue($part['exact'], $target);
            }
            self::assertSame([] === $expected ? null : 'LINEAR', $this->connection->fetchOne('SELECT schedule_mode FROM budget_goal_versions WHERE id = ?', [$version]), $target);
        }
    }

    public function testADryRunReadsNothingFromTheGoalVersions(): void
    {
        // Any query on the table would now fail the command.
        $this->connection->executeStatement('ALTER TABLE budget_goal_versions RENAME TO budget_goal_versions_hidden');
        try {
            $this->runMigration(self::MIGRATION, 'up', dryRun: true);
        } finally {
            $this->connection->executeStatement('ALTER TABLE budget_goal_versions_hidden RENAME TO budget_goal_versions');
        }
    }

    private static function caseId(string $prefix, int $index): string
    {
        return sprintf('00000000-0000-7000-8000-0000000%s%04d', $prefix, $index);
    }

    /** @param list<string> $parameters */
    private function scalar(string $sql, array $parameters): string
    {
        $value = $this->connection->fetchOne($sql, $parameters);
        self::assertIsScalar($value);

        return (string) $value;
    }

    private function runMigration(string $migration, string $direction, bool $dryRun = false): void
    {
        $tester = new CommandTester((new Application(self::$kernel ?? self::bootKernel()))->find('doctrine:migrations:execute'));
        $tester->execute([
            'versions' => [$migration],
            '--'.$direction => true,
            '--dry-run' => $dryRun,
            '--no-interaction' => true,
        ]);

        self::assertSame(Command::SUCCESS, $tester->getStatusCode(), $tester->getDisplay());

        // Doctrine freezes an executed migration instance. Rebooting mirrors
        // the separate console processes used by the migration gate and gives
        // the opposite direction a fresh instance.
        self::ensureKernelShutdown();
        self::bootKernel();
        $connection = self::getContainer()->get(Connection::class);
        self::assertInstanceOf(Connection::class, $connection);
        $this->connection = $connection;
        $this->fixture = new WorkspaceFixture($connection);
    }

    private function insertAnnualVersion(string $goalId, string $versionId, string $target, int $scale, string $asset = 'EUR'): void
    {
        $this->connection->insert('budget_goals', ['id' => $goalId, 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'label' => 'Existing annual goal', 'kind' => 'ANNUAL', 'metric' => 'NET_SAVINGS_TRANSFERS', 'scope_type' => 'WORKSPACE', 'scope_ref' => null, 'asset_code' => $asset, 'state' => 'ACTIVE', 'created_at' => '2026-01-01 12:00:00+00', 'created_by' => WorkspaceFixture::OWNER_ID, 'closed_at' => null, 'version' => 1]);
        $this->connection->insert('budget_goal_versions', ['id' => $versionId, 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'goal_id' => $goalId, 'version_no' => 1, 'effective_from' => '2026-01', 'year' => 2026, 'target_amount' => $target, 'target_scale' => $scale, 'ratio' => null, 'ratio_scale' => null, 'schedule_mode' => null, 'reason' => null, 'created_at' => '2026-01-01 12:00:00+00', 'created_by' => WorkspaceFixture::OWNER_ID]);
    }
}
