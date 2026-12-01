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

/**
 * A transfer into or out of a securities portfolio moves its cash and its valuation without a manual step, and an
 * operation never outlives the transfer leg it is linked to, whatever the account.
 */
final class PortfolioTransferSyncTest extends WebTestCase
{
    private const string PORTFOLIO = PortfolioFixture::ACCOUNT;
    private const string CURRENT = '00000000-0000-7000-8000-0000000000d3';
    private const string OTHER_CURRENT = '00000000-0000-7000-8000-0000000000d4';
    private const string LIFE = '00000000-0000-7000-8000-0000000000d5';
    private const string DOLLAR = '00000000-0000-7000-8000-0000000000d6';
    private const string SECOND_PORTFOLIO = '00000000-0000-7000-8000-0000000000d7';
    private const string FUND = '00000000-0000-7000-8000-000000000b03';

    private KernelBrowser $client;
    private Connection $connection;
    private WorkspaceFixture $fixture;
    private bool $databaseReady = false;

    protected function setUp(): void
    {
        WorkspaceFixture::requireDatabase();
        $this->client = self::createClient();
        $connection = self::getContainer()->get(Connection::class);
        self::assertInstanceOf(Connection::class, $connection);
        $this->connection = $connection;
        $this->fixture = new WorkspaceFixture($connection);
        $this->databaseReady = true;
        $this->fixture->reset();
        $pool = self::getContainer()->get('cache.rate_limiter');
        self::assertInstanceOf(CacheItemPoolInterface::class, $pool);
        $pool->clear();
        $hasher = self::getContainer()->get(PasswordHasher::class);
        self::assertInstanceOf(PasswordHasher::class, $hasher);
        $this->fixture->seed($hasher);

        $portfolio = new PortfolioFixture($connection);
        $portfolio->account();
        $portfolio->account(self::CURRENT, label: 'Compte courant', kind: 'CURRENT', valuationMode: 'TRANSACTIONS');
        $portfolio->account(self::OTHER_CURRENT, label: 'Livret', kind: 'CURRENT', valuationMode: 'TRANSACTIONS');
        $portfolio->instrument(PortfolioFixture::ETF, name: 'ETF Monde', isin: 'IE00B4L5Y983');

        $this->client->request('GET', '/api/v1/session');
        $csrf = $this->client->getCookieJar()->get(SignedCsrfToken::COOKIE_NAME);
        self::assertNotNull($csrf);
        $this->client->setServerParameter('HTTP_X_CSRF_TOKEN', $csrf->getValue());
        $this->send('POST', '/api/v1/session', ['email' => WorkspaceFixture::OWNER_EMAIL, 'password' => WorkspaceFixture::OWNER_PASSWORD]);
        self::assertResponseStatusCodeSame(204);
    }

    protected function tearDown(): void
    {
        if ($this->databaseReady) {
            $this->fixture->reset();
        }
        parent::tearDown();
    }

    public function testATransferIntoAPortfolioRecordsTheLinkedDepositAndMovesTheValuation(): void
    {
        $this->recordTotal('2026-03-05', '1000.00');

        $transfer = $this->createTransfer(self::CURRENT, self::PORTFOLIO, '500.00', '2026-03-10');

        $operation = $this->activeOperations()[0] ?? null;
        self::assertNotNull($operation);
        self::assertSame('DEPOSIT', $operation['operation_type']);
        self::assertSame('2026-03-10', $operation['trade_date']);
        self::assertSame($this->legOn($transfer, self::PORTFOLIO), $operation['linked_transaction_id']);
        self::assertSame('500', $this->cashBalance());
        self::assertSame('1500', $this->latestTotal());
        self::assertSame([], $this->cashWarnings());
    }

    public function testNoValuationIsInventedWhenThePortfolioWasNeverValued(): void
    {
        $this->createTransfer(self::CURRENT, self::PORTFOLIO, '500.00', '2026-03-10');

        self::assertCount(1, $this->activeOperations());
        self::assertSame('500', $this->cashBalance());
        self::assertNull($this->latestTotal());
    }

