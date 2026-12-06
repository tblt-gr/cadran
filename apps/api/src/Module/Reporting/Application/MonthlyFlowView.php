<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

use App\Module\Reporting\Domain\MonthlyFlowLink;
use App\Module\Reporting\Domain\MonthlyFlowMergedCategory;
use App\Module\Reporting\Domain\MonthlyFlowNode;

final readonly class MonthlyFlowView
{
    /**
     * @param list<MonthlyFlowNode>           $nodes
     * @param list<MonthlyFlowLink>           $links
     * @param list<MonthlyFlowMergedCategory> $mergedCategories
     */
    public function __construct(
        public string $month,
        public string $periodStart,
        public string $periodEnd,
        public ?string $axis,
        public string $state,
        public string $quality,
        public int $pendingCount,
        public bool $includesUpcoming,
        public int $upcomingCount,
        public array $nodes,
        public array $links,
        public array $mergedCategories,
        public MonthlyMetricView $income,
        public MonthlyMetricView $expenses,
        public MonthlyMetricView $balance,
        public bool $savingsTransfersExceed = false,
    ) {
    }
}
