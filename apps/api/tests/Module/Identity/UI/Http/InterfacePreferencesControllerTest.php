<?php

declare(strict_types=1);

namespace App\Tests\Module\Identity\UI\Http;

use App\Module\Foundation\UI\Http\SignedCsrfToken;
use App\Module\Identity\Domain\PasswordHasher;
use App\Tests\Support\WorkspaceFixture;
use Doctrine\DBAL\Connection;
use Psr\Cache\CacheItemPoolInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class InterfacePreferencesControllerTest extends WebTestCase
{
    private const string URI = '/api/v1/interface-preferences';
    private const string GOAL = '00000000-0000-7000-8000-0000000000c1';
    private const array DEFAULT_PINS = [
        ['kind' => 'KPI', 'key' => 'cashIncome'],
        ['kind' => 'KPI', 'key' => 'budgetExpenses'],
        ['kind' => 'KPI', 'key' => 'cashSavingsRate'],
    ];

    private KernelBrowser $client;
    private Connection $connection;
    private WorkspaceFixture $fixture;

    protected function setUp(): void
    {
        WorkspaceFixture::requireDatabase();
        $this->client = self::createClient();
        $connection = self::getContainer()->get(Connection::class);
        self::assertInstanceOf(Connection::class, $connection);
        $this->connection = $connection;
        $this->fixture = new WorkspaceFixture($this->connection);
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

    public function testAWorkspaceWithoutAStoredRowReadsTheDefaultsAtVersionZero(): void
    {
        $this->signIn();

        self::assertSame(['includeUpcoming' => true, 'dashboardPins' => self::DEFAULT_PINS, 'version' => 0], $this->read());
        self::assertStringContainsString('no-store', (string) $this->client->getResponse()->headers->get('Cache-Control'));
    }

    public function testAFirstSaveInsertsTheRowAndTheNextReadReturnsIt(): void
    {
        $this->signIn();

        $saved = $this->save(false, 0);

        self::assertSame(['includeUpcoming' => false, 'dashboardPins' => self::DEFAULT_PINS, 'version' => 1], $saved);
        self::assertSame($saved, $this->read());
    }

    public function testEachSaveIncrementsTheVersionAndIsAudited(): void
    {
        $this->signIn();
        $this->save(false, 0);
        $second = $this->save(true, 1);

        self::assertSame(['includeUpcoming' => true, 'dashboardPins' => self::DEFAULT_PINS, 'version' => 2], $second);
        $events = $this->connection->fetchFirstColumn(
            'SELECT after_json::text FROM audit_events WHERE event_type = ? ORDER BY occurred_at, id',
            ['workspace.interface_preferences_updated'],
        );
        self::assertCount(2, $events);
        foreach ($events as $event) {
            self::assertIsString($event);
            self::assertStringNotContainsString('EUR', $event);
        }
    }

    public function testTwoEditsFromTheSameReadLeaveOnlyTheFirstOneApplied(): void
    {
        $this->signIn();
        $this->save(true, 0);

        $this->put(false, 1);
        self::assertResponseStatusCodeSame(200);

        $this->put(true, 1);
        self::assertResponseStatusCodeSame(409);
        self::assertResponseHeaderSame('content-type', 'application/problem+json');
        self::assertSame(['includeUpcoming' => false, 'dashboardPins' => self::DEFAULT_PINS, 'version' => 2], $this->read());
    }

    public function testASaveAtVersionZeroOnAnExistingRowIsStale(): void
    {
        $this->signIn();
        $this->save(false, 0);

        $this->put(true, 0);

        self::assertResponseStatusCodeSame(409);
        self::assertSame(['includeUpcoming' => false, 'dashboardPins' => self::DEFAULT_PINS, 'version' => 1], $this->read());
    }

    public function testMalformedBodiesAreRefused(): void
    {
        $this->signIn();
        foreach ([
            ['includeUpcoming' => 'yes', 'dashboardPins' => [], 'version' => 0],
            ['includeUpcoming' => true, 'dashboardPins' => [], 'version' => '0'],
            ['includeUpcoming' => true, 'dashboardPins' => []],
            ['includeUpcoming' => true, 'version' => 0],
            ['includeUpcoming' => true, 'dashboardPins' => [], 'version' => 0, 'workspaceId' => WorkspaceFixture::OTHER_WORKSPACE],
            ['includeUpcoming' => true, 'dashboardPins' => [], 'version' => -1],
        ] as $body) {
            $this->client->request('PUT', self::URI, server: ['CONTENT_TYPE' => 'application/json'], content: json_encode($body, JSON_THROW_ON_ERROR));
            self::assertResponseStatusCodeSame(422);
        }
        self::assertSame(0, $this->read()['version']);
    }

    public function testAnOrderedPinListIsStoredReadBackAndAudited(): void
    {
        $this->signIn();
        $pins = [['kind' => 'GOAL', 'goalId' => self::GOAL], ['kind' => 'KPI', 'key' => 'netSavingsRate']];

        $saved = $this->save(true, 0, $pins);

        self::assertSame($pins, $saved['dashboardPins']);
        self::assertSame($pins, $this->read()['dashboardPins']);
        $after = $this->connection->fetchOne('SELECT after_json::text FROM audit_events WHERE event_type = ?', ['workspace.interface_preferences_updated']);
        self::assertIsString($after);
        self::assertStringContainsString(self::GOAL, $after);
        self::assertStringContainsString('KPI:netSavingsRate', $after);
    }

    public function testAnEmptyPinListIsValid(): void
    {
        $this->signIn();

        self::assertSame([], $this->save(true, 0, [])['dashboardPins']);
        self::assertSame([], $this->read()['dashboardPins']);
    }

    public function testInvalidPinDocumentsAreRefused(): void
    {
        $this->signIn();
        $nine = array_map(static fn (string $key): array => ['kind' => 'KPI', 'key' => $key], [...\App\Module\Identity\Domain\DashboardPin::INDICATORS]);
        foreach ([
            'ninth entry' => array_slice($nine, 0, 9),
            'duplicate KPI' => [['kind' => 'KPI', 'key' => 'cashIncome'], ['kind' => 'KPI', 'key' => 'cashIncome']],
            'duplicate goal' => [['kind' => 'GOAL', 'goalId' => self::GOAL], ['kind' => 'GOAL', 'goalId' => self::GOAL]],
            'unknown key' => [['kind' => 'KPI', 'key' => 'netWorth']],
            'bad uuid' => [['kind' => 'GOAL', 'goalId' => 'not-a-uuid']],
            'extra field' => [['kind' => 'KPI', 'key' => 'cashIncome', 'label' => 'Revenus']],
            'unknown kind' => [['kind' => 'AXIS', 'key' => 'cashIncome']],
            'not a list' => ['a' => ['kind' => 'KPI', 'key' => 'cashIncome']],
        ] as $label => $pins) {
            $this->put(true, 0, $pins);
            self::assertResponseStatusCodeSame(422, $label);
        }
        self::assertSame(0, $this->read()['version']);
    }

    public function testPinsOfOneWorkspaceAreNeverReadByAnother(): void
    {
        $this->signIn();
        $this->save(true, 0, [['kind' => 'GOAL', 'goalId' => self::GOAL]]);
        $this->client->request('DELETE', '/api/v1/session');
        $this->signIn(WorkspaceFixture::OTHER_OWNER_EMAIL);

        self::assertSame(self::DEFAULT_PINS, $this->read()['dashboardPins']);
    }

    public function testANonJsonBodyIsRefusedWith415(): void
    {
        $this->signIn();

        $this->client->request('PUT', self::URI, server: ['CONTENT_TYPE' => 'text/plain'], content: 'includeUpcoming=false');

        self::assertResponseStatusCodeSame(415);
    }

    public function testOneWorkspaceNeverReadsOrOverwritesThePreferencesOfAnother(): void
    {
        $this->signIn();
        $this->save(false, 0);

        $this->client->request('DELETE', '/api/v1/session');
        self::assertResponseStatusCodeSame(204);
        $this->signIn(WorkspaceFixture::OTHER_OWNER_EMAIL);

        self::assertSame(['includeUpcoming' => true, 'dashboardPins' => self::DEFAULT_PINS, 'version' => 0], $this->read());
        $this->save(true, 0);

        $this->client->request('DELETE', '/api/v1/session');
        $this->signIn();
        self::assertSame(['includeUpcoming' => false, 'dashboardPins' => self::DEFAULT_PINS, 'version' => 1], $this->read());
        self::assertSame(2, $this->rows());
    }

    public function testASaveWithoutAValidCsrfTokenIsRefused(): void
    {
        $this->signIn();
        $this->client->setServerParameter('HTTP_X_CSRF_TOKEN', 'forged');

        $this->put(false, 0);

        self::assertResponseStatusCodeSame(403);
        $this->client->setServerParameter('HTTP_X_CSRF_TOKEN', $this->freshToken());
        self::assertSame(0, $this->read()['version']);
    }

    public function testAnAnonymousCallerReadsAndWritesNothing(): void
    {
        $this->client->request('GET', self::URI);
        self::assertResponseStatusCodeSame(401);
        $this->put(false, 0);
        self::assertResponseStatusCodeSame(401);
        self::assertSame(0, $this->rows());
    }

    private function rows(): int
    {
        $value = $this->connection->fetchOne('SELECT count(*) FROM identity_interface_preferences');
        self::assertIsNumeric($value);

        return (int) $value;
    }

    private function freshToken(): string
    {
        $csrf = $this->client->getCookieJar()->get(SignedCsrfToken::COOKIE_NAME);
        self::assertNotNull($csrf);

        return $csrf->getValue();
    }

    private function signIn(string $email = WorkspaceFixture::OWNER_EMAIL): void
    {
        $this->client->request('POST', '/api/v1/session', server: ['CONTENT_TYPE' => 'application/json'], content: json_encode([
            'email' => $email,
            'password' => WorkspaceFixture::OWNER_PASSWORD,
        ], JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame(204);
    }

    /** @return array<string, mixed> */
    private function read(): array
    {
        $this->client->request('GET', self::URI);
        self::assertResponseIsSuccessful();

        return $this->decode();
    }

    /**
     * @param ?array<mixed> $pins
     *
     * @return array<string, mixed>
     */
    private function save(bool $includeUpcoming, int $version, ?array $pins = null): array
    {
        $this->put($includeUpcoming, $version, $pins);
        self::assertResponseIsSuccessful();

        return $this->decode();
    }

    /** @param ?array<mixed> $pins */
    private function put(bool $includeUpcoming, int $version, ?array $pins = null): void
    {
        $this->client->request('PUT', self::URI, server: ['CONTENT_TYPE' => 'application/json'], content: json_encode([
            'includeUpcoming' => $includeUpcoming,
            'dashboardPins' => $pins ?? self::DEFAULT_PINS,
            'version' => $version,
        ], JSON_THROW_ON_ERROR));
    }

    /** @return array<string, mixed> */
    private function decode(): array
    {
        $data = json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertIsArray($data);
        $fields = [];
        foreach ($data as $key => $value) {
            self::assertIsString($key);
            $fields[$key] = $value;
        }

        return $fields;
    }
}
