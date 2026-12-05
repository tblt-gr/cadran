<?php

declare(strict_types=1);

namespace App\Tests\Module\Identity\Infrastructure\Persistence;

use App\Tests\Support\WorkspaceFixture;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Tester\CommandTester;

final class DisplayChoicesMigrationTest extends KernelTestCase
{
    private const string MIGRATION = 'DoctrineMigrations\\Version20261205120000';
    private Connection $connection;
    private WorkspaceFixture $fixture;
    private bool $atHead = true;

    protected function setUp(): void
    {
        WorkspaceFixture::requireDatabase();
        self::bootKernel();
        $this->connect();
        $this->fixture->reset();
        $this->migrate('down');
        $this->atHead = false;
        $this->fixture->seed();
    }

    protected function tearDown(): void
    {
        $this->fixture->reset();
        if (!$this->atHead) {
            $this->migrate('up');
        }
        parent::tearDown();
    }

    public function testExistingRowsKeepTheirChoicesAndGetTheDefaults(): void
    {
        $this->connection->insert('identity_interface_preferences', [
            'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'include_upcoming' => 'false', 'version' => 3, 'updated_at' => '2026-12-01 12:00:00+00',
        ]);
        $this->connection->insert('reporting_annual_report_preferences', [
            'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'columns' => '["cashIncome"]', 'incomplete_months' => 'include', 'version' => 2, 'updated_at' => '2026-12-01 12:00:00+00',
        ]);

        $this->migrate('up');
        $this->atHead = true;

        self::assertSame(
            ['include_upcoming' => false, 'amounts_hidden' => false, 'show_empty_transfer_accounts' => false, 'performance_columns' => '{}', 'version' => 3],
            $this->connection->fetchAssociative('SELECT include_upcoming, amounts_hidden, show_empty_transfer_accounts, performance_columns::text AS performance_columns, version FROM identity_interface_preferences'),
        );
        self::assertSame(
            ['show_changes' => false, 'version' => 2],
            $this->connection->fetchAssociative('SELECT show_changes, version FROM reporting_annual_report_preferences'),
        );

        $this->migrate('down');
        $this->atHead = false;

        self::assertSame(0, $this->connection->fetchOne("SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND column_name IN ('amounts_hidden', 'show_empty_transfer_accounts', 'performance_columns', 'show_changes')"));
    }

    private function connect(): void
    {
        $connection = self::getContainer()->get(Connection::class);
        self::assertInstanceOf(Connection::class, $connection);
        $this->connection = $connection;
        $this->fixture = new WorkspaceFixture($connection);
    }

    private function migrate(string $direction): void
    {
        $tester = new CommandTester((new Application(self::$kernel ?? self::bootKernel()))->find('doctrine:migrations:execute'));
        $tester->execute(['versions' => [self::MIGRATION], '--'.$direction => true, '--no-interaction' => true]);
        self::assertSame(Command::SUCCESS, $tester->getStatusCode(), $tester->getDisplay());
        self::ensureKernelShutdown();
        self::bootKernel();
        $this->connect();
    }
}
