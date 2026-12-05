<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

use App\Module\Foundation\Domain\DecimalValue;

final readonly class MonthlyFlowLink
{
    public function __construct(
        public string $source,
        public string $target,
        public DecimalValue $amount,
        /** The sum over the period when `$amount` is its monthly average, null otherwise. */
        public ?DecimalValue $periodTotal = null,
    ) {
    }
}