    public function testATransferOutOfAPortfolioRecordsAWithdrawal(): void
    {
        $this->recordTotal('2026-03-05', '1000.00');
        $this->createTransfer(self::CURRENT, self::PORTFOLIO, '500.00', '2026-03-10');

        $this->createTransfer(self::PORTFOLIO, self::OTHER_CURRENT, '200.00', '2026-03-12');

        self::assertSame(['DEPOSIT', 'WITHDRAWAL'], array_column($this->activeOperations(), 'operation_type'));
        self::assertSame('300', $this->cashBalance());
        self::assertSame('1300', $this->latestTotal());
        self::assertSame([], $this->cashWarnings());
    }

    public function testMovingTheTransferDateMovesTheLinkedOperation(): void
    {
        $transfer = $this->createTransfer(self::CURRENT, self::PORTFOLIO, '500.00', '2026-03-10');

        $this->send('PUT', '/api/v1/transfers/'.$this->string($transfer['id']), [
            'sourceAccountId' => self::CURRENT, 'targetAccountId' => self::PORTFOLIO, 'state' => 'BOOKED',
            'bookedOn' => '2026-03-12', 'valueOn' => null, 'label' => 'Virement PEA', 'note' => null, 'fee' => null,
            'version' => $transfer['version'],
        ]);

        self::assertResponseIsSuccessful((string) $this->client->getResponse()->getContent());
        $operations = $this->activeOperations();
        self::assertCount(1, $operations);
        self::assertSame('2026-03-12', $operations[0]['trade_date']);
        self::assertSame([], $this->cashWarnings());
    }

    public function testVoidingTheTransferVoidsTheOperationAndRestoresTheValuation(): void
    {
        $this->recordTotal('2026-03-05', '1000.00');
        $transfer = $this->createTransfer(self::CURRENT, self::PORTFOLIO, '500.00', '2026-03-10');

        $this->send('POST', '/api/v1/transfers/'.$this->string($transfer['id']).'/void', ['version' => $transfer['version']]);

        self::assertResponseIsSuccessful((string) $this->client->getResponse()->getContent());
        self::assertSame([], $this->activeOperations());
        self::assertSame('0', $this->cashBalance());
        self::assertSame('1000', $this->latestTotal());
    }

    public function testNoValuationIsPublishedWhenSecuritiesWereBoughtAfterTheLastValuation(): void
    {
        $this->recordTotal('2026-03-05', '1000.00');
        $this->recordOperation(['type' => 'DEPOSIT', 'tradeDate' => '2026-03-06', 'grossAmount' => $this->eur('400.00')]);
        $this->recordOperation([
            'type' => 'BUY', 'tradeDate' => '2026-03-08', 'instrumentId' => PortfolioFixture::ETF,
            'quantity' => '4', 'unitPrice' => '100', 'grossAmount' => $this->eur('400.00'),
        ]);

        $this->createTransfer(self::CURRENT, self::PORTFOLIO, '100.00', '2026-03-10');

        self::assertSame('100', $this->cashBalance());
        // The deposit refreshed the TOTAL valuation (1000 + 400); the purchase and the transfer then find no price to carry.
        self::assertSame('1400', $this->latestTotal());
    }

    public function testAnObservedCashGapOfTheLastValuationIsKept(): void
    {
        $this->send('POST', '/api/v1/accounts/'.self::PORTFOLIO.'/portfolio-valuations', [
            'valuedOn' => '2026-03-05', 'detail' => 'TOTAL', 'totalValue' => $this->eur('1000.00'), 'observedCash' => $this->eur('200.00'),
        ]);
        self::assertResponseStatusCodeSame(201, (string) $this->client->getResponse()->getContent());

        $this->createTransfer(self::CURRENT, self::PORTFOLIO, '100.00', '2026-03-10');

        self::assertSame('1100', $this->latestTotal());
        self::assertSame('OBSERVED', $this->connection->fetchOne(
            'SELECT cash_source FROM portfolio_valuations WHERE account_id = :account AND superseded_at IS NULL ORDER BY valued_on DESC, recorded_at DESC LIMIT 1',
            ['account' => self::PORTFOLIO],
        ));
    }

