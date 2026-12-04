<?php

declare(strict_types=1);

namespace App\Module\Budget\Application\Goals;

use App\Module\Accounts\Domain\CalendarMonth;
use App\Module\Budget\Domain\Goals\Goal;
use App\Module\Budget\Domain\Goals\GoalEvaluationRules;
use App\Module\Budget\Domain\Goals\GoalMetric;
use App\Module\Budget\Domain\Goals\GoalReason;
use App\Module\Budget\Domain\Goals\GoalValueType;
use App\Module\Budget\Domain\Goals\GoalVersion;
use App\Module\Budget\Domain\Goals\GoalVersionResolver;
use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\ExactDecimal;
use App\Module\Reporting\Application\AnnualMonth;
use App\Module\Reporting\Application\Facade\ReportFigureKey;
use App\Module\Reporting\Application\Facade\ReportFigureSeries;
use App\Module\Reporting\Domain\Aggregation\AggregateReason;
use App\Module\Reporting\Domain\Aggregation\IncompleteMonths;
use App\Module\Reporting\Domain\Aggregation\MonthState;
use App\Module\Reporting\Domain\Aggregation\MonthValue;
use App\Module\Reporting\Domain\Aggregation\ReportAggregator;

/**
 * The evaluation row of one goal for one month or one year, shared by the range read and the
 * single-goal read so both return the same figures for the same goal and period.
 */
