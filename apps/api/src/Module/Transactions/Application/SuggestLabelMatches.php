<?php

declare(strict_types=1);

namespace App\Module\Transactions\Application;

use App\Module\Accounts\Domain\AccountRepository;
use App\Module\Categories\Domain\CategoryReplacementKind;
use App\Module\Categories\Domain\CategoryReplacementRepository;
use App\Module\Categories\Domain\CategoryRepository;
use App\Module\Categories\Domain\CategoryType;
use App\Module\Foundation\Application\CallerWorkspace;
use App\Module\Foundation\Application\WorkspaceAccessDenied;
use App\Module\Foundation\Application\WorkspaceCalendar;
use App\Module\Foundation\Domain\BoundedText;
use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\ExactDecimal;
use App\Module\Foundation\Domain\WorkspaceScope;

/**
 * The previous entries whose label has a word starting with what the owner is typing, one per
 * label, so a form can offer to repeat them. Deterministic and bounded: a scan of the most recent
 * matching rows of the caller's workspace, no learning and nothing written.
 */
final readonly class SuggestLabelMatches
{
    public const int MIN_LENGTH = 2;
    public const int MAX_LENGTH = 100;
    public const int MAX_LIMIT = 10;
    public const int DEFAULT_LIMIT = 5;
    private const int HISTORY_DAYS = 730;
    private const int RANKING_DAYS = 365;
    private const int VARIATION_OCCURRENCES = 3;

    public function __construct(
        private CallerWorkspace $caller,
        private LabelSuggestionReader $reader,
        private AccountRepository $accounts,
        private CategoryRepository $categories,
        private CategoryReplacementRepository $replacements,
        private WorkspaceCalendar $calendar,
    ) {
    }

    /**
     * @return list<TransactionSuggestionView|TransferSuggestionView>
     *
     * @throws WorkspaceAccessDenied
     * @throws InvalidSuggestionQuery
     */
    public function __invoke(string $q, SuggestionKind $kind, int $limit): array
    {
        $q = trim($q);
        // An unreadable encoding or a control character would only fail later, in the database.
        if (!mb_check_encoding($q, 'UTF-8') || BoundedText::hasControlCharacters($q)
            || !BoundedText::isValid($q, self::MIN_LENGTH, self::MAX_LENGTH) || $limit < 1 || $limit > self::MAX_LIMIT) {
            throw new InvalidSuggestionQuery('The suggestion query is out of bounds.');
        }

        $workspace = $this->caller->resolve();
        $today = $this->calendar->today();
        $since = $today->modify(sprintf('-%d days', self::HISTORY_DAYS));
        $candidates = SuggestionKind::TRANSFER === $kind
            ? $this->reader->transfers($workspace, $q, $since)
            : $this->reader->transactions($workspace, $q, $since);

        $groups = self::ranked(self::grouped($candidates), $today->modify(sprintf('-%d days', self::RANKING_DAYS))->format('Y-m-d'));
        $groups = array_slice($groups, 0, $limit);
        if (SuggestionKind::TRANSFER === $kind) {
            return array_map(fn (array $group): TransferSuggestionView => $this->transfer($workspace, $group), $groups);
        }

        $splits = $this->reader->splitCategories($workspace, array_map(static fn (array $group): string => $group[0]->id, $groups));

        return array_map(fn (array $group): TransactionSuggestionView => $this->transaction($workspace, $group, $splits[$group[0]->id] ?? [], $today), $groups);
    }

    /**
     * @param list<SuggestionCandidate> $candidates newest first
     *
     * @return list<list<SuggestionCandidate>> each group newest first
     */
    private static function grouped(array $candidates): array
    {
        $groups = [];
        foreach ($candidates as $candidate) {
            $groups[mb_strtolower(trim($candidate->label))][] = $candidate;
        }

        return array_values($groups);
    }

    /**
     * @param list<list<SuggestionCandidate>> $groups
     *
     * @return list<list<SuggestionCandidate>>
     */
    private static function ranked(array $groups, string $rankingSince): array
    {
        usort($groups, static fn (array $a, array $b): int => [self::countSince($b, $rankingSince), $b[0]->bookedOn, $a[0]->label]
            <=> [self::countSince($a, $rankingSince), $a[0]->bookedOn, $b[0]->label]);

        return $groups;
    }

    /** @param list<SuggestionCandidate> $group */
    private static function countSince(array $group, string $since): int
    {
        return count(array_filter($group, static fn (SuggestionCandidate $candidate): bool => $candidate->bookedOn >= $since));
    }

    /**
     * @param list<SuggestionCandidate> $group
     * @param list<string>              $splitCategoryIds
     */
    private function transaction(WorkspaceScope $workspace, array $group, array $splitCategoryIds, \DateTimeImmutable $today): TransactionSuggestionView
    {
        $latest = $group[0];
        $category = $this->category($workspace, $latest, $splitCategoryIds, $today);

        return new TransactionSuggestionView(
            label: $latest->label,
            nature: $latest->nature,
            accountId: $this->activeAccount($workspace, $latest->accountId),
            categoryId: $category['id'] ?? null,
            categoryLabel: $category['label'] ?? null,
            categoryColor: $category['color'] ?? null,
            categoryIcon: $category['icon'] ?? null,
            counterparty: $latest->counterparty,
            amount: ['value' => $latest->amount, 'assetCode' => $latest->assetCode],
            amountVariation: self::variation($group, static fn (SuggestionCandidate $c): string => $c->amount),
            occurrences: count($group),
            lastBookedOn: $latest->bookedOn,
        );
    }

    /** @param list<SuggestionCandidate> $group */
    private function transfer(WorkspaceScope $workspace, array $group): TransferSuggestionView
    {
        $latest = $group[0];
        $crossAsset = null !== $latest->targetAssetCode && $latest->targetAssetCode !== $latest->assetCode;

        return new TransferSuggestionView(
            label: $latest->label,
            sourceAccountId: $this->activeAccount($workspace, $latest->accountId),
            targetAccountId: null === $latest->targetAccountId ? null : $this->activeAccount($workspace, $latest->targetAccountId),
            sourceAmount: ['value' => self::absolute($latest->amount), 'assetCode' => $latest->assetCode],
            targetAmount: $crossAsset && null !== $latest->targetAmount
                ? ['value' => self::absolute($latest->targetAmount), 'assetCode' => (string) $latest->targetAssetCode]
                : null,
            amountVariation: self::variation($group, static fn (SuggestionCandidate $c): string => $c->amount),
            occurrences: count($group),
            lastBookedOn: $latest->bookedOn,
        );
    }

    private function activeAccount(WorkspaceScope $workspace, string $accountId): ?string
    {
        $account = $this->accounts->find($workspace, $accountId);

        return null !== $account && null === $account->archivedAt && !$account->isClosed() ? $account->id : null;
    }

    /**
     * Resolved at read time: a merge, or a replacement already in force, is followed to its end;
     * an archived category, one of the wrong type for the sign, or a split gives none.
     *
     * @param list<string> $splitCategoryIds
     *
     * @return array{id: string, label: string, color: ?string, icon: ?string}|null
     */
    private function category(WorkspaceScope $workspace, SuggestionCandidate $latest, array $splitCategoryIds, \DateTimeImmutable $today): ?array
    {
        if (1 !== count($splitCategoryIds)) {
            return null;
        }
        $categoryId = $this->followedCategory($workspace, $splitCategoryIds[0], $today);
        $category = $this->categories->find($workspace, $categoryId);
        $expected = str_starts_with($latest->amount, '-') ? CategoryType::EXPENSE : CategoryType::INCOME;
        if (null === $category || null !== $category->archivedAt || $category->type !== $expected) {
            return null;
        }
        $identity = $this->categories->identitiesByIds($workspace, [$categoryId])[$categoryId] ?? null;
        if (null === $identity) {
            return null;
        }

        return ['id' => $categoryId, 'label' => $identity['label'], 'color' => $identity['color'], 'icon' => $identity['icon']];
    }

    private function followedCategory(WorkspaceScope $workspace, string $categoryId, \DateTimeImmutable $today): string
    {
        $seen = [$categoryId];
        for ($step = 0; $step < CategoryReplacementRepository::MAX_CHAIN_LENGTH; ++$step) {
            $replacement = $this->replacements->findBySource($workspace, $categoryId);
            $inForce = null !== $replacement && (CategoryReplacementKind::MERGE === $replacement->kind
                || (null !== $replacement->effectiveFrom && $replacement->effectiveFrom <= $today));
            if (!$inForce || in_array($replacement->targetCategoryId, $seen, true)) {
                break;
            }
            $categoryId = $replacement->targetCategoryId;
            $seen[] = $categoryId;
        }

        return $categoryId;
    }

    /**
     * The spread of the amounts of the last occurrences, in absolute value, when they differ.
     *
     * @param list<SuggestionCandidate>             $group
     * @param \Closure(SuggestionCandidate): string $amount
     *
     * @return array{min: array{value: string, assetCode: string}, max: array{value: string, assetCode: string}}|null
     */
    private static function variation(array $group, \Closure $amount): ?array
    {
        $asset = $group[0]->assetCode;
        $values = [];
        foreach (array_slice($group, 0, self::VARIATION_OCCURRENCES) as $candidate) {
            if ($candidate->assetCode === $asset) {
                $values[] = self::absolute($amount($candidate));
            }
        }
        if (count($values) < 2) {
            return null;
        }
        $min = $max = $values[0];
        foreach ($values as $value) {
            if (ExactDecimal::compareForResponse($value, $min) < 0) {
                $min = $value;
            }
            if (ExactDecimal::compareForResponse($value, $max) > 0) {
                $max = $value;
            }
        }

        return 0 === ExactDecimal::compareForResponse($min, $max)
            ? null
            : ['min' => ['value' => $min, 'assetCode' => $asset], 'max' => ['value' => $max, 'assetCode' => $asset]];
    }

    private static function absolute(string $amount): string
    {
        return ExactDecimal::absolute(DecimalValue::fromString($amount))->toString();
    }
}
