<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

use App\Module\Accounts\Domain\CalendarMonth;
use App\Module\Categories\Application\BudgetCategoryFact;
use App\Module\Categories\Application\BudgetCategoryScopeTooLarge;
use App\Module\Categories\Application\ReadBudgetCategoryFacts;
use App\Module\Categories\Domain\AnalyticAxis;
use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\ExactDecimal;
use App\Module\Foundation\Domain\WorkspaceScope;
use App\Module\Reporting\Domain\MonthlyFlowCategory;
use App\Module\Reporting\Domain\MonthlyLedgerCalculator;
use App\Module\Reporting\Domain\MonthlyLedgerEntry;
use App\Module\Transactions\Application\MonthlyTransactionScopeTooLarge;
use App\Module\Transactions\Application\ReadMonthlyTransactionFacts;

/**
 * The booked scope of one or several months summed per category, with the rules of the monthly
 * ledger: the shared input of the monthly and the period flows.
 */
final readonly class ReadFlowFacts
{
    public function __construct(
        private ReadMonthlyTransactionFacts $transactions,
        private ReadBudgetCategoryFacts $categories,
        private ReadFlowTransfers $savingsTransfers,
    ) {
    }

    /** @param list<CalendarMonth> $months */
    public function __invoke(WorkspaceScope $workspace, array $months, ?AnalyticAxis $axis, bool $includeUpcoming = false): FlowFacts
    {
        $direct = [];
        $assets = [];
        $mixed = false;
        $booked = 0;
        $pending = 0;
        $upcoming = 0;
        $uncategorized = null;
        try {
            $categories = ($this->categories)($workspace);
            // One month at a time: a long period holds no more rows in memory than its busiest month.
            foreach ($months as $month) {
                $transactions = ($this->transactions)($workspace, $month, $includeUpcoming);
                $rows = $transactions->bookedWithUpcoming();
                $booked += count($rows);
                $pending += $transactions->pendingCount;
                $upcoming += count($transactions->upcoming);
                $ledger = MonthlyLedgerFacts::entries($rows);
                $entries = self::entriesByCategory($ledger);
                // Unsplit spending carries no analytic axis: an axis view leaves it out, as the categories are.
                $unsplit = null === $axis ? MonthlyLedgerCalculator::total(MonthlyLedgerCalculator::uncategorizedSources($ledger), true) : null;
                if (null !== $unsplit) {
                    $mixed = $mixed || 'MIXED_ASSETS' === $unsplit->reason;
                    if (null !== $unsplit->asset) {
                        $assets[$unsplit->asset->toString()] = $unsplit->asset;
                    }
                    if (null !== $unsplit->value) {
                        $uncategorized = ExactDecimal::add($uncategorized ?? DecimalValue::zero(), $unsplit->value);
                    }
                }
                foreach ($categories as $category) {
                    if (!isset($entries[$category->id]) || !self::drawn($category)) {
                        continue;
                    }
                    $expense = 'EXPENSE' === $category->type;
                    $total = MonthlyLedgerCalculator::total(
                        MonthlyLedgerCalculator::categorySources($entries[$category->id], $category->type, $category->id, $expense ? $axis?->value : null),
                        $expense,
                    );
                    $mixed = $mixed || 'MIXED_ASSETS' === $total->reason;
                    if (null !== $total->asset) {
                        $assets[$total->asset->toString()] = $total->asset;
                    }
                    if (null !== $total->value) {
                        $direct[$category->id] = ExactDecimal::add($direct[$category->id] ?? DecimalValue::zero(), $total->value);
                    }
                }
            }
        } catch (MonthlyTransactionScopeTooLarge|BudgetCategoryScopeTooLarge $exception) {
            throw new MonthlyProjectionScopeTooLarge('The money flow scope exceeds its bounds.', previous: $exception);
        }

        $flows = ['INCOME' => [], 'EXPENSE' => []];
        foreach ($categories as $category) {
            if (isset($flows[$category->type])) {
                $flows[$category->type][] = new MonthlyFlowCategory($category->id, $category->parentId, $category->label, $category->color, $direct[$category->id] ?? null);
            }
        }
        $mixed = $mixed || count($assets) > 1;
        $asset = 1 === count($assets) ? array_values($assets)[0] : null;
        $transfers = [];
        if ([] !== $months && !$mixed) {
            [$transfers, $transferAsset] = ($this->savingsTransfers)($workspace, $months);
            // A transfer in another asset than the flow cannot split its savings.
            if (null !== $transferAsset && (null === $asset || !$asset->equals($transferAsset))) {
                $transfers = [];
            }
        }

        return new FlowFacts($flows['INCOME'], $flows['EXPENSE'], $asset, $mixed, $booked, $pending, $upcoming, $uncategorized, $transfers);
    }

    /** Expense categories follow their budget flag exactly as the budget figures do. */
    private static function drawn(BudgetCategoryFact $category): bool
    {
        return 'INCOME' === $category->type || ('EXPENSE' === $category->type && $category->budgetIncluded);
    }

    /**
     * @param list<MonthlyLedgerEntry> $entries
     *
     * @return array<string, list<MonthlyLedgerEntry>> the entries holding a split of each category
     */
    private static function entriesByCategory(array $entries): array
    {
        $byCategory = [];
        foreach ($entries as $entry) {
            foreach ($entry->splits as $split) {
                $byCategory[$split->categoryId][$entry->id] = $entry;
            }
        }

        return array_map(array_values(...), $byCategory);
    }
}
