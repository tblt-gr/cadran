<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

use App\Module\Categories\Application\BudgetCategoryFact;
use App\Module\Categories\Application\BudgetCategoryScopeTooLarge;
use App\Module\Categories\Application\ReadBudgetCategoryFacts;
use App\Module\Foundation\Application\CallerWorkspace;
use App\Module\Foundation\Domain\AssetCode;
use App\Module\Foundation\Domain\ExactDecimal;
use App\Module\Reporting\Domain\MonthlyFlowBuilder;
use App\Module\Reporting\Domain\MonthlyFlowCategory;
use App\Module\Reporting\Domain\MonthlyFlowGraph;
use App\Module\Reporting\Domain\MonthlyFlowTooLarge;
use App\Module\Reporting\Domain\MonthlyLedgerCalculator;
use App\Module\Reporting\Domain\MonthlyLedgerEntry;
use App\Module\Transactions\Application\MonthlyTransactionScopeTooLarge;
use App\Module\Transactions\Application\ReadMonthlyTransactionFacts;

/** Reads one month as a flow: the same booked scope as the ledger, rolled up through the category tree. */
final readonly class ReadMonthlyFlows
{
    public function __construct(
        private CallerWorkspace $caller,
        private ReadMonthlyTransactionFacts $transactions,
        private ReadBudgetCategoryFacts $categories,
    ) {
    }

    public function __invoke(string $requestedMonth, ?string $requestedAxis, bool $includeUpcoming = false): MonthlyFlowView
    {
        [$month, $axis] = ReadMonthlyLedger::query($requestedMonth, $requestedAxis);
        $workspace = $this->caller->resolve();
        try {
            $transactions = ($this->transactions)($workspace, $month, $includeUpcoming);
            $categories = ($this->categories)($workspace);
        } catch (MonthlyTransactionScopeTooLarge|BudgetCategoryScopeTooLarge $exception) {
            throw new MonthlyProjectionScopeTooLarge('The monthly flow scope exceeds its bounds.', previous: $exception);
        }

        $entries = MonthlyLedgerFacts::entries($transactions->bookedWithUpcoming());
        $assets = [];
        $mixed = false;
        $income = self::flowCategories($categories, $entries, 'INCOME', null, $assets, $mixed);
        $expenses = self::flowCategories($categories, $entries, 'EXPENSE', $axis?->value, $assets, $mixed);
        $state = match (true) {
            $transactions->pendingCount > 0 => 'PENDING',
            [] === $transactions->bookedWithUpcoming() => 'EMPTY',
            default => 'COMPLETE',
        };
        $asset = 1 === count($assets) ? array_values($assets)[0] : null;
        try {
            $graph = $mixed || count($assets) > 1 ? null : MonthlyFlowBuilder::build($income, $expenses);
        } catch (MonthlyFlowTooLarge $exception) {
            throw new MonthlyProjectionScopeTooLarge('The monthly flow exceeds its node or depth bound.', previous: $exception);
        }
        $calculable = null !== $graph && null !== $asset && [] !== $graph->nodes;
        $reason = null === $graph ? 'MIXED_ASSETS' : 'NO_MOVEMENTS';

        return new MonthlyFlowView(
            $month->key(),
            $month->firstDay()->format('Y-m-d'),
            $month->lastDay()->format('Y-m-d'),
            $axis?->value,
            $state,
            null === $graph ? 'MISSING' : 'CURRENT',
            $transactions->pendingCount,
            $includeUpcoming,
            count($transactions->upcoming),
            $graph->nodes ?? [],
            $graph->links ?? [],
            $graph->merged ?? [],
            ...self::totals($graph, $calculable ? $asset : null, $reason),
        );
    }

    /** @return array{MonthlyMetricView, MonthlyMetricView, MonthlyMetricView} */
    private static function totals(?MonthlyFlowGraph $graph, ?AssetCode $asset, string $reason): array
    {
        if (null === $graph || null === $asset) {
            $missing = new MonthlyMetricView(null, null, $reason);

            return [$missing, $missing, $missing];
        }
        $code = $asset->toString();

        return [
            new MonthlyMetricView($graph->income->toString(), $code, null),
            new MonthlyMetricView($graph->expenses->toString(), $code, null),
            new MonthlyMetricView(ExactDecimal::subtract($graph->income, $graph->expenses)->toString(), $code, null),
        ];
    }

    /**
     * Expense categories follow their budget flag exactly as the budget figures do.
     *
     * @param list<BudgetCategoryFact> $categories
     * @param list<MonthlyLedgerEntry> $entries
     * @param array<string, AssetCode> $assets
     *
     * @return list<MonthlyFlowCategory>
     */
    private static function flowCategories(array $categories, array $entries, string $type, ?string $axis, array &$assets, bool &$mixed): array
    {
        $flows = [];
        foreach ($categories as $category) {
            if ($category->type !== $type) {
                continue;
            }
            $direct = null;
            if ('INCOME' === $type || $category->budgetIncluded) {
                $total = MonthlyLedgerCalculator::total(
                    MonthlyLedgerCalculator::categorySources($entries, $type, $category->id, $axis),
                    'EXPENSE' === $type,
                );
                if ('MIXED_ASSETS' === $total->reason) {
                    $mixed = true;
                }
                if (null !== $total->asset) {
                    $assets[$total->asset->toString()] = $total->asset;
                }
                $direct = $total->value;
            }
            $flows[] = new MonthlyFlowCategory($category->id, $category->parentId, $category->label, $category->color, $direct);
        }

        return $flows;
    }
}