    public function testAnArchivedPortfolioRefusesTheChangesItCannotSynchronize(): void
    {
        $transfer = $this->createTransfer(self::CURRENT, self::PORTFOLIO, '500.00', '2026-03-10');
        $this->connection->executeStatement('UPDATE account_financial_accounts SET archived_at = now() WHERE id = :id', ['id' => self::PORTFOLIO]);
        $id = $this->string($transfer['id']);
        $body = [
            'sourceAccountId' => self::CURRENT, 'targetAccountId' => self::PORTFOLIO, 'state' => 'BOOKED',
            'bookedOn' => '2026-03-12', 'valueOn' => null, 'label' => 'Virement PEA', 'note' => null, 'fee' => null,
            'version' => $transfer['version'],
        ];

        $this->send('PUT', '/api/v1/transfers/'.$id, $body);
        self::assertResponseStatusCodeSame(409, (string) $this->client->getResponse()->getContent());
        $this->send('POST', '/api/v1/transfers/'.$id.'/void', ['version' => $transfer['version']]);
        self::assertResponseStatusCodeSame(409, (string) $this->client->getResponse()->getContent());

        $operations = $this->activeOperations();
        self::assertCount(1, $operations);
        self::assertSame('2026-03-10', $operations[0]['trade_date']);
        self::assertSame(0, $this->connection->fetchOne('SELECT count(*) FROM transaction_transfers WHERE id = :id AND voided_at IS NOT NULL', ['id' => $id]));

        $this->send('PUT', '/api/v1/transfers/'.$id, ['bookedOn' => '2026-03-10', 'label' => 'Nouveau libellé'] + $body);
        self::assertResponseIsSuccessful((string) $this->client->getResponse()->getContent());
    }

    public function testATransferBetweenCurrentAccountsTouchesNoPortfolio(): void
    {
        $this->createTransfer(self::CURRENT, self::OTHER_CURRENT, '500.00', '2026-03-10');

        self::assertSame([], $this->activeOperations());
    }

    public function testVoidingTheTransferVoidsAPaymentLinkedByHandOnALifeInsuranceContract(): void
    {
        $transfer = $this->linkedPremium();
        self::assertSame('500.00', $this->cumulativePremiums());

        $this->voidTransfer($transfer);

        self::assertResponseIsSuccessful((string) $this->client->getResponse()->getContent());
        self::assertSame([], $this->activeOperations(self::LIFE));
        self::assertSame(['VOIDED'], $this->operationStates(self::LIFE));
        self::assertSame('0', self::trim($this->cumulativePremiums()));
    }

    public function testADateChangeLeavesAPaymentLinkedByHandOnALifeInsuranceContractAsItIs(): void
    {
        $transfer = $this->linkedPremium();

        $this->updateTransfer($transfer, self::CURRENT, self::LIFE, '2026-03-12');

        self::assertResponseIsSuccessful((string) $this->client->getResponse()->getContent());
        self::assertSame(['2026-03-10'], array_column($this->activeOperations(self::LIFE), 'trade_date'));
    }

    public function testVoidingACrossAssetTransferVoidsTheLinkedOperation(): void
    {
        $this->account(self::DOLLAR, 'Compte USD', 'CURRENT', 'TRANSACTIONS', 'USD');
        $this->send('POST', '/api/v1/transfers', [
            'sourceAccountId' => self::DOLLAR, 'targetAccountId' => self::PORTFOLIO,
            'sourceAmount' => ['value' => '550.00', 'assetCode' => 'USD'], 'targetAmount' => $this->eur('500.00'),
            'state' => 'BOOKED', 'bookedOn' => '2026-03-10', 'valueOn' => null, 'label' => 'Virement PEA', 'note' => null, 'fee' => null,
        ]);
        self::assertResponseStatusCodeSame(201, (string) $this->client->getResponse()->getContent());
        $transfer = $this->decode();
        self::assertSame([], $this->activeOperations());
        $this->recordOperation([
            'type' => 'DEPOSIT', 'tradeDate' => '2026-03-10', 'grossAmount' => $this->eur('500.00'),
            'linkedTransactionId' => $this->legOn($transfer, self::PORTFOLIO),
        ]);

        $this->voidTransfer($transfer);

        self::assertResponseIsSuccessful((string) $this->client->getResponse()->getContent());
        self::assertSame([], $this->activeOperations());
        self::assertSame('0', $this->cashBalance());
    }

