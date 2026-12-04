<?php

declare(strict_types=1);

namespace App\Module\Budget\Application\Goals;

use App\Module\Accounts\Domain\CalendarMonth;
use App\Module\Accounts\Domain\InvalidCalendarMonth;
use App\Module\Budget\Domain\Goals\Goal;
use App\Module\Budget\Domain\Goals\GoalPeriodicity;
use App\Module\Budget\Domain\Goals\GoalPrecedence;
use App\Module\Budget\Domain\Goals\GoalRepository;
use App\Module\Budget\Domain\Goals\GoalVersionRepository;
use App\Module\Foundation\Application\CallerWorkspace;
use App\Module\Foundation\Application\WorkspaceCalendar;

/**
 * Which goal applies to every month (or year) of a range, its target, the achieved value, the
 * gap and the status. The months are loaded once and evaluated in memory; open months can include
 * planned transactions, while closed months use their reporting snapshot.
 */
final readonly class ListGoalEvaluations
{
    public const int MAX_MONTHS = 120;
    /** Calendar years a YEAR-only range may touch: one row per year stays cheap, unlike 360 month rows. */
    public const int MAX_YEARS = 30;
    /** Bounds the goals read for a range; it counts ended goals still covering the range, not only the 100 current ones. */
    public const int MAX_GOALS = 500;

    private EvaluateGoalPeriod $evaluator;

    public function __construct(
        private CallerWorkspace $caller,
        private GoalRepository $goals,
        private GoalVersionRepository $versions,
        private GoalMetricReader $metrics,
        ResolveGoalScope $scope,
        private WorkspaceCalendar $calendar,
        ?EvaluateStockGoal $stocks = null,
        ResolveGoalTarget $targets = new ResolveGoalTarget(),
    ) {
        $this->evaluator = new EvaluateGoalPeriod($metrics, $scope, $stocks, $targets);
    }

    public function __invoke(string $from, string $to, GoalEvaluationGranularity $granularity = GoalEvaluationGranularity::BOTH, bool $includeUpcoming = false): GoalEvaluationsView
    {
        try {
            $first = CalendarMonth::fromString($from);
            $last = CalendarMonth::fromString($to);
        } catch (InvalidCalendarMonth) {
            throw new GoalInputError('invalid_goal_query', 'An evaluation range is written YYYY-MM.');
        }
        $span = self::ordinal($last) - self::ordinal($first) + 1;
        if ($span < 1) {
            throw new GoalInputError('invalid_goal_query', 'An evaluation range ends after it starts.');
        }
        if ($granularity->months() && $span > self::MAX_MONTHS) {
            throw new GoalInputError('invalid_goal_query', sprintf('An evaluation range covers from 1 to %d months.', self::MAX_MONTHS));
        }
        if (!$granularity->months() && $last->year - $first->year + 1 > self::MAX_YEARS) {
            throw new GoalInputError('invalid_goal_query', sprintf('A yearly evaluation range covers from 1 to %d years.', self::MAX_YEARS));
        }
        $today = CalendarMonth::containing($this->calendar->today());
        $end = self::ordinal($last) > self::ordinal($today) ? $today : $last;
        $workspace = $this->caller->resolve();
        if (self::ordinal($first) > self::ordinal($today)) {
            return new GoalEvaluationsView([], []);
        }

        $goals = $this->goals->covering($workspace, $first->year.'-01', $end->key(), self::MAX_GOALS + 1);
        if (count($goals) > self::MAX_GOALS) {
            throw new GoalInputError('invalid_goal_query', 'Too many goals cover this range.');
        }
        $monthly = $granularity->months() ? array_values(array_filter($goals, static fn (Goal $goal): bool => GoalPeriodicity::MONTHLY === $goal->periodicity)) : [];
        $yearly = $granularity->years() ? array_values(array_filter($goals, static fn (Goal $goal): bool => GoalPeriodicity::YEARLY === $goal->periodicity)) : [];
        $inputs = $this->metrics->inputsBetween($workspace, [] === $yearly ? $first : new CalendarMonth($first->year, 1), $end, [...$monthly, ...$yearly], $includeUpcoming);
        $context = new EvaluationContext($today, $inputs);
        $context->versions = $this->versions->listByGoals($workspace, array_map(static fn (Goal $goal): string => $goal->id, $goals));

        $months = [];
        for ($ordinal = self::ordinal($first); $granularity->months() && $ordinal <= self::ordinal($end); ++$ordinal) {
            $month = new CalendarMonth(intdiv($ordinal - 1, 12), ($ordinal - 1) % 12 + 1);
            $items = [];
            foreach (GoalPrecedence::winners($monthly, $month->key()) as $winner) {
                $item = $this->evaluator->month($context, $winner['goal'], $winner['overrides'], $month);
                if (null !== $item) {
                    $items[] = $item;
                }
            }
            $months[] = new GoalPeriodEvaluationView($month->key(), $items);
        }
        $years = [];
        for ($year = $first->year; $granularity->years() && $year <= $end->year; ++$year) {
            $items = [];
            foreach (GoalPrecedence::winners($yearly, (string) $year) as $winner) {
                $item = $this->evaluator->year($context, $winner['goal'], $winner['overrides'], $year);
                if (null !== $item) {
                    $items[] = $item;
                }
            }
            $years[] = new GoalPeriodEvaluationView((string) $year, $items);
        }

        return new GoalEvaluationsView($months, $years);
    }

    private static function ordinal(CalendarMonth $month): int
    {
        return $month->year * 12 + $month->month;
    }
}
