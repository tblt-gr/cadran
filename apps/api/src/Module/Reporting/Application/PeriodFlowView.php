<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

use App\Module\Reporting\Domain\MonthlyFlowLink;
use App\Module\Reporting\Domain\MonthlyFlowMergedCategory;
use App\Module\Reporting\Domain\MonthlyFlowNode;

final readonly class PeriodFlowView
{
    /**
     * @param list<PeriodFlowExcludedMonth>                                       $excludedMonths
     * @param list<MonthlyFlowNode>                                               $nodes
     * @param list<MonthlyFlowLink>                                               $links
     * @param list<MonthlyFlowMergedCategory>                                     $mergedCategories
     * @param array{MonthlyMetricView, MonthlyMetricView, MonthlyMetricView}      $total            income, expenses and balance of the mode
     * @param array{MonthlyMetricView, MonthlyMetricView, MonthlyMetricView}|null $periodTotal      the sums behind the averages, null in total mode
     */
    public function __construct(
        public string $from,
        public string $to,
        public string $mode,
        public string $incompleteMonths,
        public ?string $axis,
        public int $monthCount,
        public array $excludedMonths,
        public string $state,
        public string $quality,
        public int $pendingCount,
        public array $nodes,
        public array $links,
        public array $mergedCategories,
        public array $total,
        public ?array $periodTotal,
        public bool $savingsTransfersExceed = false,
    ) {
    }
}
