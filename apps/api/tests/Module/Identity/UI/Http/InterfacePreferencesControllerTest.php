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
    private const string ACCOUNT = '00000000-0000-7000-8000-0000000000a1';
    private const array DEFAULT_CHOICES = ['amountsHidden' => false, 'showEmptyTransferAccounts' => false, 'performanceColumns' => [], 'showEmergencyFund' => true, 'theme' => 'dark', 'accent' => 'platine', 'language' => 'fr'];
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

        self::assertSame(['includeUpcoming' => true, 'dashboardPins' => self::DEFAULT_PINS, ...self::DEFAULT_CHOICES, 'version' => 0], $this->read());
        self::assertStringContainsString('no-store', (string) $this->client->getResponse()->headers->get('Cache-Control'));
    }

    public function testAFirstSaveInsertsTheRowAndTheNextReadReturnsIt(): void
    {
        $this->signIn();

        $saved = $this->save(false, 0);

        self::assertSame(['includeUpcoming' => false, 'dashboardPins' => self::DEFAULT_PINS, ...self::DEFAULT_CHOICES, 'version' => 1], $saved);
        self::assertSame($saved, $this->read());
    }

    public function testEachSaveIncrementsTheVersionAndIsAudited(): void
    {
        $this->signIn();
        $this->save(false, 0);
        $second = $this->save(true, 1);

        self::assertSame(['includeUpcoming' => true, 'dashboardPins' => self::DEFAULT_PINS, ...self::DEFAULT_CHOICES, 'version' => 2], $second);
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
        self::assertSame(['includeUpcoming' => false, 'dashboardPins' => self::DEFAULT_PINS, ...self::DEFAULT_CHOICES, 'version' => 2], $this->read());
    }

    public function testASaveAtVersionZeroOnAnExistingRowIsStale(): void
    {
        $this->signIn();
        $this->save(false, 0);

        $this->put(true, 0);

        self::assertResponseStatusCodeSame(409);
        self::assertSame(['includeUpcoming' => false, 'dashboardPins' => self::DEFAULT_PINS, ...self::DEFAULT_CHOICES, 'version' => 1], $this->read());
    }

    public function testTheDisplayChoicesAreStoredReadBackAndAudited(): void
    {
        $this->signIn();
        $columns = [self::ACCOUNT => ['taxes', 'startValue']];

        $saved = $this->save(true, 0, choices: ['amountsHidden' => true, 'showEmptyTransferAccounts' => true, 'performanceColumns' => $columns]);

        self::assertTrue($saved['amountsHidden']);
        self::assertTrue($saved['showEmptyTransferAccounts']);
        // The order of a list is the stored one.
        self::assertSame($columns, $saved['performanceColumns']);
        self::assertSame($saved, $this->read());
        $after = $this->connection->fetchOne('SELECT after_json::text FROM audit_events WHERE event_type = ?', ['workspace.interface_preferences_updated']);
        self::assertIsString($after);
        self::assertStringContainsString('"amountsHidden": "true"', $after);
        self::assertStringContainsString('"showEmptyTransferAccounts": "true"', $after);
        self::assertStringContainsString('"performanceColumnSets": "1"', $after);
        self::assertStringNotContainsString('startValue', $after);
    }

    public function testTheEmergencyFundCardCanBeHiddenFromTheDashboard(): void
    {
        $this->signIn();
        self::assertTrue($this->read()['showEmergencyFund']);

        $this->save(true, 0, choices: ['showEmergencyFund' => false]);

        self::assertFalse($this->read()['showEmergencyFund']);
        $after = $this->connection->fetchOne('SELECT after_json::text FROM audit_events WHERE event_type = ?', ['workspace.interface_preferences_updated']);
        self::assertIsString($after);
        self::assertStringContainsString('"showEmergencyFund": "false"', $after);
    }

    public function testTheThemeAndAccentAreStoredReadBackAndAudited(): void
    {
        $this->signIn();

        $this->save(true, 0, choices: ['theme' => 'system', 'accent' => 'orchidee']);

        $read = $this->read();
        self::assertSame(['system', 'orchidee'], [$read['theme'], $read['accent']]);
        $after = $this->connection->fetchOne('SELECT after_json::text FROM audit_events WHERE event_type = ?', ['workspace.interface_preferences_updated']);
        self::assertIsString($after);
        self::assertStringContainsString('"theme": "system"', $after);
        self::assertStringContainsString('"accent": "orchidee"', $after);
    }

    public function testAThemeOrAccentOutsideTheClosedSetsIsRefused(): void
    {
        $this->signIn();
        foreach ([['theme' => 'sepia'], ['theme' => null], ['accent' => 'vert'], ['accent' => '"><style>'], ['accent' => 1]] as $choice) {
            $this->client->request('PUT', self::URI, server: ['CONTENT_TYPE' => 'application/json'], content: json_encode(['includeUpcoming' => true, 'dashboardPins' => [], ...self::DEFAULT_CHOICES, 'performanceColumns' => new \stdClass(), 'version' => 0, ...$choice], JSON_THROW_ON_ERROR));
            self::assertResponseStatusCodeSame(422);
        }
        self::assertSame(0, $this->rows());
    }

    public function testNoCustomColumnsReadAsAnEmptyObject(): void
    {
        $this->signIn();
        $this->read();
        self::assertStringContainsString('"performanceColumns":{}', (string) $this->client->getResponse()->getContent());

        $this->save(true, 0);

        self::assertStringContainsString('"performanceColumns":{}', (string) $this->client->getResponse()->getContent());
    }

    public function testTheLargestColumnDocumentIsAccepted(): void
    {
        $this->signIn();
        $ids = array_map(static fn (int $n): string => 'column'.$n, range(1, 20));
        $columns = [];
        for ($n = 1; $n <= 200; ++$n) {
            $columns[self::accountId($n)] = 1 === $n ? $ids : ['gain'];
        }

        $saved = $this->save(true, 0, choices: ['performanceColumns' => $columns]);

        self::assertIsArray($saved['performanceColumns']);
        self::assertCount(200, $saved['performanceColumns']);
        self::assertSame($ids, $saved['performanceColumns'][self::accountId(1)]);
    }

    public function testInvalidDisplayChoicesAreRefused(): void
    {
        $this->signIn();
        $tooManyAccounts = [];
        for ($n = 1; $n <= 201; ++$n) {
            $tooManyAccounts[self::accountId($n)] = ['gain'];
        }
        foreach ([
            '201st account' => ['performanceColumns' => $tooManyAccounts],
            'twenty-first column' => ['performanceColumns' => [self::ACCOUNT => array_map(static fn (int $n): string => 'column'.$n, range(1, 21))]],
            'upper case id' => ['performanceColumns' => [self::ACCOUNT => ['Gain']]],
            'blank in id' => ['performanceColumns' => [self::ACCOUNT => ['gain ']]],
            'trailing newline' => ['performanceColumns' => [self::ACCOUNT => ["gain\n"]]],
            '42 characters' => ['performanceColumns' => [self::ACCOUNT => [str_repeat('a', 42)]]],
            'number id' => ['performanceColumns' => [self::ACCOUNT => [1]]],
            'duplicate id' => ['performanceColumns' => [self::ACCOUNT => ['gain', 'gain']]],
            'ids not a list' => ['performanceColumns' => [self::ACCOUNT => ['a' => 'gain']]],
            'ids not an array' => ['performanceColumns' => [self::ACCOUNT => 'gain']],
            'non-UUID account' => ['performanceColumns' => ['account-1' => ['gain']]],
            'list instead of object' => ['performanceColumns' => [['gain']]],
            'not an object' => ['performanceColumns' => 'gain'],
            'null columns' => ['performanceColumns' => null],
            'text flag' => ['amountsHidden' => 'true'],
            'numeric flag' => ['showEmptyTransferAccounts' => 1],
            'unknown language' => ['language' => 'de'],
            'regional language' => ['language' => 'en-GB'],
            'unknown field' => ['columns' => []],
        ] as $label => $choices) {
            $this->put(true, 0, choices: $choices);
            self::assertResponseStatusCodeSame(422, $label);
        }
        foreach (['amountsHidden', 'showEmptyTransferAccounts', 'performanceColumns', 'showEmergencyFund', 'language'] as $field) {
            $body = ['includeUpcoming' => true, 'dashboardPins' => [], ...self::DEFAULT_CHOICES, 'version' => 0];
            unset($body[$field]);
            $this->client->request('PUT', self::URI, server: ['CONTENT_TYPE' => 'application/json'], content: json_encode($body, JSON_THROW_ON_ERROR));
            self::assertResponseStatusCodeSame(422, $field.' missing');
        }
        self::assertSame(0, $this->rows());
    }

    public function testTheLanguageIsStoredReadBackAndAudited(): void
    {
        $this->signIn();
        self::assertSame('fr', $this->read()['language']);

        $this->save(true, 0, choices: ['language' => 'en']);

        self::assertSame('en', $this->read()['language']);
        $after = $this->connection->fetchOne('SELECT after_json::text FROM audit_events WHERE event_type = ?', ['workspace.interface_preferences_updated']);
        self::assertIsString($after);
        self::assertStringContainsString('"language": "en"', $after);
    }

    public function testTheProblemTextFollowsAcceptLanguageAndFallsBackToFrench(): void
    {
        $this->signIn();
        $body = json_encode(['version' => 0], JSON_THROW_ON_ERROR);
        $problem = function (string $header) use ($body): array {
            $this->client->request('PUT', self::URI, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT_LANGUAGE' => $header], content: $body);
            self::assertResponseStatusCodeSame(422, $header);
            $decoded = json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
            self::assertIsArray($decoded);

            return $decoded;
        };

        self::assertSame('Invalid interface preferences', $problem('en')['title']);
        self::assertSame('Invalid interface preferences', $problem('en-GB,fr;q=0.5')['title']);
        foreach (['fr', 'de', '*', '../../en', str_repeat('x', 500)] as $header) {
            self::assertSame('Préférences d’interface invalides', $problem($header)['title'], $header);
        }
    }

    public function testARefusedCsrfTokenIsExplainedInTheRequestedLanguage(): void
    {
        $this->signIn();

        $this->client->request('PUT', self::URI, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT_LANGUAGE' => 'en', 'HTTP_X_CSRF_TOKEN' => 'wrong'], content: '{}');

        self::assertResponseStatusCodeSame(403);
        self::assertStringContainsString('"title":"Missing or invalid anti-CSRF token"', (string) $this->client->getResponse()->getContent());
    }

    public function testAnOversizedBodyIsRefusedWith413(): void
    {
        $this->signIn();

        $this->client->request('PUT', self::URI, server: ['CONTENT_TYPE' => 'application/json'], content: str_repeat(' ', 65_537));

        self::assertResponseStatusCodeSame(413);
    }

    public function testDisplayChoicesOfOneWorkspaceAreNeverReadByAnother(): void
    {
        $this->signIn();
        $this->save(true, 0, choices: ['amountsHidden' => true, 'performanceColumns' => [self::ACCOUNT => ['gain']]]);
        $this->client->request('DELETE', '/api/v1/session');
        $this->signIn(WorkspaceFixture::OTHER_OWNER_EMAIL);

        $other = $this->read();

        self::assertFalse($other['amountsHidden']);
        self::assertSame([], $other['performanceColumns']);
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
            $this->client->request('PUT', self::URI, server: ['CONTENT_TYPE' => 'application/json'], content: json_encode([...self::DEFAULT_CHOICES, ...$body], JSON_THROW_ON_ERROR));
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

    public function testNinePinnedCardsAreStoredAndReadBack(): void
    {
        $this->signIn();
        $nine = array_map(static fn (string $key): array => ['kind' => 'KPI', 'key' => $key], array_slice(\App\Module\Identity\Domain\DashboardPin::INDICATORS, 0, 9));

        self::assertSame($nine, $this->save(true, 0, $nine)['dashboardPins']);
        self::assertSame($nine, $this->read()['dashboardPins']);
    }

    public function testInvalidPinDocumentsAreRefused(): void
    {
        $this->signIn();
        $indicators = array_map(static fn (string $key): array => ['kind' => 'KPI', 'key' => $key], [...\App\Module\Identity\Domain\DashboardPin::INDICATORS]);
        foreach ([
            'tenth entry' => array_slice($indicators, 0, 10),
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

        self::assertSame(['includeUpcoming' => true, 'dashboardPins' => self::DEFAULT_PINS, ...self::DEFAULT_CHOICES, 'version' => 0], $this->read());
        $this->save(true, 0);

        $this->client->request('DELETE', '/api/v1/session');
        $this->signIn();
        self::assertSame(['includeUpcoming' => false, 'dashboardPins' => self::DEFAULT_PINS, ...self::DEFAULT_CHOICES, 'version' => 1], $this->read());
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

    private static function accountId(int $n): string
    {
        return sprintf('00000000-0000-7000-8000-%012d', $n);
    }

    /**
     * @param ?array<mixed>        $pins
     * @param array<string, mixed> $choices
     *
     * @return array<string, mixed>
     */
    private function save(bool $includeUpcoming, int $version, ?array $pins = null, array $choices = []): array
    {
        $this->put($includeUpcoming, $version, $pins, $choices);
        self::assertResponseIsSuccessful();

        return $this->decode();
    }

    /**
     * @param ?array<mixed>        $pins
     * @param array<string, mixed> $choices
     */
    private function put(bool $includeUpcoming, int $version, ?array $pins = null, array $choices = []): void
    {
        $this->client->request('PUT', self::URI, server: ['CONTENT_TYPE' => 'application/json'], content: json_encode([
            'includeUpcoming' => $includeUpcoming,
            'dashboardPins' => $pins ?? self::DEFAULT_PINS,
            ...self::DEFAULT_CHOICES,
            ...$choices,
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