    public function testALegFoundOnAnotherAccountVoidsTheOperationOfTheOldOne(): void
    {
        $transfer = $this->createTransfer(self::CURRENT, self::PORTFOLIO, '500.00', '2026-03-10');
        $this->moveLeg($transfer, self::PORTFOLIO, self::OTHER_CURRENT);

        $this->updateTransfer($transfer, self::CURRENT, self::OTHER_CURRENT, '2026-03-10');

        self::assertResponseIsSuccessful((string) $this->client->getResponse()->getContent());
        self::assertSame([], $this->activeOperations());
        self::assertSame('0', $this->cashBalance());
    }

    public function testALegMovedToAnotherSecuritiesPortfolioIsRecordedThere(): void
    {
        $this->account(self::SECOND_PORTFOLIO, 'PEA', 'PORTFOLIO', 'PORTFOLIO');
        $transfer = $this->createTransfer(self::CURRENT, self::PORTFOLIO, '500.00', '2026-03-10');
        $this->moveLeg($transfer, self::PORTFOLIO, self::SECOND_PORTFOLIO);

        $this->updateTransfer($transfer, self::CURRENT, self::SECOND_PORTFOLIO, '2026-03-10');

        self::assertResponseIsSuccessful((string) $this->client->getResponse()->getContent());
        self::assertSame([], $this->activeOperations());
        self::assertSame(['DEPOSIT'], array_column($this->activeOperations(self::SECOND_PORTFOLIO), 'operation_type'));
    }

    public function testAnArchivedContractRefusesTheVoidAndNothingChanges(): void
    {
        $transfer = $this->linkedPremium();
        $this->connection->executeStatement('UPDATE account_financial_accounts SET archived_at = now() WHERE id = :id', ['id' => self::LIFE]);

        $this->voidTransfer($transfer);

        $this->assertRefusedAndUntouched($transfer, 'portfolio_account_inactive');
    }

    public function testAPaymentWhoseUnitsWereSoldSinceRefusesTheVoidAndNothingChanges(): void
    {
        $transfer = $this->linkedPremium([
            'direction' => 'IN', 'instrumentId' => PortfolioFixture::ETF, 'quantity' => '5', 'unitPrice' => '100', 'amount' => $this->eur('500.00'),
        ]);
        $this->send('POST', '/api/v1/accounts/'.self::LIFE.'/portfolio-operations', [
            'type' => 'PARTIAL_SURRENDER', 'tradeDate' => '2026-03-20', 'grossAmount' => $this->eur('100.00'),
            'legs' => [['direction' => 'OUT', 'instrumentId' => PortfolioFixture::ETF, 'quantity' => '1', 'unitPrice' => '100', 'amount' => $this->eur('100.00')]],
        ]);
        self::assertResponseStatusCodeSame(201, (string) $this->client->getResponse()->getContent());

        $this->voidTransfer($transfer);

        $this->assertRefusedAndUntouched($transfer, 'position_would_go_negative', 2);
    }

    /** @return array<string, mixed> */
    private function createTransfer(string $from, string $to, string $amount, string $bookedOn): array
    {
        $this->send('POST', '/api/v1/transfers', [
            'sourceAccountId' => $from, 'targetAccountId' => $to,
            'sourceAmount' => ['value' => $amount, 'assetCode' => 'EUR'], 'targetAmount' => ['value' => $amount, 'assetCode' => 'EUR'],
            'state' => 'BOOKED', 'bookedOn' => $bookedOn, 'valueOn' => null, 'label' => 'Virement PEA', 'note' => null, 'fee' => null,
        ]);
        self::assertResponseStatusCodeSame(201, (string) $this->client->getResponse()->getContent());

        return $this->decode();
    }

