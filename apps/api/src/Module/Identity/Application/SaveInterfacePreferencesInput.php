<?php

declare(strict_types=1);

namespace App\Module\Identity\Application;

use App\Module\Identity\Domain\DashboardPins;
use App\Module\Identity\Domain\PerformanceColumns;

final readonly class SaveInterfacePreferencesInput
{
    public function __construct(
        public bool $includeUpcoming,
        public DashboardPins $dashboardPins,
        public bool $amountsHidden,
        public bool $showEmptyTransferAccounts,
        public PerformanceColumns $performanceColumns,
        public bool $showEmergencyFund,
        public int $version,
    ) {
    }
}
