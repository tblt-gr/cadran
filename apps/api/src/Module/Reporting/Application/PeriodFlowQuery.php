<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

use App\Module\Accounts\Domain\CalendarMonth;
use App\Module\Accounts\Domain\InvalidCalendarMonth;
use App\Module\Categories\Domain\AnalyticAxis;
use App\Module\Reporting\Domain\Aggregation\IncompleteMonths;
use App\Module\Reporting\Domain\PeriodFlowMode;

/** A validated period flow request: closed sets only, months in order. */
final readonly class PeriodFlowQuery
{
    private function __construct(
        public CalendarMonth $from,
        public CalendarMonth $to,
        public PeriodFlowMode $mode,
        public ?IncompleteMonths $incompleteMonths,
        public ?AnalyticAxis $axis,
    ) {
    }

    public static function parse(?string $from, ?string $to, ?string $mode, ?string $incompleteMonths, ?string $axis): self
    {
        try {
            $first = CalendarMonth::fromString($from ?? '');
            $last = CalendarMonth::fromString($to ?? '');
        } catch (InvalidCalendarMonth $exception) {
            throw new InvalidPeriodFlowQuery($exception->getMessage(), previous: $exception);
        }
        if ($first->key() > $last->key()) {
            throw new InvalidPeriodFlowQuery('A period runs from its first month to its last month.');
        }
        $incomplete = null;
        if (null !== $incompleteMonths) {
            $incomplete = IncompleteMonths::tryFrom($incompleteMonths)
                ?? throw new InvalidPeriodFlowQuery('The incomplete-month setting is exclude or include.');
        }
        $analyticAxis = null;
        if (null !== $axis && '' !== $axis) {
            $analyticAxis = AnalyticAxis::tryFrom($axis) ?? throw new InvalidPeriodFlowQuery('The period flow axis is invalid.');
        }

        return new self(
            $first,
            $last,
            PeriodFlowMode::tryFrom($mode ?? '') ?? throw new InvalidPeriodFlowQuery('The period flow mode is TOTAL or MONTHLY_AVERAGE.'),
            $incomplete,
            $analyticAxis,
        );
    }
}
