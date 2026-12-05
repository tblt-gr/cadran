<?php

declare(strict_types=1);

namespace App\Module\Transactions\Infrastructure\Persistence;

use App\Module\Foundation\Domain\WorkspaceScope;
use App\Module\Foundation\Infrastructure\Persistence\DbalValue;
use App\Module\Transactions\Application\LabelSuggestionReader;
use App\Module\Transactions\Application\SuggestionCandidate;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;
use Symfony\Component\DependencyInjection\Attribute\AsAlias;

/**
 * A word-prefix match on the normalized raw label and on the lowercased display label, like the
 * listing's text search: both patterns are served by the trigram indexes on those expressions.
 */
#[AsAlias(LabelSuggestionReader::class)]
final readonly class DbalLabelSuggestionReader implements LabelSuggestionReader
{
    private const string LABEL = "coalesce(nullif(btrim(%s.user_label), ''), %s.raw_label)";
    private const string MATCH = ' AND (%1$s.normalized_label LIKE :prefix ESCAPE \'\\\' OR %1$s.normalized_label LIKE :word ESCAPE \'\\\''
        .' OR lower(%1$s.user_label) LIKE :prefix ESCAPE \'\\\' OR lower(%1$s.user_label) LIKE :word ESCAPE \'\\\')';

    public function __construct(private Connection $connection)
    {
    }

    public function transactions(WorkspaceScope $workspace, string $q, \DateTimeImmutable $since): array
    {
        $rows = $this->connection->fetchAllAssociative(
            'SELECT t.id, '.sprintf(self::LABEL, 't', 't').' AS label, t.nature, t.account_id, t.counterparty, t.asset_code, t.amount_value, t.amount_scale, t.booked_on'
            .' FROM transaction_transactions t'
            .' WHERE t.workspace_id = :workspace_id AND t.state IN (\'BOOKED\', \'PENDING\') AND t.nature IN (\'EXPENSE\', \'INCOME\', \'FEE\')'
            .' AND t.booked_on >= :since'.sprintf(self::MATCH, 't')
            // The fee of a transfer is written with it and cannot be entered on its own again.
            .' AND NOT EXISTS (SELECT 1 FROM transaction_transfers x WHERE x.workspace_id = :workspace_id AND x.fee_transaction_id = t.id)'
            .' ORDER BY t.booked_on DESC, t.created_at DESC, t.id DESC LIMIT :scan',
            self::bindings($workspace, $q, $since),
            ['scan' => ParameterType::INTEGER],
        );

        return array_map(static fn (array $row): SuggestionCandidate => new SuggestionCandidate(
            id: DbalValue::text($row['id'] ?? null),
            label: DbalValue::text($row['label'] ?? null),
            nature: DbalValue::text($row['nature'] ?? null),
            accountId: DbalValue::text($row['account_id'] ?? null),
            counterparty: DbalValue::nullableText($row['counterparty'] ?? null),
            amount: TransactionRow::decimal($row['amount_value'] ?? null, $row['amount_scale'] ?? null),
            assetCode: DbalValue::text($row['asset_code'] ?? null),
            bookedOn: DbalValue::text($row['booked_on'] ?? null),
        ), $rows);
    }

    public function transfers(WorkspaceScope $workspace, string $q, \DateTimeImmutable $since): array
    {
        $rows = $this->connection->fetchAllAssociative(
            'SELECT t.id, '.sprintf(self::LABEL, 't', 't').' AS label, t.nature, t.account_id, t.asset_code, t.amount_value, t.amount_scale, t.booked_on,'
            .' g.account_id AS target_account_id, g.asset_code AS target_asset_code, g.amount_value AS target_amount_value, g.amount_scale AS target_amount_scale'
            .' FROM transaction_transfers x'
            .' JOIN transaction_transactions t ON t.workspace_id = :workspace_id AND t.id = x.source_transaction_id'
            .' JOIN transaction_transactions g ON g.workspace_id = :workspace_id AND g.id = x.target_transaction_id'
            .' WHERE x.workspace_id = :workspace_id AND x.voided_at IS NULL AND t.state IN (\'BOOKED\', \'PENDING\')'
            .' AND t.booked_on >= :since'.sprintf(self::MATCH, 't')
            .' ORDER BY t.booked_on DESC, t.created_at DESC, t.id DESC LIMIT :scan',
            self::bindings($workspace, $q, $since),
            ['scan' => ParameterType::INTEGER],
        );

        return array_map(static fn (array $row): SuggestionCandidate => new SuggestionCandidate(
            id: DbalValue::text($row['id'] ?? null),
            label: DbalValue::text($row['label'] ?? null),
            nature: DbalValue::text($row['nature'] ?? null),
            accountId: DbalValue::text($row['account_id'] ?? null),
            counterparty: null,
            amount: TransactionRow::decimal($row['amount_value'] ?? null, $row['amount_scale'] ?? null),
            assetCode: DbalValue::text($row['asset_code'] ?? null),
            bookedOn: DbalValue::text($row['booked_on'] ?? null),
            targetAccountId: DbalValue::text($row['target_account_id'] ?? null),
            targetAmount: TransactionRow::decimal($row['target_amount_value'] ?? null, $row['target_amount_scale'] ?? null),
            targetAssetCode: DbalValue::text($row['target_asset_code'] ?? null),
        ), $rows);
    }

    public function splitCategories(WorkspaceScope $workspace, array $transactionIds): array
    {
        if ([] === $transactionIds) {
            return [];
        }
        $rows = $this->connection->fetchAllAssociative(
            'SELECT s.transaction_id, s.category_id FROM transaction_splits s'
            .' WHERE s.workspace_id = :workspace_id AND s.transaction_id IN (:ids) ORDER BY s.position',
            ['workspace_id' => $workspace->id, 'ids' => $transactionIds],
            ['ids' => ArrayParameterType::STRING],
        );
        $categories = [];
        foreach ($rows as $row) {
            $categories[DbalValue::text($row['transaction_id'] ?? null)][] = DbalValue::text($row['category_id'] ?? null);
        }

        return $categories;
    }

    /** @return array<string, mixed> */
    private static function bindings(WorkspaceScope $workspace, string $q, \DateTimeImmutable $since): array
    {
        // Simultaneous strtr: the backslash the escape introduces is never re-escaped by the % or _ that follows.
        $escaped = strtr(mb_strtolower($q, 'UTF-8'), ['\\' => '\\\\', '%' => '\\%', '_' => '\\_']);

        return [
            'workspace_id' => $workspace->id,
            'since' => $since->format('Y-m-d'),
            'prefix' => $escaped.'%',
            'word' => '% '.$escaped.'%',
            'scan' => LabelSuggestionReader::SCAN_LIMIT,
        ];
    }
}
