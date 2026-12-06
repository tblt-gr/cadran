<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

use App\Module\Accounts\Domain\CalendarMonth;
use App\Module\Foundation\Application\CallerWorkspace;
use App\Module\Foundation\Application\WorkspaceCalendar;
use App\Module\Foundation\Domain\WorkspaceScope;
use App\Module\Reporting\Domain\Aggregation\AggregateReason;
use App\Module\Reporting\Domain\Aggregation\AggregationPopulation;
use App\Module\Reporting\Domain\Aggregation\AggregationPopulationTooLarge;
use App\Module\Reporting\Domain\Aggregation\IncompleteMonths;
use App\Module\Reporting\Domain\Aggregation\MonthState;
use App\Module\Reporting\Domain\Aggregation\MonthValue;
use App\Module\Reporting\Domain\Aggregation\ReportAggregator;
use App\Module\Reporting\Domain\PeriodFlowMode;

/**
 * Reads a range of months as one flow, over the month populations of the report aggregates: the
 * total sums the complete and running months; the monthly average divides the sum of the counted
 * months by their number, the running month left out when `incompleteMonths` is `exclude`.
 */
final readonly class ReadPeriodFlows
{
    private const string NO_MOVEMENTS = 'NO_MOVEMENTS';

    public function __construct(
        private CallerWorkspace $caller,
        private WorkspaceCalendar $calendar,
        private ReadFirstDataMonth $firstDataMonth,
        private ReadAnnualPreferences $preferences,
        private ResolveMetricPolicy $policies,
        private ReadFlowFacts $facts,
    ) {
    }

    public function __invoke(PeriodFlowQuery $query): PeriodFlowView
    {
        $workspace = $this->caller->resolve();
        $incomplete = $query->incompleteMonths ?? $this->preferences->stored()->incompleteMonths;
        [$months, $excluded] = $this->population($workspace, $query, $incomplete);
        $facts = ($this->facts)($workspace, $months, $query->axis);

        $reason = match (true) {
            [] === $months => AggregateReason::EMPTY_POPULATION->value,
            $this->mixesPolicies($workspace, $months) => AggregateReason::MIXED_METRIC_POLICIES->value,
            $facts->mixed => AggregateReason::MIXED_ASSETS->value,
            default => null,
        };
        $average = PeriodFlowMode::MONTHLY_AVERAGE === $query->mode;
        $graph = null === $reason ? $facts->graph($average ? count($months) : null) : null;
        $asset = null === $graph || [] === $graph->nodes ? null : $facts->asset;
        $figureReason = $reason ?? self::NO_MOVEMENTS;

        return new PeriodFlowView(
            $query->from->key(),
            $query->to->key(),
            $query->mode->value,
            $incomplete->value,
            $query->axis?->value,
            count($months),
            $excluded,
            match (true) {
                $facts->pendingCount > 0 => 'PENDING',
                0 === $facts->bookedCount => 'EMPTY',
                default => 'COMPLETE',
            },
            null === $reason || AggregateReason::EMPTY_POPULATION->value === $reason ? 'CURRENT' : 'MISSING',
            $facts->pendingCount,
            $graph->nodes ?? [],
            $graph->links ?? [],
            $graph->merged ?? [],
            FlowFacts::figures($graph?->income, $graph?->expenses, $asset, $figureReason),
            $average ? FlowFacts::figures($graph?->periodIncome, $graph?->periodExpenses, $asset, $figureReason) : null,
            $graph->savingsTransfersExceed ?? false,
        );
    }

    /** @return array{list<CalendarMonth>, list<PeriodFlowExcludedMonth>} the counted months and the others */
    private function population(WorkspaceScope $workspace, PeriodFlowQuery $query, IncompleteMonths $incomplete): array
    {
        $first = ($this->firstDataMonth)($workspace);
        try {
            $states = ReportAggregator::monthStates(
                $query->from,
                $query->to,
                null === $first ? null : CalendarMonth::fromString($first),
                $this->calendar->today(),
            );
        } catch (AggregationPopulationTooLarge $exception) {
            throw new MonthlyProjectionScopeTooLarge('A period flow reads a bounded number of months.', previous: $exception);
        }
        $population = AggregationPopulation::of(
            array_map(static fn (string $key, MonthState $state): MonthValue => new MonthValue(CalendarMonth::fromString($key), $state, null), array_keys($states), array_values($states)),
            $incomplete,
        );
        $counted = [];
        foreach (PeriodFlowMode::TOTAL === $query->mode ? $population->totals : $population->statistics as $value) {
            $counted[$value->month->key()] = $value->month;
        }
        $excluded = [];
        foreach ($states as $key => $state) {
            if (!isset($counted[$key])) {
                $excluded[] = new PeriodFlowExcludedMonth($key, $state->value);
            }
        }

        return [array_values($counted), $excluded];
    }

    /** @param list<CalendarMonth> $months not empty */
    private function mixesPolicies(WorkspaceScope $workspace, array $months): bool
    {
        $versions = [];
        foreach ($this->policies->forMonths($workspace, $months) as $policy) {
            $versions[$policy->version] = true;
        }

        return count($versions) > 1;
    }
}
