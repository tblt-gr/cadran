<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\ExactDecimal;

/** A category folded into an "Autres" node because it is under the merge threshold. */
final readonly class MonthlyFlowMergedCategory
{
    public function __construct(
        public string $nodeId,
        public string $categoryId,
        public string $label,
        public DecimalValue $amount,
        /** The sum over the period when `$amount` is its monthly average, null otherwise. */
        public ?DecimalValue $periodTotal = null,
    ) {
    }

    public function averaged(DecimalValue $months): self
    {
        return new self($this->nodeId, $this->categoryId, $this->label, ExactDecimal::divide($this->amount, $months), $this->amount);
    }
}
