<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

use App\Module\Foundation\Domain\DecimalValue;

/** What an account of the savings side received from the flow perimeter over the period, net of what it gave back. */
final readonly class MonthlyFlowTransfer
{
    public function __construct(
        public string $accountId,
        public string $label,
        public DecimalValue $amount,
    ) {
    }
}