    /**
     * A life-insurance contract with a 500.00 payment linked by hand to the incoming leg of a transfer.
     *
     * @param array<string, mixed>|null $support
     *
     * @return array<string, mixed> the transfer
     */
    private function linkedPremium(?array $support = null): array
    {
        $this->account(self::LIFE, 'Assurance-vie', 'INSURANCE_CONTRACT', 'PORTFOLIO');
        (new PortfolioFixture($this->connection))->euroFund(self::FUND);
        $this->send('PUT', '/api/v1/accounts/'.self::LIFE.'/life-insurance-contract', [
            'insurer' => 'Assureur Démo', 'subscribedOn' => '2026-01-01', 'managementMode' => 'FREE', 'contractNumber' => 'AV-00012345',
        ]);
        self::assertResponseStatusCodeSame(201, (string) $this->client->getResponse()->getContent());
        $transfer = $this->createTransfer(self::CURRENT, self::LIFE, '500.00', '2026-03-10');
        $this->send('POST', '/api/v1/accounts/'.self::LIFE.'/portfolio-operations', [
            'type' => 'PREMIUM', 'tradeDate' => '2026-03-10', 'grossAmount' => $this->eur('500.00'),
            'linkedTransactionId' => $this->legOn($transfer, self::LIFE),
            'legs' => [$support ?? ['direction' => 'IN', 'instrumentId' => self::FUND, 'amount' => $this->eur('500.00')]],
        ]);
        self::assertResponseStatusCodeSame(201, (string) $this->client->getResponse()->getContent());

        return $transfer;
    }

    private function account(string $id, string $label, string $kind, string $valuationMode, string $assetCode = 'EUR'): void
    {
        (new PortfolioFixture($this->connection))->account($id, label: $label, kind: $kind, valuationMode: $valuationMode, assetCode: $assetCode);
    }

    private function cumulativePremiums(): string
    {
        $this->client->request('GET', '/api/v1/accounts/'.self::LIFE.'/life-insurance-summary?asOf=2026-11-01', server: ['HTTP_ACCEPT' => 'application/json']);
        self::assertResponseIsSuccessful((string) $this->client->getResponse()->getContent());
        $cumulative = $this->decode()['cumulative'];
        self::assertIsArray($cumulative);

        return $this->string($cumulative['premiums']);
    }

    /** @param array<string, mixed> $transfer */
    private function voidTransfer(array $transfer): void
    {
        $this->send('POST', '/api/v1/transfers/'.$this->string($transfer['id']).'/void', ['version' => $transfer['version']]);
    }

    /** @param array<string, mixed> $transfer */
    private function updateTransfer(array $transfer, string $from, string $to, string $bookedOn): void
    {
        $this->send('PUT', '/api/v1/transfers/'.$this->string($transfer['id']), [
            'sourceAccountId' => $from, 'targetAccountId' => $to, 'state' => 'BOOKED',
            'bookedOn' => $bookedOn, 'valueOn' => null, 'label' => 'Virement PEA', 'note' => null, 'fee' => null,
            'version' => $transfer['version'],
        ]);
    }

    /**
     * No application path moves a transfer leg today, so the row is moved underneath the transfer.
     *
     * @param array<string, mixed> $transfer
     */
    private function moveLeg(array $transfer, string $from, string $to): void
    {
        $this->connection->executeStatement(
            'UPDATE transaction_transactions SET account_id = :account WHERE id = :id',
            ['account' => $to, 'id' => $this->legOn($transfer, $from)],
        );
    }

    /** @param array<string, mixed> $transfer */
    private function assertRefusedAndUntouched(array $transfer, string $reason, int $activeOperations = 1): void
    {
        self::assertResponseStatusCodeSame(409, (string) $this->client->getResponse()->getContent());
        self::assertSame($reason, $this->decode()['reason']);
        self::assertCount($activeOperations, $this->activeOperations(self::LIFE));
        self::assertSame(0, $this->connection->fetchOne('SELECT count(*) FROM transaction_transfers WHERE id = :id AND voided_at IS NOT NULL', ['id' => $transfer['id']]));
        self::assertSame(0, $this->connection->fetchOne('SELECT count(*) FROM transaction_transactions WHERE voided_at IS NOT NULL'));
    }

