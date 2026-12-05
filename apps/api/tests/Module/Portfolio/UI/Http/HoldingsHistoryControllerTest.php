<?php

declare(strict_types=1);

namespace App\Tests\Module\Portfolio\UI\Http;

use App\Module\Foundation\UI\Http\SignedCsrfToken;
use App\Module\Identity\Domain\PasswordHasher;
use App\Tests\Support\PortfolioFixture;
use App\Tests\Support\WorkspaceFixture;
use Doctrine\DBAL\Connection;
use Psr\Cache\CacheItemPoolInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class HoldingsHistoryControllerTest extends WebTestCase
{
    private const string PEA = PortfolioFixture::ACCOUNT;
    private const string CTO = '00000000-0000-7000-8000-0000000000e1';
    private const string AV = '00000000-0000-7000-8000-0000000000e2';
    private const string FOREIGN = '00000000-0000-7000-8000-0000000000d7';
    private const string FOREIGN_INSTRUMENT = '00000000-0000-7000-8000-000000000b09';
    private const string W = PortfolioFixture::ETF;
    private const string A = PortfolioFixture::STOCK;

    private KernelBrowser $client;
    private WorkspaceFixture $fixture;
    private PortfolioFixture $portfolio;
    private bool $databaseReady = false;

    protected function setUp(): void
    {
        WorkspaceFixture::requireDatabase();
        $this->client = self::createClient();
        $connection = self::getContainer()->get(Connection::class);
        self::assertInstanceOf(Connection::class, $connection);
        $this->fixture = new WorkspaceFixture($connection);
        $this->databaseReady = true;
        $this->fixture->reset();
        $pool = self::getContainer()->get('cache.rate_limiter');
        self::assertInstanceOf(CacheItemPoolInterface::class, $pool);
        $pool->clear();
        $hasher = self::getContainer()->get(PasswordHasher::class);
        self::assertInstanceOf(PasswordHasher::class, $hasher);
        $this->fixture->seed($hasher);

        $this->portfolio = new PortfolioFixture($connection);
        $this->portfolio->account(self::PEA, label: 'PEA');
        $this->portfolio->account(self::CTO, label: 'CTO');
        $this->portfolio->account(self::AV, label: 'Assurance-vie');
        $this->portfolio->account(self::FOREIGN, WorkspaceFixture::OTHER_WORKSPACE, 'Voisin');
        $this->portfolio->instrument(self::W, name: 'ETF Monde', isin: 'IE00B4L5Y983');
        $this->portfolio->instrument(self::A, name: 'Action Alpha', isin: 'FR0000120073');
        $this->portfolio->instrument(self::FOREIGN_INSTRUMENT, WorkspaceFixture::OTHER_WORKSPACE, 'Titre voisin', 'US0378331005');
    }

    protected function tearDown(): void
    {
        if ($this->databaseReady) {
            $this->fixture->reset();
        }
        parent::tearDown();
    }

    public function testTheReferenceExampleReturnsTheExactSeriesInBothModes(): void
    {
        $this->login();
        $this->seedExample();

        $accounts = $this->history('by=ACCOUNT');
        self::assertSame(['by', 'from', 'to', 'assetCode', 'reason', 'truncated', 'dates', 'series'], array_keys($accounts));
        self::assertSame(['2026-03-31', '2026-04-30'], $accounts['dates']);
        self::assertSame('EUR', $accounts['assetCode']);
        self::assertNull($accounts['reason']);
        $series = self::list($accounts['series']);
        self::assertSame(['CTO', 'PEA'], array_column($series, 'label'));
        self::assertSame(['1500.00', '1550.00'], $series[1]['values']);
        self::assertSame(['2000.00', null], $series[0]['values']);
        self::assertSame(self::PEA, $series[1]['accountId']);

        $instruments = self::list($this->history('by=INSTRUMENT')['series']);
        self::assertSame(['Action Alpha', 'ETF Monde', 'Comptes valorisés en total'], array_column($instruments, 'label'));
        self::assertSame(['500.00', '450.00'], $instruments[0]['values']);
        self::assertSame(['1000.00', '1100.00'], $instruments[1]['values']);
        self::assertSame(['2000.00', null], $instruments[2]['values']);
        self::assertStringContainsString('no-store', (string) $this->client->getResponse()->headers->get('Cache-Control'));
    }

    public function testTheRangeBoundsTheDatesAndCarriesTheEarlierValuationForward(): void
    {
        $this->login();
        $this->seedExample();

        $history = $this->history('by=ACCOUNT&from=2026-04-01&to=2026-04-30');

        self::assertSame(['2026-04-30'], $history['dates']);
        self::assertSame('2026-04-01', $history['from']);
        self::assertSame(['1550.00'], self::list($history['series'])[1]['values']);
        self::assertSame([], $this->history('by=ACCOUNT&to=2026-02-01')['dates']);
    }

    public function testAnotherWorkspaceNeverAppears(): void
    {
        $this->login();
        $this->seedExample();
        $this->portfolio->account('00000000-0000-7000-8000-0000000000d8', WorkspaceFixture::OTHER_WORKSPACE, 'Voisin 2');

        foreach (['ACCOUNT', 'INSTRUMENT'] as $by) {
            $this->history('by='.$by);
            $content = (string) $this->client->getResponse()->getContent();
            self::assertStringNotContainsString('Voisin', $content);
            self::assertStringNotContainsString('Titre voisin', $content);
            self::assertStringNotContainsString(self::FOREIGN, $content);
        }
    }

    public function testAMalformedQueryIsABadRequest(): void
    {
        $this->login();
        foreach (['', 'by=account', 'by=DROP', 'by[]=ACCOUNT', 'by=ACCOUNT&from=2026-13-01', 'by=ACCOUNT&to=nope', 'by=ACCOUNT&from=2026-05-01&to=2026-04-01', 'by=ACCOUNT&to=2099-01-01'] as $query) {
            $this->client->request('GET', '/api/v1/holdings/history?'.$query, server: ['HTTP_ACCEPT' => 'application/json']);
            self::assertResponseStatusCodeSame(400, $query);
            self::assertSame('invalid_holdings_history_query', self::map(json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR))['code']);
        }
    }

    public function testMixedAssetsAnswerAnEmptySeriesWithTheirReason(): void
    {
        $this->login();
        $this->portfolio->account('00000000-0000-7000-8000-0000000000e3', label: 'Dollars', assetCode: 'USD');

        $history = $this->history('by=INSTRUMENT');

        self::assertNull($history['assetCode']);
        self::assertSame('MIXED_ASSETS', $history['reason']);
        self::assertSame([], $history['series']);
        self::assertSame([], $history['dates']);
    }

    public function testMoreThanFiftyAccountsAreTooLarge(): void
    {
        $this->login();
        for ($i = 1; $i <= 47; ++$i) {
            $this->portfolio->account(sprintf('00000000-0000-7000-8003-%012d', $i), label: sprintf('A %03d', $i));
        }
        $this->client->request('GET', '/api/v1/holdings/history?by=ACCOUNT', server: ['HTTP_ACCEPT' => 'application/json']);
        self::assertResponseStatusCodeSame(200);
        $this->portfolio->account('00000000-0000-7000-8003-000000000099', label: 'A 099');

        $this->client->request('GET', '/api/v1/holdings/history?by=ACCOUNT', server: ['HTTP_ACCEPT' => 'application/json']);

        self::assertResponseStatusCodeSame(422);
        self::assertSame('holdings_too_large', self::map(json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR))['code']);
    }

    public function testTheReadRequiresASession(): void
    {
        $this->client->request('GET', '/api/v1/holdings/history?by=ACCOUNT', server: ['HTTP_ACCEPT' => 'application/json']);
        self::assertResponseStatusCodeSame(401);
    }

    /** PEA holds the ETF and the stock; CTO is valued in total, then partially (a missing price). */
    private function seedExample(): void
    {
        $this->buy(self::PEA, self::W, '10', '1000.00');
        $this->buy(self::PEA, self::A, '5', '500.00');
        $this->value(self::PEA, '2026-03-31', [[self::W, '100.00'], [self::A, '100.00']]);
        $this->value(self::PEA, '2026-04-30', [[self::W, '110.00'], [self::A, '90.00']]);
        $this->buy(self::CTO, self::W, '10', '1000.00', '1000.00');
        $this->postValuation(self::CTO, ['valuedOn' => '2026-03-31', 'detail' => 'TOTAL', 'totalValue' => ['value' => '2000.00', 'assetCode' => 'EUR']]);
        self::assertResponseStatusCodeSame(201, (string) $this->client->getResponse()->getContent());
        $this->value(self::CTO, '2026-04-30', [[self::W, null]]);
    }

    private function login(): void
    {
        $this->client->request('GET', '/api/v1/session');
        $csrf = $this->client->getCookieJar()->get(SignedCsrfToken::COOKIE_NAME);
        self::assertNotNull($csrf);
        $this->client->setServerParameter('HTTP_X_CSRF_TOKEN', $csrf->getValue());
        $this->send('POST', '/api/v1/session', ['email' => WorkspaceFixture::OWNER_EMAIL, 'password' => WorkspaceFixture::OWNER_PASSWORD]);
        self::assertResponseStatusCodeSame(204);
    }

    private function buy(string $account, string $instrument, string $quantity, string $gross, string $deposit = '9000.00'): void
    {
        $this->send('POST', '/api/v1/accounts/'.$account.'/portfolio-operations', ['type' => 'DEPOSIT', 'tradeDate' => '2026-03-02', 'grossAmount' => ['value' => $deposit, 'assetCode' => 'EUR']]);
        self::assertResponseStatusCodeSame(201);
        $this->send('POST', '/api/v1/accounts/'.$account.'/portfolio-operations', ['type' => 'BUY', 'tradeDate' => '2026-03-03', 'instrumentId' => $instrument,
            'quantity' => $quantity, 'unitPrice' => (string) \Brick\Math\BigDecimal::of($gross)->dividedBy($quantity, 4), 'grossAmount' => ['value' => $gross, 'assetCode' => 'EUR']]);
        self::assertResponseStatusCodeSame(201, (string) $this->client->getResponse()->getContent());
    }

    /** @param list<array{string, ?string}> $prices instrument and price */
    private function value(string $account, string $day, array $prices): void
    {
        $this->postValuation($account, ['valuedOn' => $day, 'detail' => 'POSITIONS', 'prices' => array_map(
            static fn (array $price): array => ['instrumentId' => $price[0], 'price' => $price[1], 'priceDate' => null === $price[1] ? null : $day],
            $prices,
        )]);
        self::assertResponseStatusCodeSame(201, (string) $this->client->getResponse()->getContent());
    }

    /** @param array<string, mixed> $body */
    private function postValuation(string $account, array $body): void
    {
        $this->send('POST', '/api/v1/accounts/'.$account.'/portfolio-valuations', $body);
    }

    /** @return array<string, mixed> */
    private function history(string $query): array
    {
        $this->client->request('GET', '/api/v1/holdings/history?'.$query, server: ['HTTP_ACCEPT' => 'application/json']);
        self::assertResponseStatusCodeSame(200, (string) $this->client->getResponse()->getContent());

        return self::map(json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR));
    }

    /** @param array<string, mixed> $body */
    private function send(string $method, string $uri, array $body): void
    {
        $this->client->request($method, $uri, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], content: json_encode($body, JSON_THROW_ON_ERROR));
    }

    /** @return list<array<string, mixed>> */
    private static function list(mixed $value): array
    {
        self::assertIsArray($value);

        return array_values(array_map(self::map(...), $value));
    }

    /** @return array<string, mixed> */
    private static function map(mixed $value): array
    {
        self::assertIsArray($value);
        $typed = [];
        foreach ($value as $key => $item) {
            $typed[(string) $key] = $item;
        }

        return $typed;
    }
}
