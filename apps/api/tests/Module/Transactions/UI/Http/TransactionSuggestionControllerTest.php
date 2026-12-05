<?php

declare(strict_types=1);

namespace App\Tests\Module\Transactions\UI\Http;

use App\Module\Foundation\UI\Http\SignedCsrfToken;
use App\Module\Identity\Domain\PasswordHasher;
use App\Module\Transactions\Domain\TransactionNature;
use App\Module\Transactions\Domain\TransactionSource;
use App\Module\Transactions\Domain\TransactionState;
use App\Tests\Support\TransactionFacetFixture as F;
use App\Tests\Support\WorkspaceFixture;
use Doctrine\DBAL\Connection;
use Psr\Cache\CacheItemPoolInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

/** GET /api/v1/transactions/suggestions: previous entries to repeat while a label is typed. */
final class TransactionSuggestionControllerTest extends WebTestCase
{
    private const string INCOME_CATEGORY = '00000000-0000-7000-8000-00000000c0f1';
    private const string TARGET_CATEGORY = '00000000-0000-7000-8000-00000000c0f2';

    private KernelBrowser $client;
    private Connection $connection;
    private WorkspaceFixture $fixture;
    private F $data;
    private bool $databaseReady = false;
    private int $sequence = 0;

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
        $this->data = new F($connection);
        $this->data->account(F::CURRENT, WorkspaceFixture::OWN_WORKSPACE, 'Compte courant');
        $this->data->account(F::SAVINGS, WorkspaceFixture::OWN_WORKSPACE, 'Livret A');
        $this->data->account(F::FOREIGN_ACCOUNT, WorkspaceFixture::OTHER_WORKSPACE, 'Compte voisin');
        $this->data->category(F::GROCERIES, WorkspaceFixture::OWN_WORKSPACE, 'Groceries', null, 1);
        $this->data->category(F::TRANSPORT, WorkspaceFixture::OWN_WORKSPACE, 'Transport', null, 1);
        $this->data->category(self::TARGET_CATEGORY, WorkspaceFixture::OWN_WORKSPACE, 'Courses', null, 1);
        $this->data->category(self::INCOME_CATEGORY, WorkspaceFixture::OWN_WORKSPACE, 'Salaire', null, 1);
        $this->connection->executeStatement('UPDATE category_categories SET type = \'INCOME\' WHERE id = :id', ['id' => self::INCOME_CATEGORY]);

