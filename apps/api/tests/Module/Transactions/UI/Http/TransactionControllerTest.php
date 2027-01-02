<?php

declare(strict_types=1);

namespace App\Tests\Module\Transactions\UI\Http;

use App\Module\Foundation\UI\Http\SignedCsrfToken;
use App\Module\Identity\Domain\PasswordHasher;
use App\Module\Transactions\UI\Http\TransactionHttpEnvelope;
use App\Tests\Support\ClosesPeriods;
use App\Tests\Support\WorkspaceFixture;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;
use Psr\Cache\CacheItemPoolInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class TransactionControllerTest extends WebTestCase
{
    use ClosesPeriods;

    private const string OWN_ACCOUNT = '00000000-0000-7000-8000-0000000000d1';
    private const string OTHER_ACCOUNT = '00000000-0000-7000-8000-0000000000d2';
    private const string OWN_EXPENSE = '00000000-0000-7000-8000-0000000000c1';
    private const string OWN_INCOME = '00000000-0000-7000-8000-0000000000c2';
    private const string OWN_PLAIN_EXPENSE = '00000000-0000-7000-8000-0000000000c4';
    private const string OWN_EXPENSE_WITH_DEFAULT_AXES = '00000000-0000-7000-8000-0000000000c5';
    private const string OWN_EXTRA_EXPENSE = '00000000-0000-7000-8000-0000000000c6';
    private const string OWN_USD_ACCOUNT = '00000000-0000-7000-8000-0000000000d3';
    private const string OTHER_CATEGORY = '00000000-0000-7000-8000-0000000000c3';
    private const string FOREIGN_TRANSACTION = '00000000-0000-7000-8000-0000000000f9';
    private const string UNKNOWN_TRANSACTION = '00000000-0000-7000-8000-0000000000f8';

    private KernelBrowser $client;
    private Connection $connection;
    private WorkspaceFixture $fixture;
    private bool $databaseReady = false;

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
        $this->databaseReady = true;
        $this->fixture->reset();
        $this->resetLoginThrottling();

        $hasher = self::getContainer()->get(PasswordHasher::class);
        self::assertInstanceOf(PasswordHasher::class, $hasher);
        $this->fixture->seed($hasher);
        $this->seedAccount(self::OWN_ACCOUNT, WorkspaceFixture::OWN_WORKSPACE, 'Compte courant');
        $this->seedAccount(self::OTHER_ACCOUNT, WorkspaceFixture::OTHER_WORKSPACE, 'Compte voisin');
        $this->seedCategory(self::OWN_EXPENSE, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Courses', 'basket', '#2E7D32');
        $this->seedCategory(self::OWN_INCOME, WorkspaceFixture::OWN_WORKSPACE, 'INCOME', 'Salaire');
        $this->seedCategory(self::OWN_PLAIN_EXPENSE, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Divers');
        $this->seedCategory(
            self::OWN_EXPENSE_WITH_DEFAULT_AXES, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Loyer',
            defaultAnalyticAxes: ['ESSENTIAL'],
        );
        $this->seedCategory(self::OWN_EXTRA_EXPENSE, WorkspaceFixture::OWN_WORKSPACE, 'EXPENSE', 'Extras');
        $this->seedCategory(self::OTHER_CATEGORY, WorkspaceFixture::OTHER_WORKSPACE, 'EXPENSE', 'Privé voisin');

        $this->client->request('GET', '/api/v1/session');
        $csrf = $this->client->getCookieJar()->get(SignedCsrfToken::COOKIE_NAME);
        self::assertNotNull($csrf);
        $this->client->setServerParameter('HTTP_X_CSRF_TOKEN', $csrf->getValue());
        $this->signIn();
    }

    protected function tearDown(): void
    {
        if ($this->databaseReady) {
            $this->fixture->reset();
        }
        parent::tearDown();
    }

    public function testTheOwnerCreatesReadsEditsVoidsAndDuplicatesAMovement(): void
    {
        $created = $this->createTransaction();
        self::assertSame([
            'id', 'accountId', 'amount', 'originalAmount', 'exchangeRate', 'nature', 'state', 'source',
            'sourceRef', 'bookedOn', 'valueOn', 'authorizedOn', 'rawLabel', 'userLabel', 'displayLabel', 'counterparty', 'note', 'paymentMethod',
            'mcc', 'maskedCard', 'bankReference', 'splits', 'version', 'createdAt', 'updatedAt', 'voidedAt',
            'transferId', 'refundOriginalId', 'refundOriginalLabel', 'refundedAmount', 'reviewReason',
            'reconciliationCandidateIds', 'reconciledIntoId', 'autoBook',
        ], array_keys($created));
        self::assertNull($created['transferId']);
        self::assertSame(['value' => '-42.90', 'assetCode' => 'EUR'], $created['amount']);
        self::assertNull($created['originalAmount']);
        self::assertSame('EXPENSE', $created['nature']);
        self::assertSame('BOOKED', $created['state']);
        self::assertSame('MANUAL', $created['source']);
        self::assertSame('CB CARREFOUR 1234', $created['rawLabel']);
        self::assertSame('Carrefour', $created['counterparty']);
        $splits = $created['splits'];
        self::assertIsList($splits);
        self::assertCount(1, $splits);
        self::assertIsArray($splits[0]);
        self::assertSame(self::OWN_EXPENSE, $splits[0]['categoryId']);
        self::assertSame('Courses', $splits[0]['categoryLabel']);
        // The split carries the display identity of its category so a transaction
        // row draws the same marker as the categories screen.
        self::assertSame('basket', $splits[0]['categoryIcon']);
        self::assertSame('#2E7D32', $splits[0]['categoryColor']);
        self::assertSame(['value' => '-42.90', 'assetCode' => 'EUR'], $splits[0]['amount']);
        self::assertSame(1, $created['version']);

        $id = self::stringValue($created, 'id');
        $this->client->request('GET', '/api/v1/transactions/'.$id);
        self::assertResponseIsSuccessful();
        self::assertSame($id, $this->decode()['id']);

        $this->requestUpdate($id, [
            ...$created,
            'rawLabel' => 'CARREFOUR MARKET',
            'counterparty' => 'Carrefour Market',
            'note' => 'Corrigé',
        ]);
        self::assertResponseIsSuccessful();
        $edited = $this->decode();
        self::assertSame('Carrefour Market', $edited['counterparty']);
        self::assertSame('Corrigé', $edited['note']);
        self::assertSame('CARREFOUR MARKET', $edited['rawLabel']);
        self::assertSame(self::OWN_ACCOUNT, $edited['accountId']);
        self::assertSame(2, $edited['version']);

        $this->requestVoid($id, 2);
        self::assertResponseIsSuccessful();
        $voided = $this->decode();
        self::assertSame('VOIDED', $voided['state']);
        self::assertNotNull($voided['voidedAt']);

        $this->client->request('GET', '/api/v1/transactions');
        self::assertSame([], $this->items());
        $this->client->request('GET', '/api/v1/transactions?includeVoided=true');
        self::assertSame([$id], array_column($this->items(), 'id'));

        $this->requestDuplicate($id);
        self::assertResponseStatusCodeSame(201);
        $duplicate = $this->decode();
        self::assertNotSame($id, $duplicate['id']);
        self::assertSame('BOOKED', $duplicate['state']);
        self::assertSame('MANUAL', $duplicate['source']);
        self::assertNull($duplicate['bankReference']);
        self::assertNull($duplicate['maskedCard']);
        self::assertSame((new \DateTimeImmutable('now', new \DateTimeZone('Europe/Paris')))->format('Y-m-d'), $duplicate['bookedOn']);
        self::assertSame(['value' => '-42.90', 'assetCode' => 'EUR'], $duplicate['amount']);
        self::assertSame('CARREFOUR MARKET', $duplicate['rawLabel']);
        self::assertSame(self::OWN_ACCOUNT, $duplicate['accountId']);
        self::assertSame('Carrefour Market', $duplicate['counterparty']);
        self::assertSame('Corrigé', $duplicate['note']);
        self::assertSame('CARD', $duplicate['paymentMethod']);
        $duplicateSplits = $duplicate['splits'] ?? null;
        self::assertIsList($duplicateSplits);
        self::assertIsArray($duplicateSplits[0] ?? null);
        self::assertSame('Courses', $duplicateSplits[0]['categoryLabel']);
    }

    public function testSubmittedScaleIsPreservedBesideTheNumericValue(): void
    {
        $created = $this->createTransaction(overrides: [
            'amount' => ['value' => '-1.50', 'assetCode' => 'EUR'],
        ]);
        $amount = $created['amount'];
        self::assertIsArray($amount);
        self::assertSame('-1.50', $amount['value']);
        $scale = $this->connection->fetchOne(
            'SELECT amount_scale FROM transaction_transactions WHERE workspace_id = ? AND id = ?',
            [WorkspaceFixture::OWN_WORKSPACE, $created['id']],
        );
        self::assertTrue(is_int($scale) || is_string($scale));
        self::assertSame(2, (int) $scale);
    }

    public function testThePersistenceRoundTripPreservesTwentyFourSubmittedDecimalsWithoutDatabaseRounding(): void
    {
        $asset = 'TST24';
        $account = '00000000-0000-7000-8000-0000000000d7';
        $literal = '-0.000000000000000000000001';
        try {
            $money = $this->createTransaction(overrides: [
                'amount' => ['value' => '-230.5688', 'assetCode' => 'EUR'],
            ]);
            $moneyId = self::stringValue($money, 'id');
            self::assertSame('-230.568800000000000000000000', $this->connection->fetchOne(
                'SELECT amount_value::text FROM transaction_transactions WHERE workspace_id = ? AND id = ?',
                [WorkspaceFixture::OWN_WORKSPACE, $moneyId],
            ));
            $moneyScale = $this->connection->fetchOne(
                'SELECT amount_scale FROM transaction_transactions WHERE workspace_id = ? AND id = ?',
                [WorkspaceFixture::OWN_WORKSPACE, $moneyId],
            );
            self::assertTrue(is_int($moneyScale) || is_string($moneyScale));
            self::assertSame(4, (int) $moneyScale);
            self::assertSame(['value' => '-230.5688', 'assetCode' => 'EUR'], $this->decodeFromRow($moneyId)['amount']);

            $this->requestCreate($this->payload([
                'amount' => ['value' => '-42.123456789', 'assetCode' => 'EUR'],
            ]));
            self::assertResponseStatusCodeSame(422);
            self::assertSame('/problems/amount.asset_precision_exceeded', $this->decode()['type']);

            $this->connection->insert('reference_assets', [
                'code' => $asset, 'kind' => 'CRYPTO', 'display_name' => 'Test precision asset',
                'storage_precision' => 24, 'display_precision' => 8, 'rounding_mode' => 'HALF_UP',
            ]);
            $this->seedAccount($account, WorkspaceFixture::OWN_WORKSPACE, 'Compte précision', $asset);
            $created = $this->createTransaction([
                'accountId' => $account,
                'amount' => ['value' => $literal, 'assetCode' => $asset],
                'categoryId' => null,
            ]);
            $id = self::stringValue($created, 'id');
            self::assertSame($literal, $this->connection->fetchOne(
                'SELECT amount_value::text FROM transaction_transactions WHERE workspace_id = ? AND id = ?',
                [WorkspaceFixture::OWN_WORKSPACE, $id],
            ));
            $scale = $this->connection->fetchOne(
                'SELECT amount_scale FROM transaction_transactions WHERE workspace_id = ? AND id = ?',
                [WorkspaceFixture::OWN_WORKSPACE, $id],
            );
            self::assertTrue(is_int($scale) || is_string($scale));
            self::assertSame(24, (int) $scale);
            self::assertSame(['value' => $literal, 'assetCode' => $asset], $this->decodeFromRow($id)['amount']);

            $this->requestCreate($this->payload([
                'accountId' => $account,
                'amount' => ['value' => '-0.0000000000000000000000001', 'assetCode' => $asset],
                'categoryId' => null,
            ]));
            self::assertResponseStatusCodeSame(422);
        } finally {
            $this->connection->delete('transaction_transactions', ['workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'account_id' => $account]);
            $this->connection->delete('account_financial_accounts', ['workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'id' => $account]);
            $this->connection->delete('reference_assets', ['code' => $asset]);
        }
    }

    public function testCreatingTheSameMovementWithTheSameIdempotencyKeyReplaysItsFirstResponse(): void
    {
        $body = $this->payload();
        $key = 'transaction-create-replay-0001';

        $this->requestCreate($body, $key);
        self::assertResponseStatusCodeSame(201);
        $first = $this->decode();

        $this->requestCreate($body, $key);
        self::assertResponseStatusCodeSame(201);
        self::assertSame('true', $this->client->getResponse()->headers->get('Idempotency-Replayed'));
        self::assertEquals($first, $this->decode());
        self::assertSame(1, $this->ownTransactionCount());
        self::assertSame($first['id'], $this->connection->fetchOne(
            'SELECT entity_id FROM transaction_idempotency_keys WHERE workspace_id = ? AND idempotency_key = ?',
            [WorkspaceFixture::OWN_WORKSPACE, $key],
        ));
    }

    public function testAnIdempotencyKeyCannotBeReusedForADifferentCreationAndIsRequiredForImportedSources(): void
    {
        $key = 'transaction-create-reused-0001';
        $this->requestCreate($this->payload(), $key);
        self::assertResponseStatusCodeSame(201);

        $this->requestCreate($this->payload(['rawLabel' => 'A different movement']), $key);
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/idempotency.key_reused', $this->decode()['type']);
        self::assertSame(1, $this->ownTransactionCount());

        $this->requestCreate($this->payload(['source' => 'IMPORT']));
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/idempotency.required', $this->decode()['type']);
        self::assertSame(1, $this->ownTransactionCount());
    }

    public function testAMalformedIdempotencyKeyIsRejectedBeforeTheWriteAtTheLengthBoundary(): void
    {
        $this->requestCreate($this->payload(), str_repeat('a', 15));
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/idempotency.invalid', $this->decode()['type']);
        self::assertSame(0, $this->ownTransactionCount());

        $this->requestCreate($this->payload(), str_repeat('a', 16));
        self::assertResponseStatusCodeSame(201);
        self::assertSame(1, $this->ownTransactionCount());
    }

    public function testIdempotencyCanonicalizesObjectKeysAndWhitespaceButPreservesValuesAndJsonShape(): void
    {
        $key = 'transaction-canonical-body-01';
        $body = $this->payload();
        $this->requestRawCreate(json_encode($body, JSON_THROW_ON_ERROR), $key);
        self::assertResponseStatusCodeSame(201);

        $this->requestRawCreate(" \n".json_encode(array_reverse($body, true), JSON_THROW_ON_ERROR)."\t", $key);
        self::assertResponseStatusCodeSame(201);
        self::assertSame('true', $this->client->getResponse()->headers->get('Idempotency-Replayed'));

        $differentScale = $body;
        $differentScale['amount'] = ['value' => '-42.9', 'assetCode' => 'EUR'];
        $this->requestRawCreate(json_encode($differentScale, JSON_THROW_ON_ERROR), $key);
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/idempotency.key_reused', $this->decode()['type']);

        $original = $this->createTransaction();
        $duplicateKey = 'duplicate-json-shape-key-01';
        $this->requestRawDuplicate(self::stringValue($original, 'id'), '{}', $duplicateKey);
        self::assertResponseStatusCodeSame(201);
        $this->requestRawDuplicate(self::stringValue($original, 'id'), '[]', $duplicateKey);
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/idempotency.key_reused', $this->decode()['type']);
    }

    public function testDuplicateAcceptsItsDocumentedBodylessRequest(): void
    {
        $original = $this->createTransaction();
        $this->requestRawDuplicate(self::stringValue($original, 'id'), '');

        self::assertResponseStatusCodeSame(201);
    }

    public function testIdempotencyKeysAreScopedToTheCreationUseCaseForDuplicatesAndRefunds(): void
    {
        $original = $this->createTransaction();
        $originalId = self::stringValue($original, 'id');
        $key = 'shared-key-across-use-cases-01';

        $this->requestDuplicate($originalId, $key);
        self::assertResponseStatusCodeSame(201);
        $duplicate = $this->decode();
        $this->requestDuplicate($originalId, $key);
        self::assertResponseStatusCodeSame(201);
        self::assertSame('true', $this->client->getResponse()->headers->get('Idempotency-Replayed'));
        self::assertEquals($duplicate, $this->decode());

        $refundBody = [
            'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '1.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Remboursement', 'counterparty' => null, 'note' => null,
        ];
        $this->requestRefund($originalId, $refundBody, $key);
        self::assertResponseStatusCodeSame(201);
        $refund = $this->decode();
        $this->requestRefund($originalId, $refundBody, $key);
        self::assertResponseStatusCodeSame(201);
        self::assertSame('true', $this->client->getResponse()->headers->get('Idempotency-Replayed'));
        self::assertEquals($refund, $this->decode());
        self::assertSame(3, $this->ownTransactionCount());
    }

    public function testAnIdempotencyKeyCannotBeUsedAcrossWorkspacesToPoisonAnotherOnesReplay(): void
    {
        $key = 'shared-key-across-workspaces-01';
        $this->requestCreate($this->payload(), $key);
        self::assertResponseStatusCodeSame(201);
        $own = $this->decode();

        $this->client->request('DELETE', '/api/v1/session');
        $this->resetLoginThrottling();
        $this->signIn(WorkspaceFixture::OTHER_OWNER_EMAIL);

        $this->requestCreate($this->payload(overrides: [
            'accountId' => self::OTHER_ACCOUNT,
            'categoryId' => self::OTHER_CATEGORY,
            'rawLabel' => 'Voisin distinct',
        ]), $key);

        self::assertResponseStatusCodeSame(201);
        self::assertFalse($this->client->getResponse()->headers->has('Idempotency-Replayed'));
        $stranger = $this->decode();
        self::assertNotSame($own['id'], $stranger['id']);
        self::assertSame('Voisin distinct', $stranger['rawLabel']);

        self::assertSame(1, $this->ownTransactionCount());
        $strangerCount = $this->connection->fetchOne(
            'SELECT count(*) FROM transaction_transactions WHERE workspace_id = ?',
            [WorkspaceFixture::OTHER_WORKSPACE],
        );
        self::assertTrue(is_int($strangerCount) || is_string($strangerCount));
        self::assertSame(1, (int) $strangerCount);
        $keyRows = $this->connection->fetchOne(
            'SELECT count(*) FROM transaction_idempotency_keys WHERE idempotency_key = ?',
            [$key],
        );
        self::assertTrue(is_int($keyRows) || is_string($keyRows));
        self::assertSame(2, (int) $keyRows);
    }

    public function testARefundReplayCommitsOneRefundAndOneAuditEvent(): void
    {
        $original = $this->createTransaction();
        $originalId = self::stringValue($original, 'id');
        $key = 'refund-replay-one-write-0001';
        $body = [
            'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '1.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Remboursement', 'counterparty' => null, 'note' => null,
        ];
        $before = $this->createdAuditEvents();

        $this->requestRefund($originalId, $body, $key);
        self::assertResponseStatusCodeSame(201);
        $first = $this->decode();
        $this->requestRefund($originalId, $body, $key);

        self::assertResponseStatusCodeSame(201);
        self::assertSame('true', $this->client->getResponse()->headers->get('Idempotency-Replayed'));
        self::assertEquals($first, $this->decode());
        self::assertSame(2, $this->ownTransactionCount());
        self::assertSame($before + 1, $this->createdAuditEvents());
    }

    public function testACreationKeyUsedInAnotherWorkspaceNeverLeaksItsResponseNorUnlocksAForeignReference(): void
    {
        $this->seedForeignTransaction();
        $key = 'key-used-in-another-workspace-01';
        $foreignAccount = '00000000-0000-7000-8000-0000000000d9';
        $refund = static fn (string $account): array => [
            'accountId' => $account, 'amount' => ['value' => '1.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Remboursement', 'counterparty' => null, 'note' => null,
        ];

        $this->client->request('DELETE', '/api/v1/session');
        $this->resetLoginThrottling();
        $this->signIn(WorkspaceFixture::OTHER_OWNER_EMAIL);
        $this->requestCreate($this->payload(overrides: ['accountId' => self::OTHER_ACCOUNT, 'categoryId' => self::OTHER_CATEGORY]), $key);
        self::assertResponseStatusCodeSame(201);
        $this->requestRefund(self::FOREIGN_TRANSACTION, $refund($foreignAccount), $key);
        self::assertResponseStatusCodeSame(201);

        $this->client->request('DELETE', '/api/v1/session');
        $this->resetLoginThrottling();
        $this->signIn();

        $this->requestCreate($this->payload(overrides: ['accountId' => self::OTHER_ACCOUNT]), $key);
        self::assertResponseStatusCodeSame(404);
        self::assertNull($this->client->getResponse()->headers->get('Idempotency-Replayed'));
        $this->requestRefund(self::FOREIGN_TRANSACTION, $refund(self::OWN_ACCOUNT), $key);
        self::assertResponseStatusCodeSame(404);
        self::assertNull($this->client->getResponse()->headers->get('Idempotency-Replayed'));
        self::assertSame(0, $this->ownTransactionCount());
    }

    private function createdAuditEvents(): int
    {
        $count = $this->connection->fetchOne("SELECT count(*) FROM audit_events WHERE event_type = 'transaction.created'");
        self::assertTrue(is_int($count) || is_string($count));

        return (int) $count;
    }

    public function testAnExpiredIdempotencyKeyIsTreatedAsANewCreation(): void
    {
        $key = 'transaction-create-expired-key01';
        $this->requestCreate($this->payload(), $key);
        self::assertResponseStatusCodeSame(201);
        $this->connection->executeStatement(
            'UPDATE transaction_idempotency_keys SET expires_at = :expires_at WHERE workspace_id = :workspace_id AND use_case = :use_case AND idempotency_key = :idempotency_key',
            [
                'expires_at' => '2000-01-01 00:00:00+00', 'workspace_id' => WorkspaceFixture::OWN_WORKSPACE,
                'use_case' => 'transaction.create', 'idempotency_key' => $key,
            ],
        );

        $this->requestCreate($this->payload(), $key);
        self::assertResponseStatusCodeSame(201);
        self::assertFalse($this->client->getResponse()->headers->has('Idempotency-Replayed'));
        self::assertSame(2, $this->ownTransactionCount());
    }

    public function testInvalidAmountsDatesAndCategoriesAreRejectedWithoutAWrite(): void
    {
        $this->requestCreate($this->payload(overrides: [
            'amount' => ['value' => '-42.90', 'assetCode' => 'USD'],
        ]));
        self::assertResponseStatusCodeSame(422);

        $this->requestCreate($this->payload(overrides: [
            'amount' => ['value' => '0.00', 'assetCode' => 'EUR'],
            'nature' => 'ADJUSTMENT',
        ]));
        self::assertResponseStatusCodeSame(422);

        $this->requestCreate($this->payload(overrides: [
            'amount' => ['value' => '42.90', 'assetCode' => 'EUR'],
        ]));
        self::assertResponseStatusCodeSame(422);

        $this->requestCreate($this->payload(overrides: ['bookedOn' => '2025-12-31']));
        self::assertResponseStatusCodeSame(422);

        $this->requestCreate($this->payload(overrides: ['bookedOn' => '2099-01-01']));
        self::assertResponseStatusCodeSame(422);

        $this->requestCreate($this->payload(overrides: ['categoryId' => self::OTHER_CATEGORY]));
        self::assertResponseStatusCodeSame(404);

        $this->requestCreate($this->payload(overrides: ['categoryId' => self::OWN_INCOME]));
        self::assertResponseStatusCodeSame(422);

        $this->requestCreate($this->payload(overrides: ['accountId' => self::OTHER_ACCOUNT]));
        self::assertResponseStatusCodeSame(404);

        self::assertSame(0, $this->ownTransactionCount());
    }

    public function testASplitExposesNoDisplayMetadataWhenItsCategoryHasNone(): void
    {
        $created = $this->createTransaction(overrides: ['categoryId' => self::OWN_PLAIN_EXPENSE]);

        $splits = $created['splits'];
        self::assertIsList($splits);
        self::assertIsArray($splits[0]);
        self::assertSame('Divers', $splits[0]['categoryLabel']);
        self::assertNull($splits[0]['categoryIcon']);
        self::assertNull($splits[0]['categoryColor']);
    }

    public function testZeroAmountWithAnIncomeCategoryIsRejectedForCreationAndEdition(): void
    {
        $this->requestCreate($this->payload(overrides: [
            'amount' => ['value' => '0.00', 'assetCode' => 'EUR'],
            'nature' => 'ADJUSTMENT',
            'categoryId' => self::OWN_INCOME,
        ]));
        self::assertResponseStatusCodeSame(422);

        $created = $this->createTransaction();
        $this->requestUpdate(self::stringValue($created, 'id'), [
            ...$created,
            'amount' => ['value' => '0.00', 'assetCode' => 'EUR'],
            'nature' => 'ADJUSTMENT',
            'categoryId' => self::OWN_INCOME,
        ]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(1, $this->decodeFromRow(self::stringValue($created, 'id'))['version']);
    }

    public function testEditingKeepsAnExistingArchivedCategoryAssignment(): void
    {
        $created = $this->createTransaction();
        $splits = $created['splits'] ?? null;
        self::assertIsList($splits);
        $split = $splits[0] ?? null;
        self::assertIsArray($split);
        $splitId = $split['id'] ?? null;
        self::assertIsString($splitId);
        $createdAt = $this->connection->fetchOne(
            'SELECT created_at FROM transaction_splits WHERE workspace_id = ? AND id = ?',
            [WorkspaceFixture::OWN_WORKSPACE, $splitId],
        );
        self::assertIsString($createdAt);
        $this->connection->update('category_categories', [
            'archived_at' => '2026-03-15 09:00:00+00',
            'version' => 2,
        ], [
            'workspace_id' => WorkspaceFixture::OWN_WORKSPACE,
            'id' => self::OWN_EXPENSE,
        ]);

        $this->requestUpdate(self::stringValue($created, 'id'), [...$created, 'note' => 'Corrigé']);
        self::assertResponseIsSuccessful();
        $edited = $this->decode();
        self::assertSame('Corrigé', $edited['note']);
        $editedSplits = $edited['splits'] ?? null;
        self::assertIsList($editedSplits);
        self::assertIsArray($editedSplits[0] ?? null);
        self::assertSame($splitId, $editedSplits[0]['id']);
        self::assertSame($createdAt, $this->connection->fetchOne(
            'SELECT created_at FROM transaction_splits WHERE workspace_id = ? AND id = ?',
            [WorkspaceFixture::OWN_WORKSPACE, $splitId],
        ));

        $this->requestCreate($this->payload(overrides: ['rawLabel' => 'Nouvelle affectation']));
        self::assertResponseStatusCodeSame(422);
    }

    public function testStandaloneCreationRejectsTransferAndRefundNatures(): void
    {
        foreach (['TRANSFER', 'REFUND'] as $nature) {
            $this->requestCreate($this->payload(overrides: ['nature' => $nature, 'categoryId' => null]));
            self::assertResponseStatusCodeSame(422);
        }

        self::assertSame(0, $this->ownTransactionCount());
    }

    public function testStandaloneUpdateRejectsTransferAndRefundNatures(): void
    {
        $created = $this->createTransaction();

        foreach (['TRANSFER', 'REFUND'] as $nature) {
            $this->requestUpdate(self::stringValue($created, 'id'), [
                ...$created,
                'nature' => $nature,
                'categoryId' => null,
            ]);
            self::assertResponseStatusCodeSame(422);
        }

        $stored = $this->decodeFromRow(self::stringValue($created, 'id'));
        self::assertSame('EXPENSE', $stored['nature']);
        self::assertSame(1, $stored['version']);
    }

    public function testMalformedReferenceIdentifiersAreValidationErrors(): void
    {
        $this->requestCreate($this->payload(overrides: ['accountId' => 'not-a-uuid']));
        self::assertResponseStatusCodeSame(422);

        $this->requestCreate($this->payload(overrides: ['categoryId' => 'not-a-uuid']));
        self::assertResponseStatusCodeSame(422);

        self::assertSame(0, $this->ownTransactionCount());
    }

    public function testACoercedFlagIsRefused(): void
    {
        $this->requestCreate($this->payload(overrides: ['reconcile' => 'true']));
        self::assertResponseStatusCodeSame(422);
        self::assertSame(0, $this->ownTransactionCount());
    }

    public function testAMovementOfAClosedAccountStaysEditableButCannotMovePastItsClosingDate(): void
    {
        $created = $this->createTransaction();
        $id = self::stringValue($created, 'id');
        $this->connection->update(
            'account_financial_accounts',
            ['closed_on' => '2026-03-14', 'updated_at' => '2026-03-20 00:00:00+00'],
            ['workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'id' => self::OWN_ACCOUNT],
        );

        $this->requestUpdate($id, [...$created, 'note' => 'Corrigé après la clôture']);
        self::assertResponseIsSuccessful();
        $edited = $this->decode();

        $this->requestUpdate($id, [...$edited, 'bookedOn' => '2026-03-15']);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('2026-03-14', $this->decodeFromRow($id)['bookedOn']);
    }

    public function testAnUpdateUsesOptimisticVersioningAndKeepsTheAccountImmutable(): void
    {
        $created = $this->createTransaction();
        $id = self::stringValue($created, 'id');
        $this->requestUpdate($id, [...$created, 'note' => 'Premier onglet']);
        self::assertResponseIsSuccessful();
        self::assertSame(2, $this->decode()['version']);

        $this->requestUpdate($id, [...$created, 'note' => 'Ancien onglet']);
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/stale-version', $this->decode()['type']);

        $this->requestUpdate($id, [...$this->decodeFromRow($id), 'accountId' => self::OTHER_ACCOUNT]);
        self::assertResponseStatusCodeSame(422);
    }

    public function testAnUpdateKeepsAnImportedRawLabelImmutable(): void
    {
        $created = $this->createTransaction();
        $id = self::stringValue($created, 'id');
        $this->connection->update('transaction_transactions', ['source' => 'IMPORT'], ['id' => $id]);

        $this->requestUpdate($id, [...$this->decodeFromRow($id), 'rawLabel' => 'Autre libellé']);

        self::assertResponseStatusCodeSame(422);
        self::assertSame('CB CARREFOUR 1234', $this->decodeFromRow($id)['rawLabel']);
    }

    public function testAnExternalMovementTakesAUserLabelWhileKeepingItsSourceLabelAndFindableByBoth(): void
    {
        $created = $this->createTransaction();
        $id = self::stringValue($created, 'id');
        $this->connection->update('transaction_transactions', ['source' => 'IMPORT'], ['id' => $id]);

        $this->requestUpdate($id, [...$this->decodeFromRow($id), 'userLabel' => 'Courses du samedi']);

        self::assertResponseIsSuccessful();
        $updated = $this->decode();
        self::assertSame('CB CARREFOUR 1234', $updated['rawLabel']);
        self::assertSame('Courses du samedi', $updated['userLabel']);
        self::assertSame('Courses du samedi', $updated['displayLabel']);
        self::assertSame(2, $updated['version']);
        self::assertSame('Courses du samedi', $this->decodeFromRow($id)['displayLabel']);

        foreach (['courses du samedi', 'carrefour 1234'] as $query) {
            $this->client->request('GET', '/api/v1/transactions?q='.rawurlencode($query));
            self::assertSame([$id], array_column($this->items(), 'id'), $query);
        }
        $this->client->request('GET', '/api/v1/transactions');
        self::assertSame('Courses du samedi', $this->items()[0]['displayLabel']);
    }

    public function testClearingTheUserLabelFallsBackToTheSourceLabel(): void
    {
        $created = $this->createTransaction();
        $id = self::stringValue($created, 'id');
        $this->connection->update('transaction_transactions', ['source' => 'PROVIDER'], ['id' => $id]);
        $this->requestUpdate($id, [...$this->decodeFromRow($id), 'userLabel' => 'Courses']);
        self::assertResponseIsSuccessful();

        foreach ([null, '   '] as $cleared) {
            $this->requestUpdate($id, [...$this->decodeFromRow($id), 'userLabel' => 'Courses']);
            $this->requestUpdate($id, [...$this->decodeFromRow($id), 'userLabel' => $cleared]);

            self::assertResponseIsSuccessful();
            self::assertNull($this->decode()['userLabel']);
            self::assertSame('CB CARREFOUR 1234', $this->decode()['displayLabel']);
        }
    }

    public function testAUserLabelBeyondTheMaximumLengthIsRefusedAndTheMaximumIsAccepted(): void
    {
        $id = self::stringValue($this->createTransaction(), 'id');

        $this->requestUpdate($id, [...$this->decodeFromRow($id), 'userLabel' => str_repeat('é', 141)]);
        self::assertResponseStatusCodeSame(422);
        self::assertNull($this->decodeFromRow($id)['userLabel']);

        $this->requestUpdate($id, [...$this->decodeFromRow($id), 'userLabel' => str_repeat('é', 140)]);
        self::assertResponseIsSuccessful();
    }

    public function testAStaleVersionNeverOverwritesAConcurrentlyChosenUserLabel(): void
    {
        $created = $this->createTransaction();
        $id = self::stringValue($created, 'id');
        $this->requestUpdate($id, [...$created, 'userLabel' => 'Premier onglet']);
        self::assertResponseIsSuccessful();

        $this->requestUpdate($id, [...$created, 'userLabel' => 'Ancien onglet']);

        self::assertResponseStatusCodeSame(409);
        self::assertSame('Premier onglet', $this->decodeFromRow($id)['userLabel']);
    }

    public function testAForeignWorkspaceCannotRelabelOrSearchByAUserLabel(): void
    {
        $this->seedForeignTransaction();
        $this->connection->update('transaction_transactions', ['user_label' => 'Surnom voisin'], ['id' => self::FOREIGN_TRANSACTION]);

        $this->requestUpdate(self::FOREIGN_TRANSACTION, [...$this->createTransaction(), 'userLabel' => 'Pirate']);
        self::assertResponseStatusCodeSame(404);
        self::assertSame('Surnom voisin', $this->connection->fetchOne(
            'SELECT user_label FROM transaction_transactions WHERE id = ?',
            [self::FOREIGN_TRANSACTION],
        ));

        $this->client->request('GET', '/api/v1/transactions?q='.rawurlencode('surnom voisin'));
        self::assertSame([], $this->items());
    }

    public function testAUserLabelNeverReachesTheAuditTrail(): void
    {
        $id = self::stringValue($this->createTransaction(), 'id');
        $this->requestUpdate($id, [...$this->decodeFromRow($id), 'userLabel' => 'Libelle tres personnel']);
        self::assertResponseIsSuccessful();

        $events = $this->connection->fetchAllAssociative('SELECT * FROM audit_events');
        self::assertStringNotContainsString('Libelle tres personnel', json_encode($events, JSON_THROW_ON_ERROR));
    }

    public function testVoidingATerminalTransactionConflictsAndLeavesTheRow(): void
    {
        $created = $this->createTransaction();
        $id = self::stringValue($created, 'id');
        $this->requestVoid($id, 1);
        self::assertResponseIsSuccessful();

        $this->requestVoid($id, 2);
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/transaction-conflict', $this->decode()['type']);

        $this->requestUpdate($id, [...$this->decodeFromRow($id), 'note' => 'Après annulation']);
        self::assertResponseStatusCodeSame(409);

        self::assertSame(1, $this->ownTransactionCount());
    }

    public function testAForeignTransactionAnswersExactlyLikeAnUnknownOne(): void
    {
        $this->seedForeignTransaction();

        $this->client->request('GET', '/api/v1/transactions/'.self::FOREIGN_TRANSACTION);
        self::assertResponseStatusCodeSame(404);
        $foreign = (string) $this->client->getResponse()->getContent();
        self::assertStringNotContainsString('Secret neighbour label', $foreign);

        $this->client->request('GET', '/api/v1/transactions/'.self::FOREIGN_TRANSACTION.'/refundable');
        self::assertResponseStatusCodeSame(404);
        $foreignRefundable = (string) $this->client->getResponse()->getContent();
        $this->client->request('GET', '/api/v1/transactions/'.self::UNKNOWN_TRANSACTION.'/refundable');
        self::assertResponseStatusCodeSame(404);
        self::assertSame($foreignRefundable, (string) $this->client->getResponse()->getContent());

        $this->client->request('GET', '/api/v1/transactions/'.self::UNKNOWN_TRANSACTION);
        self::assertResponseStatusCodeSame(404);
        self::assertSame($foreign, (string) $this->client->getResponse()->getContent());
    }

    public function testForeignMutationsAnswerExactlyLikeUnknownTransactions(): void
    {
        $this->seedForeignTransaction();

        foreach (['update', 'void', 'duplicate', 'replaceSplits', 'refund'] as $operation) {
            $this->requestMutation($operation, self::FOREIGN_TRANSACTION);
            self::assertResponseStatusCodeSame(404);
            $foreign = (string) $this->client->getResponse()->getContent();

            $this->requestMutation($operation, self::UNKNOWN_TRANSACTION);
            self::assertResponseStatusCodeSame(404);
            self::assertSame($foreign, (string) $this->client->getResponse()->getContent());
        }

        self::assertSame(0, $this->ownTransactionCount());
        $otherCount = $this->connection->fetchOne(
            'SELECT count(*) FROM transaction_transactions WHERE workspace_id = ?',
            [WorkspaceFixture::OTHER_WORKSPACE],
        );
        self::assertTrue(is_int($otherCount) || is_string($otherCount));
        self::assertSame(1, (int) $otherCount);
    }

    public function testListingPagesNewestFirstAndRejectsAnUndecodableCursor(): void
    {
        $first = $this->createTransaction(overrides: ['bookedOn' => '2026-03-10', 'rawLabel' => 'Ancien']);
        $second = $this->createTransaction(overrides: ['bookedOn' => '2026-03-14', 'rawLabel' => 'Récent']);

        $this->client->request('GET', '/api/v1/transactions?pageSize=1');
        self::assertResponseIsSuccessful();
        $page = $this->decode();
        self::assertSame([$second['id']], array_column($this->items(), 'id'));
        self::assertIsString($page['nextCursor']);

        $this->client->request('GET', '/api/v1/transactions?pageSize=1&cursor='.rawurlencode((string) $page['nextCursor']));
        self::assertSame([$first['id']], array_column($this->items(), 'id'));
        self::assertNull($this->decode()['nextCursor']);

        $this->client->request('GET', '/api/v1/transactions?cursor=%%%');
        self::assertResponseStatusCodeSame(400);
    }

    public function testResponseEnvelopeExposesHasMoreAndPageSizeAlongsideItemsAndCursor(): void
    {
        $this->createTransaction(overrides: ['bookedOn' => '2026-03-10']);
        $this->createTransaction(overrides: ['bookedOn' => '2026-03-14']);

        $this->client->request('GET', '/api/v1/transactions?pageSize=1');
        self::assertResponseIsSuccessful();
        $page = $this->decode();
        self::assertTrue($page['hasMore']);
        self::assertSame(1, $page['pageSize']);
        self::assertIsString($page['nextCursor']);

        $this->client->request('GET', '/api/v1/transactions?pageSize=50');
        $lastPage = $this->decode();
        self::assertFalse($lastPage['hasMore']);
        self::assertNull($lastPage['nextCursor']);
    }

    public function testRepeatedStatesCombineAsADisjunctionWhileDistinctFiltersCombineAsAConjunction(): void
    {
        $booked = $this->createTransaction(overrides: ['state' => 'BOOKED', 'nature' => 'EXPENSE']);
        $pending = $this->createTransaction(overrides: ['state' => 'PENDING', 'nature' => 'EXPENSE']);

        $this->client->request('GET', '/api/v1/transactions?state[]=BOOKED&state[]=PENDING');
        self::assertEqualsCanonicalizing(
            [$booked['id'], $pending['id']],
            array_column($this->items(), 'id'),
        );

        $this->client->request('GET', '/api/v1/transactions?state[]=BOOKED&nature[]=INCOME');
        self::assertSame([], $this->items());
    }

    public function testTheDefaultStateScopeExcludesRejectedAndIncludeVoidedAddsOnlyVoided(): void
    {
        $pending = $this->createTransaction(overrides: ['state' => 'PENDING']);
        $rejected = $this->createTransaction();
        $this->connection->update(
            'transaction_transactions',
            ['state' => 'REJECTED'],
            ['workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'id' => $rejected['id']],
        );
        $this->requestVoid(self::stringValue($pending, 'id'), 1);
        self::assertResponseIsSuccessful();

        $this->client->request('GET', '/api/v1/transactions');
        self::assertSame([], $this->items());

        $this->client->request('GET', '/api/v1/transactions?includeVoided=true');
        self::assertSame([self::stringValue($pending, 'id')], array_column($this->items(), 'id'));

        $this->client->request('GET', '/api/v1/transactions?state[]=REJECTED');
        self::assertSame([$rejected['id']], array_column($this->items(), 'id'));
    }

    public function testCategoryAndAxisFiltersMatchThroughTheTransactionSplits(): void
    {
        $withAxis = $this->createTransaction(overrides: ['categoryId' => self::OWN_EXPENSE_WITH_DEFAULT_AXES]);
        $this->createTransaction(overrides: ['categoryId' => self::OWN_PLAIN_EXPENSE]);

        $this->client->request('GET', '/api/v1/transactions?categoryId[]='.self::OWN_EXPENSE_WITH_DEFAULT_AXES);
        self::assertSame([$withAxis['id']], array_column($this->items(), 'id'));

        $this->client->request('GET', '/api/v1/transactions?axis[]=ESSENTIAL');
        self::assertSame([$withAxis['id']], array_column($this->items(), 'id'));
    }

    public function testRepeatedAccountIdFilterWithoutBracketsIsHonouredAsADisjunction(): void
    {
        $this->seedAccount(self::OWN_USD_ACCOUNT, WorkspaceFixture::OWN_WORKSPACE, 'Compte USD', 'USD');
        $first = $this->createTransaction(overrides: ['accountId' => self::OWN_ACCOUNT]);
        $second = $this->createTransaction(overrides: ['accountId' => self::OWN_USD_ACCOUNT, 'amount' => ['value' => '-10.00', 'assetCode' => 'USD']]);

        $this->client->request(
            'GET',
            '/api/v1/transactions?accountId='.self::OWN_ACCOUNT.'&accountId='.self::OWN_USD_ACCOUNT,
        );
        self::assertResponseIsSuccessful();
        self::assertEqualsCanonicalizing(
            [$first['id'], $second['id']],
            array_column($this->items(), 'id'),
        );
    }

    public function testAmountRangeFilterIgnoresTheSignAndIsScopedToItsAssetCode(): void
    {
        $expense = $this->createTransaction(overrides: ['amount' => ['value' => '-42.10', 'assetCode' => 'EUR']]);
        $refund = $this->createTransaction(overrides: ['nature' => 'INCOME', 'categoryId' => null, 'amount' => ['value' => '18.40', 'assetCode' => 'EUR']]);
        $this->createTransaction(overrides: ['amount' => ['value' => '-60.00', 'assetCode' => 'EUR']]);

        $this->client->request('GET', '/api/v1/transactions?minAmount=10&maxAmount=50&assetCode=EUR');
        self::assertEqualsCanonicalizing([$expense['id'], $refund['id']], array_column($this->items(), 'id'));

        $this->client->request('GET', '/api/v1/transactions?minAmount=10&maxAmount=50&assetCode=EUR&direction=OUTFLOW');
        self::assertSame([$expense['id']], array_column($this->items(), 'id'));

        $this->client->request('GET', '/api/v1/transactions?minAmount=10&maxAmount=50&assetCode=EUR&direction=INFLOW');
        self::assertSame([$refund['id']], array_column($this->items(), 'id'));

        $this->client->request('GET', '/api/v1/transactions?minAmount=10&assetCode=USD');
        self::assertSame([], $this->items());
    }

    public function testFreeTextSearchAlsoMatchesTheAbsoluteAmount(): void
    {
        $expense = $this->createTransaction(overrides: ['amount' => ['value' => '-10.00', 'assetCode' => 'EUR']]);
        $refund = $this->createTransaction(overrides: ['nature' => 'INCOME', 'categoryId' => null, 'amount' => ['value' => '10.00', 'assetCode' => 'EUR']]);
        $labelled = $this->createTransaction(overrides: ['rawLabel' => 'CB PARIS 10', 'amount' => ['value' => '-3.00', 'assetCode' => 'EUR']]);
        $decimal = $this->createTransaction(overrides: ['amount' => ['value' => '-10.50', 'assetCode' => 'EUR']]);
        $this->createTransaction(overrides: ['amount' => ['value' => '-11.00', 'assetCode' => 'EUR']]);

        $this->client->request('GET', '/api/v1/transactions?q=10');
        self::assertEqualsCanonicalizing([$expense['id'], $refund['id'], $labelled['id']], array_column($this->items(), 'id'));

        $this->client->request('GET', '/api/v1/transactions?q='.rawurlencode('10,50 €'));
        self::assertSame([$decimal['id']], array_column($this->items(), 'id'));

        $this->client->request('GET', '/api/v1/transactions?q='.rawurlencode('10 EUR'));
        self::assertResponseIsSuccessful();
        self::assertSame([], $this->items());
    }

    public function testMalformedOrOutOfBoundQueryShapesAreRejectedWithoutRunningAQuery(): void
    {
        $cases = [
            '?pageSize=0',
            '?pageSize=101',
            '?state[]=UNKNOWN',
            '?nature[]=UNKNOWN',
            '?axis[]=UNKNOWN',
            '?source[]=UNKNOWN',
            '?from=2026-13-40',
            '?from=2026-03-20&to=2026-03-01',
            '?minAmount=200.00',
            '?minAmount=-10&assetCode=EUR',
            '?maxAmount=-0.01&assetCode=EUR',
            '?minAmount=50&maxAmount=10&assetCode=EUR',
            '?direction=SIDEWAYS',
            '?direction=',
            '?categoryType=SAVINGS',
            '?categoryType=',
            '?categoryType=income',
            '?minAmount=1e3&assetCode=EUR',
            '?q='.str_repeat('a', 81),
            '?accountId[]='.implode('&accountId[]=', array_fill(0, 21, self::OWN_ACCOUNT)),
            '?state[]='.implode('&state[]=', array_fill(0, 21, 'BOOKED')),
            '?nature[]='.implode('&nature[]=', array_fill(0, 21, 'EXPENSE')),
            '?axis[]='.implode('&axis[]=', array_fill(0, 21, 'ESSENTIAL')),
            '?source[]='.implode('&source[]=', array_fill(0, 21, 'MANUAL')),
            '?categorization=OTHER',
            '?unknownFilter=1',
        ];
        foreach ($cases as $query) {
            $this->client->request('GET', '/api/v1/transactions'.$query);
            self::assertResponseStatusCodeSame(400, 'Query '.$query.' should be refused.');
        }
    }

    public function testACategoryTypeKeepsOnlyTransactionsSplitOnACategoryOfThatType(): void
    {
        $expense = $this->createTransaction(overrides: ['amount' => ['value' => '-42.10', 'assetCode' => 'EUR']]);
        $income = $this->createTransaction(overrides: ['nature' => 'INCOME', 'categoryId' => self::OWN_INCOME, 'amount' => ['value' => '1800.00', 'assetCode' => 'EUR']]);
        $uncategorized = $this->createTransaction(overrides: ['nature' => 'INCOME', 'categoryId' => null, 'amount' => ['value' => '5.00', 'assetCode' => 'EUR']]);

        $this->client->request('GET', '/api/v1/transactions?categoryType=INCOME');
        self::assertSame([$income['id']], array_column($this->items(), 'id'));

        $this->client->request('GET', '/api/v1/transactions?categoryType=EXPENSE');
        self::assertSame([$expense['id']], array_column($this->items(), 'id'));

        $this->client->request('GET', '/api/v1/transactions/count?categoryType=INCOME');
        self::assertSame(['count' => 1], $this->decode());
        self::assertNotNull($uncategorized['id']);
    }

    public function testACategoryTypeIsIntersectedWithAnExplicitCategoryAndNeverReachesAnotherWorkspace(): void
    {
        $expense = $this->createTransaction(overrides: ['amount' => ['value' => '-42.10', 'assetCode' => 'EUR']]);
        $this->createTransaction(overrides: ['nature' => 'INCOME', 'categoryId' => self::OWN_INCOME, 'amount' => ['value' => '1800.00', 'assetCode' => 'EUR']]);

        $this->client->request('GET', '/api/v1/transactions?categoryType=EXPENSE&categoryId='.self::OWN_EXPENSE);
        self::assertSame([$expense['id']], array_column($this->items(), 'id'));

        $this->client->request('GET', '/api/v1/transactions?categoryType=EXPENSE&categoryId='.self::OWN_INCOME);
        self::assertResponseIsSuccessful();
        self::assertSame([], $this->items());

        $this->client->request('GET', '/api/v1/transactions?categoryType=EXPENSE&categoryId='.self::OTHER_CATEGORY);
        self::assertResponseIsSuccessful();
        self::assertSame([], $this->items());
    }

    public function testNoFilterValueOfAnotherWorkspaceCanSurfaceARowOrLeakItsExistence(): void
    {
        $this->createTransaction();

        $this->client->request('GET', '/api/v1/transactions?accountId[]='.self::OTHER_ACCOUNT);
        self::assertResponseIsSuccessful();
        self::assertSame([], $this->items());

        $this->client->request('GET', '/api/v1/transactions?categoryId[]='.self::OTHER_CATEGORY);
        self::assertResponseIsSuccessful();
        self::assertSame([], $this->items());
    }

    public function testAConcurrentChangeStalesAnOutstandingCursorInsteadOfServingAnInconsistentPage(): void
    {
        $first = $this->createTransaction(overrides: ['bookedOn' => '2026-03-10']);
        $this->createTransaction(overrides: ['bookedOn' => '2026-03-14']);

        $this->client->request('GET', '/api/v1/transactions?pageSize=1');
        $cursor = $this->decode()['nextCursor'];
        self::assertIsString($cursor);

        $this->requestVoid(self::stringValue($first, 'id'), 1);
        self::assertResponseIsSuccessful();

        $this->client->request('GET', '/api/v1/transactions?pageSize=1&cursor='.rawurlencode($cursor));
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/transactions.cursor_stale', $this->decode()['type']);
    }

    /**
     * A cursor is plain, unsigned, workspace-agnostic data: its watermark
     * proves only that the caller's own workspace has not changed, and its
     * position is just a (booked_on, id) pair with no workspace of its own.
     * A caller who combines their own genuine, fresh watermark with a
     * position copied from another workspace's row must still never see a
     * foreign row: workspace isolation comes from the query's own
     * workspace_id predicate, never from anything the cursor carries.
     */
    public function testAForgedCursorCombiningAnotherWorkspacesPositionWithOwnWatermarkNeverSurfacesAForeignRow(): void
    {
        $foreign = $this->createTransaction(overrides: ['bookedOn' => '2026-01-01']);

        $this->client->request('DELETE', '/api/v1/session');
        $this->resetLoginThrottling();
        $this->signIn(WorkspaceFixture::OTHER_OWNER_EMAIL);

        $this->requestCreate($this->payload(overrides: [
            'accountId' => self::OTHER_ACCOUNT, 'categoryId' => self::OTHER_CATEGORY, 'bookedOn' => '2026-06-01',
        ]));
        self::assertResponseStatusCodeSame(201);
        $this->requestCreate($this->payload(overrides: [
            'accountId' => self::OTHER_ACCOUNT, 'categoryId' => self::OTHER_CATEGORY, 'bookedOn' => '2026-07-01',
        ]));
        self::assertResponseStatusCodeSame(201);

        $this->client->request('GET', '/api/v1/transactions?pageSize=1');
        $nextCursor = $this->decode()['nextCursor'];
        self::assertIsString($nextCursor);
        $genuineCursor = \App\Module\Transactions\Application\TransactionCursor::decode($nextCursor);

        $forged = new \App\Module\Transactions\Application\TransactionCursor(
            new \DateTimeImmutable(self::stringValue($foreign, 'bookedOn')),
            self::stringValue($foreign, 'id'),
            $genuineCursor->watermark,
        );

        $this->client->request('GET', '/api/v1/transactions?pageSize=1&cursor='.rawurlencode($forged->encode()));
        self::assertResponseIsSuccessful();
        self::assertSame([], $this->items());
    }

    public function testFreeTextSearchIsCaseInsensitiveAndTreatsWildcardCharactersAsLiteral(): void
    {
        $literal = $this->createTransaction(overrides: ['rawLabel' => 'CB 50% CARREFOUR_PARIS']);
        $this->createTransaction(overrides: ['rawLabel' => 'CB AUCHAN PARIS']);

        $this->client->request('GET', '/api/v1/transactions?q='.rawurlencode('50% carrefour_'));
        self::assertSame([$literal['id']], array_column($this->items(), 'id'));
    }

    public function testMutationsRequireCsrfAndWriteARedactedAuditEvent(): void
    {
        $this->client->setServerParameter('HTTP_X_CSRF_TOKEN', '');
        $this->requestCreate($this->payload());
        self::assertResponseStatusCodeSame(403);

        $csrf = $this->client->getCookieJar()->get(SignedCsrfToken::COOKIE_NAME);
        self::assertNotNull($csrf);
        $this->client->setServerParameter('HTTP_X_CSRF_TOKEN', $csrf->getValue());
        $created = $this->createTransaction();

        $event = $this->connection->fetchAssociative(
            "SELECT actor_id, event_type, entity_id, after_json FROM audit_events WHERE workspace_id = ? AND event_type = 'transaction.created'",
            [WorkspaceFixture::OWN_WORKSPACE],
        );
        self::assertIsArray($event);
        self::assertSame(WorkspaceFixture::OWNER_ID, $event['actor_id']);
        self::assertSame($created['id'], $event['entity_id']);
        self::assertIsString($event['after_json']);
        self::assertStringNotContainsString('CB CARREFOUR 1234', $event['after_json']);
        self::assertStringNotContainsString('Carrefour', $event['after_json']);
        self::assertStringNotContainsString('-42.90', $event['after_json']);
        self::assertStringNotContainsString('42.90', $event['after_json']);

        $this->requestUpdate(self::stringValue($created, 'id'), [...$created, 'note' => 'Sensitive update']);
        self::assertResponseIsSuccessful();
        $updated = $this->decode();
        $updatedVersion = $updated['version'] ?? null;
        self::assertIsInt($updatedVersion);
        $this->requestVoid(self::stringValue($updated, 'id'), $updatedVersion);
        self::assertResponseIsSuccessful();
        $this->requestDuplicate(self::stringValue($updated, 'id'));
        self::assertResponseStatusCodeSame(201);

        $events = $this->connection->fetchAllAssociative(
            "SELECT event_type, before_json, after_json FROM audit_events WHERE workspace_id = ? AND event_type LIKE 'transaction.%' ORDER BY occurred_at, id",
            [WorkspaceFixture::OWN_WORKSPACE],
        );
        self::assertSame(
            ['transaction.created', 'transaction.updated', 'transaction.voided', 'transaction.duplicated'],
            array_column($events, 'event_type'),
        );
        $encodedEvents = json_encode($events, JSON_THROW_ON_ERROR);
        foreach (['CB CARREFOUR 1234', 'Carrefour', 'Sensitive update', '-42.90', '42.90'] as $sensitive) {
            self::assertStringNotContainsString($sensitive, $encodedEvents);
        }
    }

    public function testMassAssignmentAndOversizedBodiesAreRejected(): void
    {
        $body = $this->payload();
        $body['workspaceId'] = WorkspaceFixture::OTHER_WORKSPACE;
        $this->client->request('POST', '/api/v1/transactions', server: self::jsonHeaders(), content: json_encode($body, JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame(422);

        $oversized = $this->payload(overrides: ['note' => str_repeat('x', 33_000)]);
        $this->client->request('POST', '/api/v1/transactions', server: self::jsonHeaders(), content: json_encode($oversized, JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame(413);

        $this->client->request('POST', '/api/v1/transactions', server: ['CONTENT_TYPE' => 'text/plain'], content: '{}');
        self::assertResponseStatusCodeSame(415);
        self::assertSame(0, $this->ownTransactionCount());
    }

    public function testASplitAllocationSummingExactlyToTheAmountIsAcceptedAndClearingItReturnsTheQueue(): void
    {
        $created = $this->createTransaction(overrides: ['amount' => ['value' => '-87.40', 'assetCode' => 'EUR']]);
        $id = self::stringValue($created, 'id');

        $this->requestReplaceSplits($id, 1, [
            $this->splitRow(self::OWN_EXPENSE, '-62.10', ['ESSENTIAL']),
            $this->splitRow(self::OWN_PLAIN_EXPENSE, '-25.30'),
        ]);
        self::assertResponseIsSuccessful();
        $replaced = $this->decode();
        $replacedSplits = $replaced['splits'];
        self::assertIsList($replacedSplits);
        self::assertCount(2, $replacedSplits);
        self::assertIsArray($replacedSplits[0]);
        self::assertSame(['ESSENTIAL'], $replacedSplits[0]['analyticAxes']);
        self::assertSame(2, $replaced['version']);

        $this->client->request('GET', '/api/v1/transactions?categorization=NONE');
        self::assertSame([], $this->items());

        $this->requestReplaceSplits($id, 2, []);
        self::assertResponseIsSuccessful();
        self::assertSame([], $this->decode()['splits']);

        $this->client->request('GET', '/api/v1/transactions?categorization=NONE');
        self::assertSame([$id], array_column($this->items(), 'id'));
    }

    public function testTheCategorizationQueueNeverListsAVoidedMovement(): void
    {
        $id = self::stringValue($this->createTransaction(), 'id');
        $this->requestVoid($id, 1);
        self::assertResponseIsSuccessful();

        foreach (['includeVoided=true', 'state=VOIDED', 'state=VOIDED&state=BOOKED'] as $filter) {
            $this->client->request('GET', '/api/v1/transactions?categorization=NONE&'.$filter);
            self::assertResponseIsSuccessful();
            self::assertSame([], $this->items(), $filter);
        }

        $this->client->request('GET', '/api/v1/transactions?state=VOIDED');
        self::assertSame([$id], array_column($this->items(), 'id'));
    }

    public function testASplitAllocationOffByOneCentIsRefusedWithTheMissingAmount(): void
    {
        $created = $this->createTransaction(overrides: ['amount' => ['value' => '-87.40', 'assetCode' => 'EUR']]);

        $this->requestReplaceSplits(self::stringValue($created, 'id'), 1, [
            $this->splitRow(self::OWN_EXPENSE, '-62.10'),
            $this->splitRow(self::OWN_PLAIN_EXPENSE, '-25.29'),
        ]);
        self::assertResponseStatusCodeSame(422);
        $problem = $this->decode();
        self::assertSame('/problems/splits.sum_missing', $problem['type']);
        self::assertSame('Il manque 0.01 à la répartition pour atteindre exactement le montant de la transaction.', $problem['detail']);
    }

    public function testASplitAllocationOverByOneCentIsRefusedWithTheExcessAmount(): void
    {
        $created = $this->createTransaction(overrides: ['amount' => ['value' => '-87.40', 'assetCode' => 'EUR']]);

        $this->requestReplaceSplits(self::stringValue($created, 'id'), 1, [
            $this->splitRow(self::OWN_EXPENSE, '-62.10'),
            $this->splitRow(self::OWN_PLAIN_EXPENSE, '-25.31'),
        ]);
        self::assertResponseStatusCodeSame(422);
        $problem = $this->decode();
        self::assertSame('/problems/splits.sum_exceeds', $problem['type']);
        self::assertSame('La répartition dépasse de 0.01 le montant de la transaction.', $problem['detail']);
    }

    public function testMoreThanTwentySplitsAreRefused(): void
    {
        $created = $this->createTransaction(overrides: ['amount' => ['value' => '-21.00', 'assetCode' => 'EUR']]);
        $rows = array_map(fn (): array => $this->splitRow(self::OWN_EXPENSE, '-1.00'), range(1, 21));

        $this->requestReplaceSplits(self::stringValue($created, 'id'), 1, $rows);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/splits.too_many', $this->decode()['type']);
    }

    public function testTheSameCategoryTwiceIsRefused(): void
    {
        $created = $this->createTransaction(overrides: ['amount' => ['value' => '-10.00', 'assetCode' => 'EUR']]);

        $this->requestReplaceSplits(self::stringValue($created, 'id'), 1, [
            $this->splitRow(self::OWN_EXPENSE, '-6.00'),
            $this->splitRow(self::OWN_EXPENSE, '-4.00'),
        ]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/splits.duplicate_category', $this->decode()['type']);
    }

    public function testASplitOfAnotherWorkspaceCategoryIsRefused(): void
    {
        $created = $this->createTransaction();

        $this->requestReplaceSplits(self::stringValue($created, 'id'), 1, [
            $this->splitRow(self::OTHER_CATEGORY, '-42.90'),
        ]);
        self::assertResponseStatusCodeSame(404);
    }

    public function testReplacingSplitsOnAStaleOrVoidedTransactionIsRejected(): void
    {
        $created = $this->createTransaction();
        $id = self::stringValue($created, 'id');

        $this->requestReplaceSplits($id, 2, [$this->splitRow(self::OWN_EXPENSE, '-42.90')]);
        self::assertResponseStatusCodeSame(409);
        self::assertSame(TransactionHttpEnvelope::TYPE_STALE_VERSION, $this->decode()['type']);

        $this->requestVoid($id, 1);
        self::assertResponseIsSuccessful();
        $this->requestReplaceSplits($id, 2, [$this->splitRow(self::OWN_EXPENSE, '-42.90')]);
        self::assertResponseStatusCodeSame(409);
        self::assertSame(TransactionHttpEnvelope::TYPE_CONFLICT, $this->decode()['type']);
    }

    public function testANullAnalyticAxesInheritsTheCategoryDefaultsAndAnEmptyListOverridesThem(): void
    {
        $created = $this->createTransaction();
        $id = self::stringValue($created, 'id');

        $this->requestReplaceSplits($id, 1, [
            $this->splitRow(self::OWN_EXPENSE_WITH_DEFAULT_AXES, '-42.90', null),
        ]);
        self::assertResponseIsSuccessful();
        $inherited = $this->decode()['splits'];
        self::assertIsList($inherited);
        self::assertIsArray($inherited[0]);
        self::assertSame(['ESSENTIAL'], $inherited[0]['analyticAxes']);

        $this->requestReplaceSplits($id, 2, [
            $this->splitRow(self::OWN_EXPENSE_WITH_DEFAULT_AXES, '-42.90', []),
        ]);
        self::assertResponseIsSuccessful();
        $overridden = $this->decode()['splits'];
        self::assertIsList($overridden);
        self::assertIsArray($overridden[0]);
        self::assertSame([], $overridden[0]['analyticAxes']);
    }

    public function testCreatingAndUpdatingThroughTheExplicitSplitsArrayReplacesTheCategoryIdShorthand(): void
    {
        $created = $this->createTransaction(overrides: [
            'amount' => ['value' => '-87.40', 'assetCode' => 'EUR'],
            'categoryId' => null,
            'splits' => [
                $this->splitRow(self::OWN_EXPENSE, '-62.10'),
                $this->splitRow(self::OWN_PLAIN_EXPENSE, '-25.30'),
            ],
        ]);
        $splits = $created['splits'];
        self::assertIsList($splits);
        self::assertCount(2, $splits);

        $id = self::stringValue($created, 'id');
        $body = $this->payload(overrides: [
            'amount' => ['value' => '-87.40', 'assetCode' => 'EUR'],
            'categoryId' => null,
            'userLabel' => null,
        ]);

        // Changing the amount without a matching allocation is refused...
        $this->requestRawUpdate($id, [
            ...$body,
            'amount' => ['value' => '-90.00', 'assetCode' => 'EUR'],
            'splits' => [
                $this->splitRow(self::OWN_EXPENSE, '-62.10'),
                $this->splitRow(self::OWN_PLAIN_EXPENSE, '-25.30'),
            ],
            'version' => 1,
        ]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/splits.sum_missing', $this->decode()['type']);

        // ...and using the categoryId shorthand on a multi-split transaction is refused too.
        $this->requestRawUpdate($id, [
            ...$body,
            'splits' => null,
            'categoryId' => self::OWN_EXPENSE,
            'version' => 1,
        ]);
        self::assertResponseStatusCodeSame(422);

        // A matching explicit allocation succeeds.
        $this->requestRawUpdate($id, [
            ...$body,
            'amount' => ['value' => '-90.00', 'assetCode' => 'EUR'],
            'splits' => [
                $this->splitRow(self::OWN_EXPENSE, '-65.00'),
                $this->splitRow(self::OWN_PLAIN_EXPENSE, '-25.00'),
            ],
            'version' => 1,
        ]);
        self::assertResponseIsSuccessful();
        $updatedSplits = $this->decode()['splits'];
        self::assertIsList($updatedSplits);
        self::assertCount(2, $updatedSplits);
    }

    public function testDuplicatingCopiesTheFullSplitAllocation(): void
    {
        $created = $this->createTransaction(overrides: [
            'amount' => ['value' => '-87.40', 'assetCode' => 'EUR'],
            'categoryId' => null,
            'splits' => [
                $this->splitRow(self::OWN_EXPENSE, '-62.10'),
                $this->splitRow(self::OWN_PLAIN_EXPENSE, '-25.30'),
            ],
        ]);

        $this->requestDuplicate(self::stringValue($created, 'id'));
        self::assertResponseStatusCodeSame(201);
        $duplicateSplits = $this->decode()['splits'];
        self::assertIsList($duplicateSplits);
        self::assertCount(2, $duplicateSplits);
    }

    public function testDuplicatingATransactionWhoseCategoryHasSinceBeenArchivedStillSucceeds(): void
    {
        $created = $this->createTransaction(overrides: ['categoryId' => self::OWN_PLAIN_EXPENSE]);
        $this->connection->update(
            'category_categories',
            ['archived_at' => '2026-03-14 09:12:04+00'],
            ['workspace_id' => WorkspaceFixture::OWN_WORKSPACE, 'id' => self::OWN_PLAIN_EXPENSE],
        );

        $this->requestDuplicate(self::stringValue($created, 'id'));

        self::assertResponseStatusCodeSame(201);
        $duplicateSplits = $this->decode()['splits'];
        self::assertIsList($duplicateSplits);
        self::assertCount(1, $duplicateSplits);
    }

    public function testASplitValidationFailureInsideTheDomainIsReportedAsAProblemNotACrash(): void
    {
        $created = $this->createTransaction();

        $this->requestReplaceSplits(self::stringValue($created, 'id'), 1, [
            $this->splitRow(self::OWN_EXPENSE, '-42.90', ['ESSENTIAL', 'ESSENTIAL']),
        ]);

        self::assertResponseStatusCodeSame(422);
    }

    public function testRefundsAreCappedLinkedAndAllocatedWithExactLargestRemainders(): void
    {
        $original = $this->createTransaction(overrides: [
            'amount' => ['value' => '-87.40', 'assetCode' => 'EUR'],
            'categoryId' => null,
            'splits' => [
                $this->splitRow(self::OWN_EXPENSE, '-62.10'),
                $this->splitRow(self::OWN_PLAIN_EXPENSE, '-18.30'),
                $this->splitRow(self::OWN_EXTRA_EXPENSE, '-7.00'),
            ],
        ]);
        $id = self::stringValue($original, 'id');
        $this->client->request('GET', '/api/v1/transactions/'.$id.'/refundable');
        self::assertResponseIsSuccessful();
        $proposal = $this->decode();
        self::assertSame(['value' => '87.40', 'assetCode' => 'EUR'], $proposal['refundable']);

        $this->requestRefund($id, [
            'accountId' => self::OWN_ACCOUNT,
            'amount' => ['value' => '30.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14',
            'rawLabel' => 'Remboursement partiel',
            'counterparty' => 'Carrefour',
            'note' => null,
        ]);
        self::assertResponseStatusCodeSame(201);
        $refund = $this->decode();
        self::assertSame('REFUND', $refund['nature']);
        self::assertSame(['value' => '30.00', 'assetCode' => 'EUR'], $refund['amount']);
        self::assertSame($id, $refund['refundOriginalId']);
        self::assertSame('CB CARREFOUR 1234', $refund['refundOriginalLabel']);
        self::assertIsList($refund['splits']);
        $amountsByCategory = [];
        foreach ($refund['splits'] as $split) {
            self::assertIsArray($split);
            self::assertIsString($split['categoryId'] ?? null);
            $amountsByCategory[$split['categoryId']] = $split['amount'] ?? null;
        }
        self::assertSame(['value' => '21.32', 'assetCode' => 'EUR'], $amountsByCategory[self::OWN_EXPENSE]);
        self::assertSame(['value' => '6.28', 'assetCode' => 'EUR'], $amountsByCategory[self::OWN_PLAIN_EXPENSE]);
        self::assertSame(['value' => '2.40', 'assetCode' => 'EUR'], $amountsByCategory[self::OWN_EXTRA_EXPENSE]);
        $netGroceries = $this->connection->fetchOne(
            "SELECT COALESCE(sum(s.amount_value), 0)::text FROM transaction_splits s JOIN transaction_transactions t ON t.id = s.transaction_id AND t.workspace_id = s.workspace_id WHERE s.workspace_id = :workspace AND s.category_id = :category AND t.state = 'BOOKED' AND t.booked_on BETWEEN '2026-03-01' AND '2026-03-31'",
            ['workspace' => WorkspaceFixture::OWN_WORKSPACE, 'category' => self::OWN_EXPENSE],
        );
        self::assertIsString($netGroceries);
        self::assertSame('-40.78', rtrim(rtrim($netGroceries, '0'), '.'));

        $this->client->request('GET', '/api/v1/transactions/'.$id.'/refundable');
        self::assertSame(['value' => '30.00', 'assetCode' => 'EUR'], $this->decode()['refunded']);
        $this->requestUpdate($id, $original);
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/transaction.has_refunds', $this->decode()['type']);
        $this->requestReplaceSplits($id, 1, [
            $this->splitRow(self::OWN_EXPENSE, '-87.40'),
        ]);
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/transaction.has_refunds', $this->decode()['type']);

        $this->requestRefund($id, [
            'accountId' => self::OWN_ACCOUNT,
            'amount' => ['value' => '57.40', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14',
            'rawLabel' => 'Remboursement final',
            'counterparty' => null,
            'note' => null,
            'splits' => null,
        ]);
        self::assertResponseStatusCodeSame(201);
        $finalRefund = $this->decode();
        $this->requestVoid(self::stringValue($finalRefund, 'id'), 1);
        self::assertResponseIsSuccessful();
        $this->client->request('GET', '/api/v1/transactions/'.$id.'/refundable');
        self::assertSame(['value' => '57.40', 'assetCode' => 'EUR'], $this->decode()['refundable']);
        $this->requestRefund($id, [
            'accountId' => self::OWN_ACCOUNT,
            'amount' => ['value' => '57.40', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14',
            'rawLabel' => 'Remboursement final remplace',
            'counterparty' => null,
            'note' => null,
            'splits' => null,
        ]);
        self::assertResponseStatusCodeSame(201);
        $this->requestRefund($id, [
            'accountId' => self::OWN_ACCOUNT,
            'amount' => ['value' => '0.01', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14',
            'rawLabel' => 'Trop',
            'counterparty' => null,
            'note' => null,
            'splits' => null,
        ]);
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/refund.already_settled', $this->decode()['type']);

        $this->requestVoid($id, 1);
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/transaction.has_refunds', $this->decode()['type']);
        $this->requestUpdate(self::stringValue($refund, 'id'), $refund);
        self::assertResponseStatusCodeSame(422);
    }

    public function testEditingARefundCannotMoveItBeforeItsOriginalExpense(): void
    {
        $original = $this->createTransaction(['bookedOn' => '2026-03-10']);
        $this->requestRefund(self::stringValue($original, 'id'), [
            'accountId' => self::OWN_ACCOUNT,
            'amount' => ['value' => '10.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Refund',
            'counterparty' => null, 'note' => null, 'splits' => null,
        ]);
        self::assertResponseStatusCodeSame(201);
        $refund = $this->decode();
        $id = self::stringValue($refund, 'id');
        foreach (['2026-02-28', '2026-03-09'] as $date) {
            $this->requestRawUpdate($id, [...$this->updateBody($refund), 'bookedOn' => $date]);
            self::assertResponseStatusCodeSame(422);
            self::assertSame('/problems/refund.date_before_original', $this->decode()['type']);
            $unchanged = $this->decodeFromRow($id);
            foreach (['bookedOn', 'version', 'amount', 'splits', 'refundOriginalId'] as $field) {
                self::assertSame($refund[$field], $unchanged[$field]);
            }
        }
        foreach (['2026-03-10', '2026-03-11'] as $date) {
            $this->requestRawUpdate($id, [...$this->updateBody($refund), 'bookedOn' => $date]);
            self::assertResponseIsSuccessful();
            $refund = $this->decodeFromRow($id);
            self::assertSame($date, $refund['bookedOn']);
        }
    }

    public function testRefundSplitEditsAcceptOnlyTheStoredAllocation(): void
    {
        $original = $this->createTransaction(overrides: [
            'amount' => ['value' => '-87.40', 'assetCode' => 'EUR'],
            'categoryId' => null,
            'splits' => [
                $this->splitRow(self::OWN_EXPENSE, '-62.10'),
                $this->splitRow(self::OWN_PLAIN_EXPENSE, '-25.30'),
            ],
        ]);
        $originalId = self::stringValue($original, 'id');
        $this->requestRefund($originalId, [
            'accountId' => self::OWN_ACCOUNT,
            'amount' => ['value' => '30.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Refund',
            'counterparty' => null, 'note' => null, 'splits' => null,
        ]);
        self::assertResponseStatusCodeSame(201);
        $refund = $this->decode();
        $id = self::stringValue($refund, 'id');
        $stored = $this->splitInputs($refund);
        self::assertCount(2, $stored);
        $splitBody = [...$this->updateBody($refund), 'categoryId' => null, 'splits' => $stored];

        $this->requestRawUpdate($id, [...$splitBody, 'rawLabel' => 'Refund relabelled']);
        self::assertResponseIsSuccessful();
        $saved = $this->decodeFromRow($id);
        self::assertSame('Refund relabelled', $saved['rawLabel']);
        self::assertSame($stored, $this->splitInputs($saved));
        $originalBefore = $this->decodeFromRow($originalId);

        [$first, $second] = $stored;
        $changedAmount = [[...$first, 'amount' => ['value' => '18.00', 'assetCode' => 'EUR']], $second];
        $changedCategory = [[...$first, 'categoryId' => self::OWN_EXTRA_EXPENSE], $second];
        $added = [...$stored, $this->splitRow(self::OWN_EXTRA_EXPENSE, '0.00')];
        foreach ([
            'changed amount' => [...$splitBody, 'version' => $saved['version'], 'splits' => $changedAmount],
            'changed category' => [...$splitBody, 'version' => $saved['version'], 'splits' => $changedCategory],
            'added split' => [...$splitBody, 'version' => $saved['version'], 'splits' => $added],
            'splits with categoryId' => [...$splitBody, 'version' => $saved['version'], 'categoryId' => self::OWN_EXPENSE],
        ] as $case => $body) {
            $this->requestRawUpdate($id, $body);
            self::assertResponseStatusCodeSame(422, $case);
            self::assertSame($saved, $this->decodeFromRow($id), $case);
            self::assertSame($originalBefore, $this->decodeFromRow($originalId), $case);
        }
    }

    public function testRefundMetadataCanBeEditedWithoutChangingItsFinancialLinks(): void
    {
        $original = $this->createTransaction();
        $this->requestRefund(self::stringValue($original, 'id'), [
            'accountId' => self::OWN_ACCOUNT,
            'amount' => ['value' => '10.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Refund',
            'counterparty' => null, 'note' => null, 'splits' => null,
        ]);
        self::assertResponseStatusCodeSame(201);
        $refund = $this->decode();
        $id = self::stringValue($refund, 'id');
        $target = '00000000-0000-7000-8000-0000000000d9';
        $this->seedAccount($target, WorkspaceFixture::OWN_WORKSPACE, 'Correct account');
        $body = [...$this->updateBody($refund), 'accountId' => $target, 'bookedOn' => '2026-03-15',
            'rawLabel' => 'Corrected refund', 'counterparty' => 'Merchant', 'note' => 'Correction'];
        $this->requestRawUpdate($id, $body);
        self::assertResponseIsSuccessful();
        $saved = $this->decodeFromRow($id);
        self::assertSame($target, $saved['accountId']);
        self::assertSame('Corrected refund', $saved['rawLabel']);
        self::assertSame('2026-03-15', $saved['bookedOn']);
        self::assertSame('Merchant', $saved['counterparty']);
        self::assertSame('Correction', $saved['note']);
        self::assertSame($refund['amount'], $saved['amount']);
        self::assertSame($refund['splits'], $saved['splits']);
        self::assertSame($refund['refundOriginalId'], $saved['refundOriginalId']);
        foreach ([
            ['amount' => ['value' => '11.00', 'assetCode' => 'EUR']],
            ['categoryId' => self::OWN_PLAIN_EXPENSE],
            ['nature' => 'INCOME'], ['bookedOn' => '2099-01-01'],
        ] as $invalid) {
            $this->requestRawUpdate($id, [...$this->updateBody($saved), ...$invalid]);
            self::assertResponseStatusCodeSame(422);
        }
        $this->requestRawUpdate($id, [...$this->updateBody($saved), 'accountId' => self::OTHER_ACCOUNT]);
        self::assertResponseStatusCodeSame(404);
        $this->requestRawUpdate($id, $body);
        self::assertResponseStatusCodeSame(409);
        foreach ([['archived_at' => '2026-03-01'], ['asset_code' => 'USD', 'archived_at' => null],
            ['asset_code' => 'EUR', 'opened_on' => '2026-04-01'],
            ['opened_on' => '2020-01-01', 'closed_on' => '2026-03-01']] as $invalidAccount) {
            $this->connection->update('account_financial_accounts', $invalidAccount, ['id' => self::OWN_ACCOUNT]);
            $this->requestRawUpdate($id, [...$this->updateBody($saved), 'accountId' => self::OWN_ACCOUNT]);
            self::assertResponseStatusCodeSame(422);
        }
        $this->closeMonthInDatabase($this->connection, 2026, 3);
        $this->requestRawUpdate($id, $this->updateBody($saved));
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/period-closed', $this->decode()['type']);
    }

    public function testARefundWithoutSplitsKeepsTheAnalyticAxesOfEachOriginalSplit(): void
    {
        $original = $this->createTransaction(overrides: [
            'amount' => ['value' => '-80.00', 'assetCode' => 'EUR'],
            'categoryId' => null,
            'splits' => [
                $this->splitRow(self::OWN_EXPENSE, '-60.00', ['FIXED']),
                $this->splitRow(self::OWN_PLAIN_EXPENSE, '-20.00', ['VARIABLE', 'ESSENTIAL']),
            ],
        ]);

        $this->requestRefund(self::stringValue($original, 'id'), [
            'accountId' => self::OWN_ACCOUNT,
            'amount' => ['value' => '40.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14',
            'rawLabel' => 'Avoir',
            'counterparty' => null,
            'note' => null,
            'splits' => null,
        ]);

        self::assertResponseStatusCodeSame(201);
        $refund = $this->decode();
        self::assertIsList($refund['splits']);
        $axesByCategory = [];
        foreach ($refund['splits'] as $split) {
            self::assertIsArray($split);
            self::assertIsString($split['categoryId'] ?? null);
            $axesByCategory[$split['categoryId']] = $split['analyticAxes'] ?? null;
        }
        self::assertSame(['FIXED'], $axesByCategory[self::OWN_EXPENSE]);
        self::assertSame(['VARIABLE', 'ESSENTIAL'], $axesByCategory[self::OWN_PLAIN_EXPENSE]);
    }

    public function testAnExplicitEmptySplitsArrayIsRefusedOnARefundOfACategorisedOriginal(): void
    {
        $original = $this->createTransaction(overrides: [
            'amount' => ['value' => '-87.40', 'assetCode' => 'EUR'],
            'categoryId' => null,
            'splits' => [
                $this->splitRow(self::OWN_EXPENSE, '-62.10'),
                $this->splitRow(self::OWN_PLAIN_EXPENSE, '-25.30'),
            ],
        ]);
        $id = self::stringValue($original, 'id');

        $this->requestRefund($id, [
            'accountId' => self::OWN_ACCOUNT,
            'amount' => ['value' => '10.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14',
            'rawLabel' => 'Remboursement',
            'counterparty' => null,
            'note' => null,
            'splits' => [],
        ]);

        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/splits.required', $this->decode()['type']);
        self::assertSame(0, $this->connection->fetchOne(
            'SELECT COUNT(*) FROM transaction_refunds WHERE original_transaction_id = :id',
            ['id' => $id],
        ));
    }

    public function testRefundRejectsAnIneligibleOriginalAnAssetMismatchAnEarlierDateAndAnOverAmount(): void
    {
        $income = $this->createTransaction(overrides: [
            'amount' => ['value' => '1500.00', 'assetCode' => 'EUR'],
            'nature' => 'INCOME',
            'categoryId' => self::OWN_INCOME,
        ]);
        $this->requestRefund(self::stringValue($income, 'id'), [
            'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '10.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Remboursement', 'counterparty' => null, 'note' => null,
        ]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/refund.original_nature', $this->decode()['type']);

        $voided = $this->createTransaction();
        $voidedId = self::stringValue($voided, 'id');
        $this->requestVoid($voidedId, 1);
        self::assertResponseIsSuccessful();
        $this->requestRefund($voidedId, [
            'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '10.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Remboursement', 'counterparty' => null, 'note' => null,
        ]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/refund.original_not_refundable', $this->decode()['type']);

        $this->seedAccount(self::OWN_USD_ACCOUNT, WorkspaceFixture::OWN_WORKSPACE, 'Compte USD', 'USD');
        $active = $this->createTransaction();
        $activeId = self::stringValue($active, 'id');
        $this->requestRefund($activeId, [
            'accountId' => self::OWN_USD_ACCOUNT, 'amount' => ['value' => '10.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Remboursement', 'counterparty' => null, 'note' => null,
        ]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/refund.asset_mismatch', $this->decode()['type']);

        // A foreign-asset amount above the numeric value of the cap is still
        // an asset mismatch, not an over-cap request: the two are never
        // compared as bare magnitudes across currencies.
        $this->requestRefund($activeId, [
            'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '200.00', 'assetCode' => 'USD'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Remboursement', 'counterparty' => null, 'note' => null,
        ]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/refund.asset_mismatch', $this->decode()['type']);

        $this->requestRefund($activeId, [
            'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '10.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-13', 'rawLabel' => 'Remboursement', 'counterparty' => null, 'note' => null,
        ]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/refund.date_before_original', $this->decode()['type']);

        $this->requestRefund($activeId, [
            'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '50.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Remboursement', 'counterparty' => null, 'note' => null,
        ]);
        self::assertResponseStatusCodeSame(409);
        $problem = $this->decode();
        self::assertSame('/problems/refund.exceeds_refundable', $problem['type']);
        self::assertSame(['value' => '42.90', 'assetCode' => 'EUR'], $problem['remaining']);

        $this->requestRefund($activeId, [
            'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '10.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Remboursement', 'counterparty' => null, 'note' => null,
            'splits' => [$this->splitRow(self::OWN_EXPENSE, '9.00')],
        ]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/splits.sum_missing', $this->decode()['type']);
    }

    public function testDuplicatingOrReplacingSplitsOnALinkedRefundIsRefused(): void
    {
        $original = $this->createTransaction();
        $this->requestRefund(self::stringValue($original, 'id'), [
            'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '10.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-03-14', 'rawLabel' => 'Remboursement', 'counterparty' => null, 'note' => null,
        ]);
        self::assertResponseStatusCodeSame(201);
        $refundId = self::stringValue($this->decode(), 'id');

        $this->requestDuplicate($refundId);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/transaction.belongs_to_refund', $this->decode()['type']);

        $this->requestReplaceSplits($refundId, 1, [$this->splitRow(self::OWN_EXPENSE, '10.00')]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('/problems/transaction.belongs_to_refund', $this->decode()['type']);
    }

    public function testEveryOrdinaryWriteTouchingAClosedMonthIsRefusedWithTheSameProblem(): void
    {
        $closedRow = $this->createTransaction(['bookedOn' => '2026-03-14']);
        $openRow = $this->createTransaction(['bookedOn' => '2026-05-10', 'rawLabel' => 'OPEN MONTH']);
        $februaryRow = $this->createTransaction(['bookedOn' => '2026-02-10', 'rawLabel' => 'BEFORE THE CLOSED MONTH']);
        $closedId = self::stringValue($closedRow, 'id');
        $openId = self::stringValue($openRow, 'id');
        $this->closeMonthInDatabase($this->connection, 2026, 3);
        $rows = $this->ownTransactionCount();

        $refusals = [];
        $attempts = [
            'create' => fn () => $this->requestCreate($this->payload(overrides: ['bookedOn' => '2026-03-20'])),
            'update in place' => fn () => $this->requestUpdate($closedId, [...$closedRow, 'note' => 'edited']),
            // The write moves a date: leaving a closed month is as refused as entering one.
            'update leaving' => fn () => $this->requestUpdate($closedId, [...$closedRow, 'bookedOn' => '2026-05-11']),
            'update entering' => fn () => $this->requestUpdate($openId, [...$openRow, 'bookedOn' => '2026-03-31']),
            'void' => fn () => $this->requestVoid($closedId, 1),
            'replace splits' => fn () => $this->requestReplaceSplits($closedId, 1, [$this->splitRow(self::OWN_EXPENSE, '-42.90')]),
            'refund booked in a closed month' => fn () => $this->requestRefund(self::stringValue($februaryRow, 'id'), [
                'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '1.00', 'assetCode' => 'EUR'],
                'bookedOn' => '2026-03-15', 'rawLabel' => 'Refund', 'counterparty' => null, 'note' => null,
            ]),
            'refund of a closed month original' => fn () => $this->requestRefund($closedId, [
                'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '1.00', 'assetCode' => 'EUR'],
                'bookedOn' => '2026-05-15', 'rawLabel' => 'Refund', 'counterparty' => null, 'note' => null,
            ]),
        ];
        foreach ($attempts as $name => $attempt) {
            $attempt();
            self::assertResponseStatusCodeSame(409, $name);
            $refusals[$name] = $this->decode();
            self::assertSame('/problems/period-closed', $refusals[$name]['type'], $name);
        }
        // One stable, non-enumerating error: identical whatever the caller and whichever side is closed.
        self::assertCount(1, array_unique(array_map(static fn (array $problem): string => json_encode($problem, JSON_THROW_ON_ERROR), $refusals)));
        self::assertStringNotContainsString('2026', json_encode($refusals['create'], JSON_THROW_ON_ERROR));
        self::assertSame($rows, $this->ownTransactionCount());
        self::assertSame(1, $this->decodeFromRow($closedId)['version']);
        self::assertSame(1, $this->decodeFromRow($openId)['version']);
        self::assertSame(0, $this->countRows('SELECT count(*) FROM transaction_refunds'));

        // A closed month stays fully readable.
        $this->client->request('GET', '/api/v1/transactions');
        self::assertResponseIsSuccessful();
        self::assertContains($closedId, array_column($this->items(), 'id'));
    }

    public function testDuplicatingIntoAClosedCurrentMonthIsRefused(): void
    {
        $row = $this->createTransaction(['bookedOn' => '2026-05-10']);
        $today = new \DateTimeImmutable('now', new \DateTimeZone('Europe/Paris'));
        $this->closeMonthInDatabase($this->connection, (int) $today->format('Y'), (int) $today->format('n'));
        $rows = $this->ownTransactionCount();

        $this->requestDuplicate(self::stringValue($row, 'id'));

        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/period-closed', $this->decode()['type']);
        self::assertSame($rows, $this->ownTransactionCount());
    }

    public function testAnIdempotentReplayIsRefusedOnceItsMonthHasClosed(): void
    {
        $key = 'closed-month-replay-key-0001';
        $this->requestCreate($this->payload(overrides: ['bookedOn' => '2026-03-14']), $key);
        self::assertResponseStatusCodeSame(201);
        $this->closeMonthInDatabase($this->connection, 2026, 3);

        $this->requestCreate($this->payload(overrides: ['bookedOn' => '2026-03-14']), $key);

        // Not the stored 201: it would describe a write that is no longer allowed.
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/period-closed', $this->decode()['type']);
        self::assertNull($this->client->getResponse()->headers->get('Idempotency-Replayed'));
        self::assertSame(1, $this->ownTransactionCount());
    }

    public function testARefundReplayIsRefusedWhenTheOriginalsMonthHasClosed(): void
    {
        $original = $this->createTransaction(['bookedOn' => '2026-03-14']);
        $key = 'refund-replay-closed-key-0001';
        $body = [
            'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '1.00', 'assetCode' => 'EUR'],
            'bookedOn' => '2026-05-15', 'rawLabel' => 'Refund', 'counterparty' => null, 'note' => null,
        ];
        $this->requestRefund(self::stringValue($original, 'id'), $body, $key);
        self::assertResponseStatusCodeSame(201);
        $this->closeMonthInDatabase($this->connection, 2026, 3);

        $this->requestRefund(self::stringValue($original, 'id'), $body, $key);

        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/period-closed', $this->decode()['type']);
        self::assertNull($this->client->getResponse()->headers->get('Idempotency-Replayed'));
    }

    public function testAKeyWithUnknownDaysIsRefusedOnlyWhenTheWorkspaceHasAClosure(): void
    {
        $key = 'legacy-key-unknown-days-0001';
        $this->requestCreate($this->payload(overrides: ['bookedOn' => '2026-05-14']), $key);
        self::assertResponseStatusCodeSame(201);
        $this->connection->executeStatement('UPDATE transaction_idempotency_keys SET period_days = NULL');

        $this->requestCreate($this->payload(overrides: ['bookedOn' => '2026-05-14']), $key);
        self::assertResponseStatusCodeSame(201);
        self::assertSame('true', $this->client->getResponse()->headers->get('Idempotency-Replayed'));

        $this->closeMonthInDatabase($this->connection, 2026, 3);
        $this->requestCreate($this->payload(overrides: ['bookedOn' => '2026-05-14']), $key);
        self::assertResponseStatusCodeSame(409);
        self::assertSame('/problems/period-closed', $this->decode()['type']);
    }

    public function testAnIdempotentReplayOfAnOpenMonthIsStillServed(): void
    {
        $key = 'open-month-replay-key-00001';
        $this->requestCreate($this->payload(overrides: ['bookedOn' => '2026-05-14']), $key);
        $this->closeMonthInDatabase($this->connection, 2026, 3);
        $this->requestCreate($this->payload(overrides: ['bookedOn' => '2026-05-14']), $key);

        self::assertResponseStatusCodeSame(201);
        self::assertSame('true', $this->client->getResponse()->headers->get('Idempotency-Replayed'));
    }

    public function testAClosureOfAnotherWorkspaceDoesNotRefuseThisWorkspace(): void
    {
        $this->closeMonthInDatabase($this->connection, 2026, 3, WorkspaceFixture::OTHER_WORKSPACE, WorkspaceFixture::OTHER_OWNER_ID);

        $this->requestCreate($this->payload(overrides: ['bookedOn' => '2026-03-14']));

        self::assertResponseStatusCodeSame(201);
    }

    /**
     * @param array<string, mixed> $overrides
     *
     * @return array<string, mixed>
     */
    private function createTransaction(array $overrides = []): array
    {
        $this->requestCreate($this->payload(overrides: $overrides));
        self::assertResponseStatusCodeSame(201);

        return $this->decode();
    }

    /** @param array<string, mixed> $body */
    private function requestCreate(array $body, ?string $idempotencyKey = null): void
    {
        $this->requestRawCreate(json_encode($body, JSON_THROW_ON_ERROR), $idempotencyKey);
    }

    private function requestRawCreate(string $content, ?string $idempotencyKey = null): void
    {
        $headers = self::jsonHeaders();
        if (null !== $idempotencyKey) {
            $headers['HTTP_IDEMPOTENCY_KEY'] = $idempotencyKey;
        }
        $this->client->request('POST', '/api/v1/transactions', server: $headers, content: $content);
    }

    /** @param array<string, mixed> $transaction */
    private function requestUpdate(string $id, array $transaction): void
    {
        $this->requestRawUpdate($id, $this->updateBody($transaction));
    }

    /** @param array<string, mixed> $body already in the wire shape - not derived from a Transaction resource */
    private function requestRawUpdate(string $id, array $body): void
    {
        $this->client->request(
            'PUT',
            '/api/v1/transactions/'.$id,
            server: self::jsonHeaders(),
            content: json_encode($body, JSON_THROW_ON_ERROR),
        );
    }

    private function requestVoid(string $id, int $version): void
    {
        $this->client->request(
            'POST',
            '/api/v1/transactions/'.$id.'/void',
            server: self::jsonHeaders(),
            content: json_encode(['version' => $version], JSON_THROW_ON_ERROR),
        );
    }

    private function requestDuplicate(string $id, ?string $idempotencyKey = null): void
    {
        $this->requestRawDuplicate($id, '{}', $idempotencyKey);
    }

    private function requestRawDuplicate(string $id, string $content, ?string $idempotencyKey = null): void
    {
        $headers = self::jsonHeaders();
        if (null !== $idempotencyKey) {
            $headers['HTTP_IDEMPOTENCY_KEY'] = $idempotencyKey;
        }
        $this->client->request('POST', '/api/v1/transactions/'.$id.'/duplicate', server: $headers, content: $content);
    }

    /** @param array<string, mixed> $body */
    private function requestRefund(string $id, array $body, ?string $idempotencyKey = null): void
    {
        $headers = self::jsonHeaders();
        if (null !== $idempotencyKey) {
            $headers['HTTP_IDEMPOTENCY_KEY'] = $idempotencyKey;
        }
        $this->client->request(
            'POST', '/api/v1/transactions/'.$id.'/refunds', server: $headers, content: json_encode($body, JSON_THROW_ON_ERROR),
        );
    }

    /** @param list<array<string, mixed>> $splits */
    private function requestReplaceSplits(string $id, int $version, array $splits): void
    {
        $this->client->request(
            'PUT',
            '/api/v1/transactions/'.$id.'/splits',
            server: self::jsonHeaders(),
            content: json_encode(['version' => $version, 'splits' => $splits], JSON_THROW_ON_ERROR),
        );
    }

    /**
     * @param list<string> $analyticAxes
     *
     * @return array{categoryId: string, amount: array{value: string, assetCode: string}, analyticAxes: list<string>, note: ?string}
     */
    /**
     * @param ?list<string> $analyticAxes
     *
     * @return array{categoryId: string, amount: array{value: string, assetCode: string}, analyticAxes: ?list<string>, note: ?string}
     */
    private function splitRow(string $categoryId, string $amount, ?array $analyticAxes = [], ?string $note = null): array
    {
        return [
            'categoryId' => $categoryId,
            'amount' => ['value' => $amount, 'assetCode' => 'EUR'],
            'analyticAxes' => $analyticAxes,
            'note' => $note,
        ];
    }

    /**
     * The editable subset of a transaction's splits, as an update body sends it.
     *
     * @param array<string, mixed> $transaction
     *
     * @return list<array<string, mixed>>
     */
    private function splitInputs(array $transaction): array
    {
        self::assertIsArray($transaction['splits']);
        $rows = [];
        foreach ($transaction['splits'] as $split) {
            self::assertIsArray($split);
            $rows[] = [
                'categoryId' => $split['categoryId'], 'amount' => $split['amount'],
                'analyticAxes' => $split['analyticAxes'], 'note' => $split['note'],
            ];
        }

        return $rows;
    }

    private function requestMutation(string $operation, string $id): void
    {
        match ($operation) {
            'update' => $this->requestUpdate($id, $this->payload(overrides: ['version' => 1])),
            'void' => $this->requestVoid($id, 1),
            'duplicate' => $this->requestDuplicate($id),
            'replaceSplits' => $this->requestReplaceSplits($id, 1, []),
            'refund' => $this->requestRefund($id, [
                'accountId' => self::OWN_ACCOUNT, 'amount' => ['value' => '1.00', 'assetCode' => 'EUR'],
                'bookedOn' => '2026-03-14', 'rawLabel' => 'No access', 'counterparty' => null, 'note' => null,
            ]),
            default => throw new \UnexpectedValueException('Unknown transaction mutation.'),
        };
    }

    private function seedForeignTransaction(): void
    {
        $accountId = '00000000-0000-7000-8000-0000000000d9';
        $this->seedAccount($accountId, WorkspaceFixture::OTHER_WORKSPACE, 'Étranger');
        $this->connection->insert('transaction_transactions', [
            'id' => self::FOREIGN_TRANSACTION,
            'workspace_id' => WorkspaceFixture::OTHER_WORKSPACE,
            'account_id' => $accountId,
            'asset_code' => 'EUR',
            'amount_value' => '-10.00',
            'amount_scale' => 2,
            'state' => 'BOOKED',
            'nature' => 'EXPENSE',
            'source' => 'MANUAL',
            'booked_on' => '2026-03-14',
            'raw_label' => 'Secret neighbour label',
            'version' => 1,
            'created_at' => '2026-03-14 09:12:04+00',
            'updated_at' => '2026-03-14 09:12:04+00',
        ]);
    }

    /**
     * @param array<string, mixed> $overrides
     *
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return [
            'accountId' => self::OWN_ACCOUNT,
            'amount' => ['value' => '-42.90', 'assetCode' => 'EUR'],
            'nature' => 'EXPENSE',
            'state' => 'BOOKED',
            'bookedOn' => '2026-03-14',
            'valueOn' => null,
            'authorizedOn' => null,
            'rawLabel' => 'CB CARREFOUR 1234',
            'counterparty' => 'Carrefour',
            'note' => null,
            'paymentMethod' => 'CARD',
            'mcc' => null,
            'maskedCard' => null,
            'bankReference' => null,
            'categoryId' => self::OWN_EXPENSE,
            'splits' => null,
            ...$overrides,
        ];
    }

    /**
     * @param array<string, mixed> $transaction
     *
     * @return array<string, mixed>
     */
    private function updateBody(array $transaction): array
    {
        $splits = $transaction['splits'] ?? null;
        $first = is_array($splits) ? ($splits[0] ?? null) : null;

        return [
            'accountId' => $transaction['accountId'],
            'amount' => $transaction['amount'],
            'nature' => $transaction['nature'],
            'state' => 'VOIDED' === $transaction['state'] ? 'BOOKED' : $transaction['state'],
            'bookedOn' => $transaction['bookedOn'],
            'valueOn' => $transaction['valueOn'],
            'authorizedOn' => $transaction['authorizedOn'],
            'rawLabel' => $transaction['rawLabel'],
            'userLabel' => $transaction['userLabel'] ?? null,
            'counterparty' => $transaction['counterparty'],
            'note' => $transaction['note'] ?? null,
            'paymentMethod' => $transaction['paymentMethod'],
            'mcc' => $transaction['mcc'],
            'maskedCard' => $transaction['maskedCard'],
            'bankReference' => $transaction['bankReference'],
            'categoryId' => is_array($first) ? ($first['categoryId'] ?? null) : null,
            'splits' => null,
            'version' => $transaction['version'],
        ];
    }

    /** @return array<string, mixed> */
    private function decodeFromRow(string $id): array
    {
        $this->client->request('GET', '/api/v1/transactions/'.$id);
        self::assertResponseIsSuccessful();

        return $this->decode();
    }

    private function seedAccount(string $id, string $workspace, string $label, string $assetCode = 'EUR'): void
    {
        $this->connection->insert('account_financial_accounts', [
            'id' => $id,
            'workspace_id' => $workspace,
            'label' => $label,
            'asset_code' => $assetCode,
            'kind' => 'CURRENT',
            'masked_identifier' => null,
            'valuation_mode' => 'TRANSACTIONS',
            'liquidity_level' => 'IMMEDIATE',
            'include_in_net_worth' => false,
            'include_in_emergency_fund' => false,
            'opened_on' => '2026-01-01',
            'closed_on' => null,
            'version' => 1,
            'created_at' => '2026-03-14 09:12:04+00',
            'updated_at' => '2026-03-14 09:12:04+00',
        ], [
            'include_in_net_worth' => ParameterType::BOOLEAN,
            'include_in_emergency_fund' => ParameterType::BOOLEAN,
        ]);
    }

    /** @param list<string> $defaultAnalyticAxes */
    private function seedCategory(
        string $id,
        string $workspace,
        string $type,
        string $label,
        ?string $icon = null,
        ?string $color = null,
        array $defaultAnalyticAxes = [],
    ): void {
        $this->connection->insert('category_categories', [
            'id' => $id,
            'workspace_id' => $workspace,
            'type' => $type,
            'label' => $label,
            'parent_id' => null,
            'icon' => $icon,
            'color' => $color,
            'default_analytic_axes' => json_encode($defaultAnalyticAxes, JSON_THROW_ON_ERROR),
            'budget_included' => true,
            'sort_order' => 0,
            'depth' => 1,
            'version' => 1,
            'created_at' => '2026-03-14 09:12:04+00',
            'updated_at' => '2026-03-14 09:12:04+00',
        ]);
    }

    private function countRows(string $sql): int
    {
        $count = $this->connection->fetchOne($sql);
        self::assertTrue(is_int($count) || is_string($count));

        return (int) $count;
    }

    private function ownTransactionCount(): int
    {
        $count = $this->connection->fetchOne(
            'SELECT count(*) FROM transaction_transactions WHERE workspace_id = ?',
            [WorkspaceFixture::OWN_WORKSPACE],
        );
        self::assertTrue(is_int($count) || is_string($count));

        return (int) $count;
    }

    private function signIn(string $email = WorkspaceFixture::OWNER_EMAIL): void
    {
        $this->client->request('POST', '/api/v1/session', server: self::jsonHeaders(), content: json_encode([
            'email' => $email,
            'password' => WorkspaceFixture::OWNER_PASSWORD,
        ], JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame(204);
    }

    /** @return array<string, mixed> */
    private function decode(): array
    {
        $decoded = json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertIsArray($decoded);

        $typed = [];
        foreach ($decoded as $key => $value) {
            self::assertIsString($key);
            $typed[$key] = $value;
        }

        return $typed;
    }

    /** @return list<array<string, mixed>> */
    private function items(): array
    {
        $items = $this->decode()['items'] ?? null;
        self::assertIsList($items);

        return array_map(static function (mixed $item): array {
            self::assertIsArray($item);

            $typed = [];
            foreach ($item as $key => $value) {
                self::assertIsString($key);
                $typed[$key] = $value;
            }

            return $typed;
        }, $items);
    }

    /** @param array<string, mixed> $data */
    private static function stringValue(array $data, string $key): string
    {
        self::assertArrayHasKey($key, $data);
        self::assertIsString($data[$key]);

        return $data[$key];
    }

    /** @return array<string, string> */
    private static function jsonHeaders(): array
    {
        return ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'];
    }

    private function resetLoginThrottling(): void
    {
        $pool = self::getContainer()->get('cache.rate_limiter');
        self::assertInstanceOf(CacheItemPoolInterface::class, $pool);
        $pool->clear();
    }
}
