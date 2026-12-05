<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

use App\Module\Foundation\Domain\DecimalValue;

/**
 * One category of the flow tree with its own booked amount, signed as a flow: positive for money
 * received or spent, negative for an expense category whose refunds exceed its spending.
 */
final readonly class MonthlyFlowCategory
{
    public function __construct(
        public string $id,
        public ?string $parentId,
        public string $label,
        public ?string $color,
        public ?DecimalValue $direct,
    ) {
    }
}
