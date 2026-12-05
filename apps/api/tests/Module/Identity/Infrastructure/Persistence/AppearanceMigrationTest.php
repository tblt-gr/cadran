<?php

declare(strict_types=1);

namespace App\Tests\Module\Identity\Infrastructure\Persistence;

use App\Tests\Support\WorkspaceFixture;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Tester\CommandTester;

final class AppearanceMigrationTest extends KernelTestCase
{
    private const string MIGRATION = 'DoctrineMigrations\\Version20261207120000';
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

    public function testExistingRowsGetTheDarkPlatinumDefaultsAndTheColumnsStayClosed(): void
    {
        $this->connection->insert('identity_interface_preferences', [
            'workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'version' => 3, 'updated_at' => '2026-12-01 12:00:00+00',
        ]);

        $this->migrate('up');
        $this->atHead = true;

        self::assertSame(
            ['theme' => 'dark', 'accent' => 'platine', 'version' => 3],
            $this->connection->fetchAssociative('SELECT theme, accent, version FROM identity_interface_preferences'),
        );
        $this->expectException(\Doctrine\DBAL\Exception::class);
        $this->connection->executeStatement("UPDATE identity_interface_preferences SET accent = 'vert'");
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