        $this->signIn();
    }

    protected function tearDown(): void
    {
        if ($this->databaseReady) {
            $this->fixture->reset();
        }
        parent::tearDown();
    }

    public function testAWordPrefixMatchesTheRawAndTheRenamedLabelAndOneSuggestionRepresentsTheGroup(): void
    {
        $this->add('Loyer', '-850.00', 60);
        $this->add('Loyer', '-850.00', 30);
        $latest = $this->add('PRLV SCI LOYER ref', '-870.00', 5, [[F::GROCERIES, '-870.00', []]]);
        $this->connection->executeStatement('UPDATE transaction_transactions SET user_label = \'Loyer\', counterparty = \'SCI Les Tilleuls\' WHERE id = :id', ['id' => $latest]);

        $items = $this->suggest('loy');

        self::assertCount(1, $items);
        $item = $items[0];
        self::assertSame('TRANSACTION', $item['kind']);
        self::assertSame('Loyer', $item['label']);
        self::assertSame('EXPENSE', $item['nature']);
        self::assertSame(F::CURRENT, $item['accountId']);
        self::assertSame(F::GROCERIES, $item['categoryId']);
        self::assertSame('Groceries', $item['categoryLabel']);
        self::assertSame('SCI Les Tilleuls', $item['counterparty']);
        self::assertSame(['value' => '-870.00', 'assetCode' => 'EUR'], $item['amount']);
        self::assertSame(['min' => ['value' => '850.00', 'assetCode' => 'EUR'], 'max' => ['value' => '870.00', 'assetCode' => 'EUR']], $item['amountVariation']);
        self::assertSame(3, $item['occurrences']);
        self::assertSame($this->day(5), $item['lastBookedOn']);

        // The raw label of the renamed row is found by a word inside it, the display label by its start.
        self::assertSame(['Loyer'], $this->labels($this->suggest('sci')));
        self::assertSame(['Loyer'], $this->labels($this->suggest('LOYER')));
        // Only the start of a word matches, never the middle of one.
        self::assertSame([], $this->suggest('oyer'));
    }

    public function testNothingButBookedOrPendingRecentOwnEntriesOfAStandaloneNatureIsSuggested(): void
    {
        $this->add('Zeta ok', '-10.00', 10);
        $this->add('Zeta pending', '-10.00', 10, state: TransactionState::PENDING);
        $this->add('Zeta void', '-10.00', 10, state: TransactionState::VOIDED);
        $this->add('Zeta rejected', '-10.00', 10, state: TransactionState::REJECTED);
        $this->add('Zeta refund', '10.00', 10, nature: TransactionNature::REFUND);
        $this->add('Zeta adjustment', '10.00', 10, nature: TransactionNature::ADJUSTMENT);
        $this->add('Zeta old', '-10.00', 731);
        $this->add('Zeta fee', '-2.00', 10, nature: TransactionNature::FEE);
        $this->add('Zeta voisin', '-10.00', 10, workspace: WorkspaceFixture::OTHER_WORKSPACE, account: F::FOREIGN_ACCOUNT);

        // The fee of a transfer carries its label, but is not an entry to repeat on its own.
        $fee = $this->add('Zeta transfer fee', '-1.00', 10, nature: TransactionNature::FEE);
        $this->transfer('Zeta savings', '100.00', 10, $fee);

        self::assertSame(['Zeta fee', 'Zeta ok', 'Zeta pending'], $this->sortedLabels($this->suggest('zeta')));
        self::assertSame([], $this->suggest('voisin'));
    }

    public function testTheAmountVariationReadsTheLastThreeOccurrencesOnly(): void
    {
        $this->add('Single', '-10.00', 5);
        $this->add('Equal', '-10.00', 5);
        $this->add('Equal', '-10.00', 15);
        $this->add('Moved', '-10.00', 90);
        $this->add('Moved', '-20.00', 60);
        $this->add('Moved', '-20.00', 30);
        $this->add('Moved', '-20.00', 5);
        $this->add('Wide', '-5.00', 90);
        $this->add('Wide', '-30.00', 60);
        $this->add('Wide', '-12.50', 30);
        $this->add('Wide', '-8.00', 5);

        $variation = fn (string $q): mixed => $this->suggest($q)[0]['amountVariation'];

        self::assertNull($variation('single'));
        self::assertNull($variation('equal'));
        // The oldest of the four differs but is outside the last three: the latest amount is the new normal.
        self::assertNull($variation('moved'));
        self::assertSame(['min' => ['value' => '8.00', 'assetCode' => 'EUR'], 'max' => ['value' => '30.00', 'assetCode' => 'EUR']], $variation('wide'));
        self::assertSame(['value' => '-8.00', 'assetCode' => 'EUR'], $this->suggest('wide')[0]['amount']);
    }

    public function testSuggestionsAreRankedByRecentOccurrencesThenLatestDateThenLabel(): void
    {
        $this->add('Rank bravo', '-1.00', 3);
        $this->add('Rank alpha', '-1.00', 3);
        $this->add('Rank charlie', '-1.00', 20);
        $this->add('Rank charlie', '-1.00', 40);
        $this->add('Rank delta', '-1.00', 1);
        $this->add('Rank delta', '-1.00', 400);

        self::assertSame(['Rank charlie', 'Rank delta', 'Rank alpha', 'Rank bravo'], $this->labels($this->suggest('rank')));
        self::assertCount(2, $this->suggest('rank', limit: 2));
    }

    public function testTheCategoryIsResolvedAtReadTimeAndDroppedWhenItCannotBeCreatedAgain(): void
    {
        $this->add('Merged', '-10.00', 5, [[F::GROCERIES, '-10.00', []]]);
        $this->replace(F::GROCERIES, self::TARGET_CATEGORY, 'MERGE', null);
        self::assertSame(self::TARGET_CATEGORY, $this->suggest('merged')[0]['categoryId']);
        self::assertSame('Courses', $this->suggest('merged')[0]['categoryLabel']);

        $this->add('Later', '-10.00', 5, [[F::TRANSPORT, '-10.00', []]]);
        $this->replace(F::TRANSPORT, self::TARGET_CATEGORY, 'REPLACEMENT', $this->day(-30));
        self::assertSame(F::TRANSPORT, $this->suggest('later')[0]['categoryId']);
        $this->connection->executeStatement('UPDATE category_replacements SET effective_from = :day WHERE source_category_id = :id', ['day' => $this->day(1), 'id' => F::TRANSPORT]);
        self::assertSame(self::TARGET_CATEGORY, $this->suggest('later')[0]['categoryId']);

        $this->connection->executeStatement('UPDATE category_categories SET archived_at = now() WHERE id = :id', ['id' => self::TARGET_CATEGORY]);
        self::assertNull($this->suggest('later')[0]['categoryId']);
        self::assertNull($this->suggest('later')[0]['categoryLabel']);

        $this->add('Wrong type', '-10.00', 5, [[self::INCOME_CATEGORY, '-10.00', []]]);
        self::assertNull($this->suggest('wrong')[0]['categoryId']);

        $this->add('Split', '-10.00', 5, [[F::GROCERIES, '-4.00', []], [F::TRANSPORT, '-6.00', []]]);
        self::assertNull($this->suggest('split')[0]['categoryId']);
        self::assertSame(F::CURRENT, $this->suggest('split')[0]['accountId']);
    }

    public function testAnAccountThatIsNotActiveIsNotSuggested(): void
    {
        $this->add('Parked', '-10.00', 5, account: F::SAVINGS);
        self::assertSame(F::SAVINGS, $this->suggest('parked')[0]['accountId']);

        $this->connection->executeStatement('UPDATE account_financial_accounts SET archived_at = now() WHERE id = :id', ['id' => F::SAVINGS]);

        self::assertNull($this->suggest('parked')[0]['accountId']);
    }

    public function testTransferSuggestionsCarryBothAccountsAndTheAbsoluteAmounts(): void
    {
        $this->transfer('Epargne mensuelle', '100.00', 40);
        $this->transfer('Epargne mensuelle', '120.00', 10);
        $this->add('Epargne courante', '-5.00', 10);

        $items = $this->suggest('epar', 'TRANSFER');

        self::assertCount(1, $items);
        self::assertSame('TRANSFER', $items[0]['kind']);
        self::assertSame('Epargne mensuelle', $items[0]['label']);
        self::assertSame(F::CURRENT, $items[0]['sourceAccountId']);
        self::assertSame(F::SAVINGS, $items[0]['targetAccountId']);
        self::assertSame(['value' => '120.00', 'assetCode' => 'EUR'], $items[0]['sourceAmount']);
        self::assertNull($items[0]['targetAmount']);
        self::assertSame(['min' => ['value' => '100.00', 'assetCode' => 'EUR'], 'max' => ['value' => '120.00', 'assetCode' => 'EUR']], $items[0]['amountVariation']);
        self::assertSame(2, $items[0]['occurrences']);
        self::assertSame(['Epargne courante'], $this->labels($this->suggest('epar')));

        $this->connection->executeStatement('UPDATE account_financial_accounts SET archived_at = now() WHERE id = :id', ['id' => F::SAVINGS]);
        self::assertNull($this->suggest('epar', 'TRANSFER')[0]['targetAccountId']);
    }

    public function testACrossAssetTransferOffersTheTargetAmount(): void
    {
        $this->transfer('Change USD', '100.00', 10);
        $this->connection->executeStatement(
            'UPDATE transaction_transactions SET asset_code = \'USD\', amount_value = 108.5, amount_scale = 2 WHERE amount_value = 100.00 AND account_id = :id',
            ['id' => F::SAVINGS],
        );

        $item = $this->suggest('change', 'TRANSFER')[0];

        self::assertSame(['value' => '108.50', 'assetCode' => 'USD'], $item['targetAmount']);
        self::assertSame(['value' => '100.00', 'assetCode' => 'EUR'], $item['sourceAmount']);
    }

    /** @return iterable<string, array{string}> */
    public static function invalidQueries(): iterable
    {
        yield 'missing q' => [''];
        yield 'one character' => ['?q=a'];
        yield 'blank' => ['?q=%20%20'];
        yield 'too long' => ['?q=aaaaaaaaaa'.str_repeat('bbbbbbbbbb', 10).'c'];
        yield 'bad kind' => ['?q=loyer&kind=REFUND'];
        yield 'limit zero' => ['?q=loyer&limit=0'];
        yield 'limit eleven' => ['?q=loyer&limit=11'];
        yield 'limit text' => ['?q=loyer&limit=abc'];
        yield 'unknown parameter' => ['?q=loyer&from=2026-01-01'];
        yield 'array q' => ['?q[]=loyer'];
        yield 'null byte' => ['?q=lo%00yer'];
        yield 'broken encoding' => ['?q=lo%ff%feyer'];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('invalidQueries')]
    public function testAnInvalidQueryIsRefusedWithAProblem(string $query): void
    {
        $this->client->request('GET', '/api/v1/transactions/suggestions'.$query);

        self::assertResponseStatusCodeSame(422);
        self::assertStringContainsString('application/problem+json', (string) $this->client->getResponse()->headers->get('Content-Type'));
        self::assertStringContainsString('"code":"invalid_suggestion_query"', (string) $this->client->getResponse()->getContent());
    }

    public function testAQueryWithWildcardsIsTakenLiterally(): void
    {
        $this->add('100% sur', '-10.00', 5);
        $this->add('Zzz', '-10.00', 5);

        self::assertSame([], $this->suggest('%%'));
        self::assertSame([], $this->suggest('_z'));
        self::assertSame(['100% sur'], $this->labels($this->suggest('100%')));
    }

    public function testABurstOverTheLimitIsRefusedWithRetryAfter(): void
    {
        for ($call = 0; $call < 120; ++$call) {
            $this->client->request('GET', '/api/v1/transactions/suggestions?q=zz');
            self::assertResponseStatusCodeSame(200);
        }

        $this->client->request('GET', '/api/v1/transactions/suggestions?q=zz');

        self::assertResponseStatusCodeSame(429);
        self::assertNotNull($this->client->getResponse()->headers->get('Retry-After'));

        // The budget belongs to the user: signing in again does not refill it.
        $this->client->request('DELETE', '/api/v1/session');
        $this->signIn();
        $this->client->request('GET', '/api/v1/transactions/suggestions?q=zz');

        self::assertResponseStatusCodeSame(429);
    }

    public function testItRequiresASession(): void
    {
        $this->client->request('DELETE', '/api/v1/session');
        $this->client->request('GET', '/api/v1/transactions/suggestions?q=loyer');

        self::assertResponseStatusCodeSame(401);
    }

    private function signIn(): void
    {
        $this->client->request('GET', '/api/v1/session');
        $csrf = $this->client->getCookieJar()->get(SignedCsrfToken::COOKIE_NAME);
        self::assertNotNull($csrf);
        $this->client->setServerParameter('HTTP_X_CSRF_TOKEN', $csrf->getValue());
        $this->client->request('POST', '/api/v1/session', server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], content: json_encode([
            'email' => WorkspaceFixture::OWNER_EMAIL,
            'password' => WorkspaceFixture::OWNER_PASSWORD,
        ], JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame(204);
    }

    /**
     * @param list<array{string, string, list<\App\Module\Categories\Domain\AnalyticAxis>}> $splits
     */
    private function add(
        string $label,
        string $amount,
        int $daysAgo,
        array $splits = [],
        TransactionState $state = TransactionState::BOOKED,
        TransactionNature $nature = TransactionNature::EXPENSE,
        string $workspace = WorkspaceFixture::OWN_WORKSPACE,
        string $account = F::CURRENT,
    ): string {
        $id = sprintf('00000000-0000-7000-8000-%012x', ++$this->sequence + 0xE000);
        $this->data->transaction($workspace, $id, $account, $amount, $nature, TransactionSource::MANUAL, $state, $this->day($daysAgo), $splits, $label);

        return $id;
    }

    private function transfer(string $label, string $amount, int $daysAgo, ?string $fee = null): void
    {
        $source = $this->add($label, '-'.$amount, $daysAgo, nature: TransactionNature::TRANSFER);
        $target = $this->add($label, $amount, $daysAgo, nature: TransactionNature::TRANSFER, account: F::SAVINGS);
        $this->connection->insert('transaction_transfers', [
            'id' => sprintf('00000000-0000-7000-8000-%012x', ++$this->sequence + 0xF000),
            'workspace_id' => WorkspaceFixture::OWN_WORKSPACE,
            'source_transaction_id' => $source,
            'target_transaction_id' => $target,
            'fee_transaction_id' => $fee,
            'version' => 1,
            'created_at' => '2026-01-31 12:00:00.000000+00',
            'updated_at' => '2026-01-31 12:00:00.000000+00',
        ]);
    }

    private function replace(string $source, string $target, string $kind, ?string $effectiveFrom): void
    {
        $this->connection->insert('category_replacements', [
            'id' => sprintf('00000000-0000-7000-8000-%012x', ++$this->sequence + 0xD000),
            'workspace_id' => WorkspaceFixture::OWN_WORKSPACE,
            'source_category_id' => $source,
            'target_category_id' => $target,
            'kind' => $kind,
            'effective_from' => $effectiveFrom,
            'created_at' => '2026-01-31 12:00:00.000000+00',
        ]);
    }

    private function day(int $daysAgo): string
    {
        return (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->modify(sprintf('-%d days', $daysAgo))->format('Y-m-d');
    }

    /** @return list<array<string, mixed>> */
    private function suggest(string $q, string $kind = 'TRANSACTION', int $limit = 5): array
    {
        $this->client->request('GET', '/api/v1/transactions/suggestions?'.http_build_query(['q' => $q, 'kind' => $kind, 'limit' => $limit]));
        self::assertResponseStatusCodeSame(200);
        $decoded = json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertIsArray($decoded);
        self::assertIsArray($decoded['items']);

        $items = [];
        foreach ($decoded['items'] as $item) {
            self::assertIsArray($item);
            $typed = [];
            foreach ($item as $key => $value) {
                self::assertIsString($key);
                $typed[$key] = $value;
            }
            $items[] = $typed;
        }

        return $items;
    }

    /**
     * @param list<array<string, mixed>> $items
     *
     * @return list<string>
     */
    private function labels(array $items): array
    {
        return array_map(static function (array $item): string {
            self::assertIsString($item['label']);

            return $item['label'];
        }, $items);
    }

    /**
     * @param list<array<string, mixed>> $items
     *
     * @return list<string>
     */
    private function sortedLabels(array $items): array
    {
        $labels = $this->labels($items);
        sort($labels);

        return $labels;
    }
}
