<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

/** What the flows of a period state: their sums, or their average per counted month. */
enum PeriodFlowMode: string
{
    case TOTAL = 'TOTAL';
    case MONTHLY_AVERAGE = 'MONTHLY_AVERAGE';
}