final readonly class EvaluateGoalPeriod
{
    private GoalEvaluationItems $items;

    public function __construct(
        private GoalMetricReader $metrics,
        ResolveGoalScope $scope,
        private ?EvaluateStockGoal $stocks = null,
        private ResolveGoalTarget $targets = new ResolveGoalTarget(),
    ) {
        $this->items = new GoalEvaluationItems($scope);
    }

    /** @param list<string> $overrides */
    public function month(EvaluationContext $context, Goal $goal, array $overrides, CalendarMonth $month): ?GoalEvaluationView
    {
        $version = GoalVersionResolver::forMonth($this->versionsOf($context, $goal), $month);
        if (null === $version) {
            return null;
        }
        if ($goal->metric->isStock()) {
            return ($this->stocks ?? throw new \LogicException('Stock evaluation reader is required.'))($context, $goal, $version, $overrides, $month->firstDay(), $month->firstDay()->modify('last day of this month'));
        }
        $item = $context->inputs->months[$month->key()] ?? new AnnualMonth($month, MonthState::NO_DATA, false, false, null);
        $figure = $this->monthFigure($context, $goal, $item);
        $target = $this->targets->forMonth($version, $item, $month, $context);
        $complete = MonthState::COMPLETE === $item->state;

        return $this->items->build($context, $goal, $version, $overrides, $target, $figure['value'], $figure['reason'], $complete, null, $goal->assetCode->toString());
    }

    /** @param list<string> $overrides */
    public function year(EvaluationContext $context, Goal $goal, array $overrides, int $year): ?GoalEvaluationView
    {
        $versions = $this->versionsOf($context, $goal);
        $version = GoalVersionResolver::forMonth($versions, $year < $context->today->year ? new CalendarMonth($year, 12) : $context->today);
        if (null === $version) {
            return null;
        }
        if ($goal->metric->isStock()) {
            return ($this->stocks ?? throw new \LogicException('Stock evaluation reader is required.'))($context, $goal, $version, $overrides, new \DateTimeImmutable($year.'-01-01'), new \DateTimeImmutable($year.'-12-31'));
        }
        $included = $year < $context->today->year ? 12 : $context->today->month;
        $months = [];
        for ($index = 1; $index <= 12; ++$index) {
            $month = new CalendarMonth($year, $index);
            if ($index <= $included) {
                $months[] = $context->inputs->months[$month->key()] ?? new AnnualMonth($month, MonthState::NO_DATA, false, false, null);
            }
        }
        $complete = 12 === $included && [] === array_filter($months, static fn (AnnualMonth $month): bool => MonthState::COMPLETE !== $month->state);
        $achieved = $this->yearFigure($context, $goal, $months);
        $yearIncome = null;
        if (GoalValueType::INCOME_SHARE === $version->valueType || GoalValueType::ROLLING_INCOME_SHARE === $version->valueType) {
            $yearIncome = ReportFigureSeries::aggregate(ReportFigureKey::cashIncome(), $months, IncompleteMonths::INCLUDE)->total?->toString();
        }
        $target = $this->targets->forYear($version, $yearIncome);
        $pace = null;
        $schedule = $version->schedule;
        if (GoalValueType::AMOUNT === $version->valueType && null !== $schedule && null !== $achieved['value']) {
            $expected = '0';
            foreach (array_slice($schedule->parts, 0, $included) as $part) {
                $expected = ExactDecimal::addForResponse($expected, $part->toString());
            }
            $pace = ['expected' => $expected, 'status' => GoalEvaluationRules::pace($goal->direction(), $achieved['value'], $expected)];
        }

        return $this->items->build($context, $goal, $version, $overrides, $target, $achieved['value'], $achieved['reason'], $complete, $pace, $goal->assetCode->toString());
    }

    /** @return array{value: ?string, reason: ?GoalReason} */
    private function monthFigure(EvaluationContext $context, Goal $goal, AnnualMonth $month): array
    {
        $metric = $this->metrics->metric($goal, $month, $context->categoryIds($this->metrics, $goal), $context->inputs);

        return [
            'value' => $metric['value']?->toString(),
            'reason' => null === $metric['value'] ? ($metric['reason'] ?? GoalReason::NO_DATA)->forEvaluation() : null,
        ];
    }

    /**
     * The year aggregate of the reports: flows summed, rates recomputed from summed numerator and denominator.
     *
     * @param list<AnnualMonth> $months
     *
     * @return array{value: ?string, reason: ?GoalReason}
     */
    private function yearFigure(EvaluationContext $context, Goal $goal, array $months): array
    {
        if (in_array($goal->metric, [GoalMetric::TOTAL_INCOME, GoalMetric::TOTAL_SPENDING], true)) {
            if ([] === array_filter($months, static fn (AnnualMonth $month): bool => true === $month->hasTransactions())) {
                return ['value' => null, 'reason' => GoalReason::NO_DATA];
            }
            $key = GoalMetric::TOTAL_INCOME === $goal->metric ? ReportFigureKey::cashIncome() : ReportFigureKey::budgetExpenses();
            $aggregate = ReportFigureSeries::aggregate($key, $months, IncompleteMonths::INCLUDE);
        } elseif ($goal->metric->isRate()) {
            $key = GoalMetric::SAVINGS_RATE === $goal->metric ? ReportFigureKey::cashSavingsRate() : ReportFigureKey::netSavingsRate();
            $aggregate = ReportFigureSeries::aggregate($key, $months, IncompleteMonths::INCLUDE);
        } else {
            $values = [];
            foreach ($months as $month) {
                $figure = $this->monthFigure($context, $goal, $month);
                $values[] = new MonthValue($month->month, $month->state, null === $figure['value'] ? null : DecimalValue::fromString($figure['value']), null === $figure['value'] ? null : $goal->assetCode, $figure['reason']?->value, $month->policyVersion());
            }
            $aggregate = ReportAggregator::flow($values, IncompleteMonths::INCLUDE);
        }
        if (null !== $aggregate->total) {
            return ['value' => $aggregate->total->toString(), 'reason' => null];
        }

        return ['value' => null, 'reason' => match ($aggregate->totalReason) {
            AggregateReason::MIXED_ASSETS => GoalReason::MIXED_ASSETS,
            AggregateReason::ZERO_DENOMINATOR => GoalReason::ZERO_CASH_INCOME,
            default => GoalReason::NO_DATA,
        }];
    }

    /** @return list<GoalVersion> */
    private function versionsOf(EvaluationContext $context, Goal $goal): array
    {
        return $context->versions[$goal->id] ?? [];
    }
}
