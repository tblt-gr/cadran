<?php

declare(strict_types=1);

namespace App\Module\Accounts\Application;

use App\Module\Accounts\Domain\NetWorthCalculator;
use App\Module\Accounts\Domain\NetWorthDelta;
use App\Module\Foundation\Application\CallerWorkspace;
use App\Module\Foundation\Application\WorkspaceCalendar;
use App\Module\Reference\Application\AssetCatalog;

/**
 * The net-worth curve of the calling workspace: the comparison day, one point
 * per following month end and a final point on the requested day.
 *
 * A named period draws its comparison day as the first point, so the curve and
 * the change printed above it agree. The one exception is a truncated ALL
 * history, whose comparison day lies before the 60 drawn month ends.
 *
 * Each point is recomputed from the valuations that were valid on its own
 * day, so a figure recorded late lands on the day it describes rather than on
 * the day it was typed.
 */
final readonly class ReadNetWorthHistory
{
    public const int DEFAULT_MONTHS = 12;
    public const int MAX_MONTHS = 60;
    public const string GRANULARITY = 'MONTH';

    public function __construct(
        private CallerWorkspace $caller,
        private ResolveNetWorthContributions $contributions,
        private AssetCatalog $assets,
        private WorkspaceCalendar $calendar,
        private FirstNetWorthDataDayReader $firstData,
    ) {
    }

    public function __invoke(?string $asOf = null, ?int $months = null, ?string $period = null): NetWorthHistoryView
    {
        if ((null !== $period && null !== $months)
            || (null !== $period && !in_array($period, ['ALL', 'LAST_12_MONTHS', 'YTD'], true))) {
            throw new InvalidNetWorthQuery('A named period must be valid and cannot be combined with months.');
        }
        $resolvedPeriod = null !== $months ? null : ($period ?? 'LAST_12_MONTHS');
        $span = $months ?? self::DEFAULT_MONTHS;
        if ($span < 1 || $span > self::MAX_MONTHS) {
            throw new InvalidNetWorthQuery(sprintf('A net-worth history spans 1 to %d months.', self::MAX_MONTHS));
        }

        $requestedOn = NetWorthDay::parse($asOf, $this->calendar->today());
        $workspace = $this->caller->resolve();
        $firstDataDay = $this->firstData->onOrBefore($workspace, $requestedOn);
        $firstDataMonth = $firstDataDay?->format('Y-m');
        if ('YTD' === $resolvedPeriod) {
            // One extra month end lands on December 31 of the previous year, the closing baseline.
            $span = (int) $requestedOn->format('n') + 1;
        } elseif ('ALL' === $resolvedPeriod) {
            $first = null === $firstDataMonth ? $requestedOn : new \DateTimeImmutable($firstDataMonth.'-01', new \DateTimeZone('UTC'));
            $span = ((int) $requestedOn->format('Y') - (int) $first->format('Y')) * 12
                + (int) $requestedOn->format('n') - (int) $first->format('n') + 1;
        }
        $truncated = $span > self::MAX_MONTHS;
        $dates = NetWorthDay::monthEndsUpTo($requestedOn, min($span, self::MAX_MONTHS));

        $comparedOn = match ($resolvedPeriod) {
            'ALL' => null === $firstDataDay ? $requestedOn : min($firstDataDay->modify('last day of this month'), $requestedOn),
            'YTD' => $requestedOn->setDate((int) $requestedOn->format('Y') - 1, 12, 31),
            default => NetWorthDay::monthsEarlier($requestedOn, $months ?? self::DEFAULT_MONTHS),
        };
        if ('LAST_12_MONTHS' === $resolvedPeriod && !in_array($comparedOn, $dates, false)) {
            array_unshift($dates, $comparedOn);
        }
        // The baseline is independent of the displayed range, including when ALL is truncated.
        $readDates = $dates;
        if (!in_array($comparedOn, $readDates, false)) {
            $readDates[] = $comparedOn;
        }
        $set = $this->contributions->on($workspace, $readDates);
        $references = new NetWorthAssetReferences($this->assets);

        $previous = NetWorthCalculator::compute($set->on($comparedOn), $comparedOn);
        $points = [];
        foreach ($dates as $date) {
            $netWorth = NetWorthCalculator::compute($set->on($date), $date);
            $points[] = NetWorthPointView::fromNetWorth(
                $netWorth,
                $references->for($netWorth->asset),
                NetWorthDelta::between($netWorth, $previous),
            );
        }

        $current = NetWorthCalculator::compute($set->on($requestedOn), $requestedOn);
        $delta = NetWorthDeltaView::fromDelta(
            NetWorthDelta::between($current, $previous),
            $previous,
            $references,
            $set->sourceAccountIds($comparedOn),
            $set->sourceAccountIds($requestedOn),
        );

        return new NetWorthHistoryView(
            asOf: $requestedOn->format('Y-m-d'),
            granularity: self::GRANULARITY,
            points: $points,
            period: $resolvedPeriod,
            firstDataMonth: $firstDataMonth,
            truncated: $truncated,
            delta: $delta,
        );
    }
}
