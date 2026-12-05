<?php

declare(strict_types=1);

namespace App\Module\Identity\Application;

use App\Module\Identity\Domain\DashboardPins;

final readonly class SaveInterfacePreferencesInput
{
    public function __construct(
        public bool $includeUpcoming,
        public DashboardPins $dashboardPins,
        public int $version,
    ) {
    }
}
