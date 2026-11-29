<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

use App\Module\Foundation\Domain\ExactDecimal;
use App\Module\Reporting\Domain\Aggregation\Aggregate;
use App\Module\Reporting\Domain\Aggregation\AggregateReason;
use App\Module\Reporting\Domain\Aggregation\ColumnKind;
use App\Module\Reporting\Domain\Aggregation\IncompleteMonths;
use App\Module\Reporting\Domain\Aggregation\MonthState;

/** The two chart datasets that need more than a column of the table. Every figure is an exact backend decimal. */
final class AnnualCharts
{
    public const int TOP_CATEGORIES = 6;
    private const string NO_MOVEMENTS = 'NO_MOVEMENTS';

    /** @param list<AnnualMonth> $months */
    public static function topExpenseCategories(array $months, AnnualCatalogue $catalogue, Aggregate $budgetExpenses): AnnualTopCategoriesView
    {
        return self::rankedCategories(
            $months,
            $catalogue,
            $budgetExpenses->total?->toString(),
            $budgetExpenses->asset?->toString(),
            $budgetExpenses->totalReason?->value,
        );
    }

    /**
     * The largest spending categories of the months and the rest as "other", each with its share of
     * `$total`, which must cover exactly those months. A null total gives no chart and `$reason`.
     * The arithmetic is response-only: a range of years may exceed the storage width.
     *
     * @param list<AnnualMonth> $months
     */
    public static function rankedCategories(array $months, AnnualCatalogue $catalogue, ?string $total, ?string $asset, ?string $reason): AnnualTopCategoriesView
    {
        if (null === $total) {
            return new AnnualTopCategoriesView([], null, $reason, $asset);
        }
        if (ExactDecimal::isZeroForResponse($total)) {
            return new AnnualTopCategoriesView([], null, AggregateReason::ZERO_DENOMINATOR->value, $asset);
        }

        $amounts = [];
        foreach ($months as $month) {
            $figures = $month->figures;
            if (null === $figures) {
                continue;
            }
            foreach ($figures->budgetExpenseCategoryIds as $id) {
                $cell = $figures->cells[MonthFigures::OWN_CATEGORY_PREFIX.$id] ?? null;
                if (null === $cell?->value) {
                    // No cell, or no movement, means nothing was spent; any other reason is a gap.
                    if (null === $cell || self::NO_MOVEMENTS === $cell->reason) {
                        continue;
                    }

                    return new AnnualTopCategoriesView([], null, AggregateReason::MISSING_MONTH_VALUE->value, $asset);
                }
                $amounts[$id] = isset($amounts[$id]) ? ExactDecimal::addForResponse($amounts[$id], $cell->value) : $cell->value;
            }
        }
        $totals = [];
        foreach ($amounts as $id => $sum) {
            if (!ExactDecimal::isZeroForResponse($sum)) {
                $totals[] = [(string) $id, $sum, $catalogue->categoryLabel((string) $id) ?? AnnualCatalogue::UNKNOWN_LABEL, $catalogue->categoryColor((string) $id)];
            }
        }
        usort($totals, static fn (array $a, array $b): int => [ExactDecimal::compareForResponse($b[1], $a[1]), $a[2], $a[0]] <=> [0, $b[2], $b[0]]);

        $items = [];
        foreach (array_slice($totals, 0, self::TOP_CATEGORIES) as [$id, $sum, $label, $color]) {
            $items[] = new AnnualCategoryShareView($id, $label, $color, $sum, ExactDecimal::divideForResponse($sum, $total));
        }
        $rest = array_slice($totals, self::TOP_CATEGORIES);
        $other = [] === $rest ? null : self::other($rest, $total);

        return new AnnualTopCategoriesView($items, $other, null, $asset);
    }

