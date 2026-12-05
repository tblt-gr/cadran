<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

/** A month of the requested period left out of the flows, with the state that left it out. */
final readonly class PeriodFlowExcludedMonth
{
    public function __construct(public string $month, public string $state)
    {
    }
}