    /** @return list<mixed> */
    private function operationStates(string $accountId): array
    {
        return $this->connection->fetchFirstColumn('SELECT state FROM portfolio_operations WHERE account_id = :account', ['account' => $accountId]);
    }

    private function recordTotal(string $valuedOn, string $total): void
    {
        $this->send('POST', '/api/v1/accounts/'.self::PORTFOLIO.'/portfolio-valuations', [
            'valuedOn' => $valuedOn, 'detail' => 'TOTAL', 'totalValue' => ['value' => $total, 'assetCode' => 'EUR'],
        ]);
        self::assertResponseStatusCodeSame(201, (string) $this->client->getResponse()->getContent());
    }

    /** @param array<string, mixed> $body */
    private function recordOperation(array $body): void
    {
        $this->send('POST', '/api/v1/accounts/'.self::PORTFOLIO.'/portfolio-operations', $body);
        self::assertResponseStatusCodeSame(201, (string) $this->client->getResponse()->getContent());
    }

    /** @return array{value: string, assetCode: string} */
    private function eur(string $value): array
    {
        return ['value' => $value, 'assetCode' => 'EUR'];
    }

    /** @return list<array<string, mixed>> */
    private function activeOperations(string $accountId = self::PORTFOLIO): array
    {
        return $this->connection->fetchAllAssociative(
            "SELECT operation_type, trade_date::text AS trade_date, linked_transaction_id FROM portfolio_operations WHERE account_id = :account AND state = 'ACTIVE' ORDER BY trade_date, sequence",
            ['account' => $accountId],
        );
    }

    private function latestTotal(): ?string
    {
        $total = $this->connection->fetchOne(
            'SELECT total_value_value FROM portfolio_valuations WHERE account_id = :account AND superseded_at IS NULL AND NOT withdrawn ORDER BY valued_on DESC, recorded_at DESC LIMIT 1',
            ['account' => self::PORTFOLIO],
        );

        if (false === $total) {
            return null;
        }
        self::assertIsString($total);

        return self::trim($total);
    }

    private function cashBalance(): string
    {
        $this->client->request('GET', '/api/v1/accounts/'.self::PORTFOLIO.'/portfolio-cash?from=2026-01-01&to=2026-11-01', server: ['HTTP_ACCEPT' => 'application/json']);
        self::assertResponseIsSuccessful((string) $this->client->getResponse()->getContent());
        $cash = $this->decode();
        $balance = $cash['currentBalance'];
        self::assertIsArray($balance);

        return self::trim($this->string($balance['value']));
    }

    /** @return list<mixed> */
    private function cashWarnings(): array
    {
        $this->client->request('GET', '/api/v1/accounts/'.self::PORTFOLIO.'/portfolio-cash?from=2026-01-01&to=2026-11-01', server: ['HTTP_ACCEPT' => 'application/json']);
        $cash = $this->decode();
        $warnings = $cash['warnings'];
        self::assertIsArray($warnings);

        return array_values($warnings);
    }

    /** @param array<string, mixed> $transfer */
    private function legOn(array $transfer, string $accountId): string
    {
        foreach (['source', 'target'] as $side) {
            $leg = $transfer[$side];
            if (is_array($leg) && ($leg['accountId'] ?? null) === $accountId) {
                return $this->string($leg['id']);
            }
        }
        self::fail('The transfer has no leg on this account.');
    }

    /** Drops the stored trailing zeros: '1500.000000' and '1500' are the same figure. */
    private static function trim(string $value): string
    {
        return str_contains($value, '.') ? rtrim(rtrim($value, '0'), '.') : $value;
    }

    private function string(mixed $value): string
    {
        self::assertIsString($value);

        return $value;
    }

    /** @param array<string, mixed> $body */
    private function send(string $method, string $uri, array $body): void
    {
        $this->client->request($method, $uri, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], content: json_encode($body, JSON_THROW_ON_ERROR));
    }

    /** @return array<string, mixed> */
    private function decode(): array
    {
        $decoded = json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertIsArray($decoded);
        $typed = [];
        foreach ($decoded as $key => $item) {
            self::assertIsString($key);
            $typed[$key] = $item;
        }

        return $typed;
    }
}
