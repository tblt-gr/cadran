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
 * The evaluation of one goal for one month (monthly goal) or one year (yearly goal): the same
 * figures as its entry of {@see ListGoalEvaluations}, without loading every goal.
 */
final readonly class ReadGoalEvaluation
{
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

    public function __invoke(string $id, ?string $monthKey = null, ?string $yearKey = null, bool $includeUpcoming = false): GoalEvaluationView
    {
        $workspace = $this->caller->resolve();
        $goal = $this->goals->find($workspace, $id) ?? throw new GoalNotFound('This goal does not exist in this workspace.');
        $today = CalendarMonth::containing($this->calendar->today());
        $monthly = GoalPeriodicity::MONTHLY === $goal->periodicity;
        if ($monthly && null !== $yearKey) {
            throw new GoalInputError('invalid_goal_query', 'A monthly goal is evaluated for a month, not a year.');
        }
        if (!$monthly && null !== $monthKey) {
            throw new GoalInputError('invalid_goal_query', 'A yearly goal is evaluated for a year, not a month.');
        }

        if ($monthly) {
            try {
                $month = null === $monthKey ? $today : CalendarMonth::fromString($monthKey);
            } catch (InvalidCalendarMonth) {
                throw new GoalInputError('invalid_goal_query', 'A goal evaluation month is written YYYY-MM.');
            }
            $period = $month->key();
            [$first, $last] = [$month, $month];
        } else {
            if (null !== $yearKey && 1 !== preg_match('/^[0-9]{4}$/D', $yearKey)) {
                throw new GoalInputError('invalid_goal_query', 'A goal evaluation year is four digits.');
            }
            $year = null === $yearKey ? $today->year : (int) $yearKey;
            $period = (string) $year;
            $first = new CalendarMonth($year, 1);
            $last = $year < $today->year ? new CalendarMonth($year, 12) : $today;
        }
        if (GoalCalendar::isFuture($first, $today)) {
            throw new GoalInputError('future_goal_month', 'A goal cannot be evaluated for a future period.');
        }
        if (!$goal->coversPeriod($period)) {
            throw new GoalInputError('goal_not_in_period', 'This goal does not cover the requested period.');
        }

        $sameKind = array_values(array_filter(
            $this->goals->covering($workspace, $first->key(), $last->key(), ListGoalEvaluations::MAX_GOALS),
            static fn (Goal $other): bool => $other->periodicity === $goal->periodicity,
        ));
        $winners = GoalPrecedence::winners($sameKind, $period);
        $overrides = [];
        foreach ($winners as $winner) {
            if ($winner['goal']->id === $goal->id) {
                $overrides = $winner['overrides'];
            }
        }
        $context = new EvaluationContext($today, $this->metrics->inputsBetween($workspace, $first, $last, [$goal], $includeUpcoming));
        $context->versions = $this->versions->listByGoals($workspace, [$goal->id]);

        $item = $monthly
            ? $this->evaluator->month($context, $goal, $overrides, $first)
            : $this->evaluator->year($context, $goal, $overrides, $first->year);

        return $item ?? throw new GoalInputError('goal_not_in_period', 'This goal has no definition in the requested period.');
    }
}
