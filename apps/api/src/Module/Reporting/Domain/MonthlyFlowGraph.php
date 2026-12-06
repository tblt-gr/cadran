<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

use App\Module\Foundation\Domain\DecimalValue;

final readonly class MonthlyFlowGraph
{
    /**
     * @param list<MonthlyFlowNode>           $nodes
     * @param list<MonthlyFlowLink>           $links
     * @param list<MonthlyFlowMergedCategory> $merged
     */
    public function __construct(
        public array $nodes,
        public array $links,
        public array $merged,
        public DecimalValue $income,
        public DecimalValue $expenses,
        /** The sums over the period when the figures are monthly averages, null otherwise. */
        public ?DecimalValue $periodIncome = null,
        public ?DecimalValue $periodExpenses = null,
        /** The transfers of the period exceed its savings: the savings are drawn whole, without a split. */
        public bool $savingsTransfersExceed = false,
    ) {
    }
}