    /** @param list<AnnualMonth> $months */
    public static function allocation(array $months, IncompleteMonths $incomplete, AnnualCatalogue $catalogue): AnnualAllocationView
    {
        $last = null;
        foreach ($months as $month) {
            $counted = null !== $month->figures
                && (MonthState::COMPLETE === $month->state || (MonthState::PROVISIONAL === $month->state && IncompleteMonths::INCLUDE === $incomplete));
            if ($counted) {
                $last = $month;
            }
        }
        if (null === $last?->figures) {
            return new AnnualAllocationView(null, null, [], AggregateReason::EMPTY_POPULATION->value);
        }

        $items = [];
        $asset = null;
        $parents = [];
        foreach ($last->figures->allocation as $item) {
            if (null !== $item->parentId) {
                $parents[$item->parentId] = true;
            }
        }
        foreach ($last->figures->allocation as $item) {
            $asset ??= $item->asset;
            $items[] = new AnnualAllocationItemView(
                $item->groupId,
                $catalogue->groupLabel($item->groupId) ?? AnnualCatalogue::UNKNOWN_LABEL,
                $item->value,
                $item->share,
                null === $item->value ? ($item->reason ?? AnnualColumnSeries::NOT_IN_PROJECTION) : null,
                $item->parentId,
                $item->depth,
                isset($parents[$item->groupId]),
                $item->directValue,
                $item->directShare,
                null === $item->directValue ? ($item->directReason ?? $item->reason ?? AnnualColumnSeries::NOT_IN_PROJECTION) : null,
                $catalogue->groupColor($item->groupId),
            );
        }

        return new AnnualAllocationView($last->figures->netWorthAsOf, $asset, $items, [] === $items ? AggregateReason::EMPTY_POPULATION->value : null);
    }

    /** @param list<AnnualMonth> $months */
    public static function flows(array $months): AnnualFlowsView
    {
        $columns = [];
        foreach (['cashIncome', 'budgetExpenses', 'budgetSurplus'] as $id) {
            $columns[$id] = new AnnualColumn($id, $id, ColumnKind::FLOW, true);
        }
        $points = [];
        foreach ($months as $month) {
            $points[] = new AnnualFlowMonthView(
                $month->month->key(),
                AnnualColumnSeries::cell($columns['cashIncome'], $month),
                AnnualColumnSeries::cell($columns['budgetExpenses'], $month),
                AnnualColumnSeries::cell($columns['budgetSurplus'], $month),
            );
        }

        return new AnnualFlowsView(self::assetOf($months, ['cashIncome', 'budgetExpenses', 'budgetSurplus']), $points);
    }

    /**
     * @param list<AnnualMonth> $months
     * @param list<AnnualMonth> $previous the year before, January to December, or empty
     */
    public static function netWorth(array $months, array $previous = []): AnnualNetWorthView
    {
        $column = new AnnualColumn('endNetWorth', 'endNetWorth', ColumnKind::STOCK, true);
        $points = [];
        foreach ($months as $month) {
            $points[] = new AnnualNetWorthPointView($month->month->key(), AnnualColumnSeries::cell($column, $month));
        }

        // The last month of the year before, as the report already loaded it: no extra query. A month
        // without figures (before the first data month) gives no opening point; one with a null
        // endNetWorth keeps its point and its reason, never a zero.
        $december = [] === $previous ? null : $previous[array_key_last($previous)];
        $opening = null === $december?->figures
            ? null
            : new AnnualNetWorthPointView($december->month->key(), AnnualColumnSeries::cell($column, $december));
        $asset = self::assetOf($months, ['endNetWorth']) ?? (null === $opening ? null : self::assetOf([$december], ['endNetWorth']));

        return new AnnualNetWorthView($asset, $points, $opening);
    }

    /**
     * @param list<AnnualMonth> $months
     * @param list<string>      $ids
     */
    private static function assetOf(array $months, array $ids): ?string
    {
        foreach ($months as $month) {
            foreach ($ids as $id) {
                $asset = $month->figures->cells[$id]->assetCode ?? null;
                if (null !== $asset) {
                    return $asset;
                }
            }
        }

        return null;
    }

    /** @param list<array{string, string, string, ?string}> $rest */
    private static function other(array $rest, string $total): AnnualCategoryShareView
    {
        $sum = '0';
        $items = [];
        foreach ($rest as [$id, $amount, $label, $color]) {
            $sum = ExactDecimal::addForResponse($sum, $amount);
            $items[] = new AnnualCategoryShareView($id, $label, $color, $amount, ExactDecimal::divideForResponse($amount, $total));
        }

        return new AnnualCategoryShareView(null, 'Other', null, $sum, ExactDecimal::divideForResponse($sum, $total), $items);
    }
}
