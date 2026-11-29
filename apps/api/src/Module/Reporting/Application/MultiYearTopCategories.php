<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

use App\Module\Reporting\Domain\Aggregation\AggregationPopulation;
use App\Module\Reporting\Domain\Aggregation\IncompleteMonths;

/**
 * The annual top-categories chart over every month of a range. The whole is the range total of the
 * budget expenses, so a range that cannot be summed gives its reason instead of a partial total.
 */
final readonly class MultiYearTopCategories
{
    /** @param array<int, ComputedAnnualYear> $computedByYear */
    public function __invoke(array $computedByYear, int $from, int $to, IncompleteMonths $incomplete): MultiYearTopCategoriesView
    {
        $months = [];
        for ($year = $from; $year <= $to; ++$year) {
            array_push($months, ...$computedByYear[$year]->months);
        }
        $catalogue = $computedByYear[$to]->catalogue;
        $column = $catalogue->column('budgetExpenses') ?? throw new \LogicException('The budget expenses column is fixed.');
        $whole = MultiYearDetailedPeriods::detailedAmount($column, $months, $incomplete);
        $asset = AggregationPopulation::of(AnnualColumnSeries::values($column->id, $column->known, $months), $incomplete)->asset();

        return new MultiYearTopCategoriesView(
            AnnualCharts::rankedCategories($months, $catalogue, $whole->total, $asset?->toString(), $whole->totalReason),
            $whole->quality,
        );
    }
}
