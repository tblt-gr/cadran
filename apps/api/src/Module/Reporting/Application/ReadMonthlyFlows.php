<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

use App\Module\Foundation\Application\CallerWorkspace;

/** Reads one month as a flow: the same booked scope as the ledger, rolled up through the category tree. */
final readonly class ReadMonthlyFlows
{
    public function __construct(
        private CallerWorkspace $caller,
        private ReadFlowFacts $facts,
    ) {
    }

    public function __invoke(string $requestedMonth, ?string $requestedAxis, bool $includeUpcoming = false): MonthlyFlowView
    {
        [$month, $axis] = ReadMonthlyLedger::query($requestedMonth, $requestedAxis);
        $facts = ($this->facts)($this->caller->resolve(), [$month], $axis, $includeUpcoming);

        $graph = $facts->mixed ? null : $facts->graph();
        $asset = null === $graph || [] === $graph->nodes ? null : $facts->asset;

        return new MonthlyFlowView(
            $month->key(),
            $month->firstDay()->format('Y-m-d'),
            $month->lastDay()->format('Y-m-d'),
            $axis?->value,
            match (true) {
                $facts->pendingCount > 0 => 'PENDING',
                0 === $facts->bookedCount => 'EMPTY',
                default => 'COMPLETE',
            },
            null === $graph ? 'MISSING' : 'CURRENT',
            $facts->pendingCount,
            $includeUpcoming,
            $facts->upcomingCount,
            $graph->nodes ?? [],
            $graph->links ?? [],
            $graph->merged ?? [],
            ...FlowFacts::figures($graph?->income, $graph?->expenses, $asset, null === $graph ? 'MIXED_ASSETS' : 'NO_MOVEMENTS'),
            savingsTransfersExceed: $graph->savingsTransfersExceed ?? false,
        );
    }
}
