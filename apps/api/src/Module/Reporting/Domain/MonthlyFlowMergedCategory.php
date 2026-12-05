<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

use App\Module\Foundation\Domain\DecimalValue;

/** A category folded into an "Autres" node because it is under the merge threshold. */
final readonly class MonthlyFlowMergedCategory
{
    public function __construct(
        public string $nodeId,
        public string $categoryId,
        public string $label,
        public DecimalValue $amount,
    ) {
    }
}
