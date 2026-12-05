<?php

declare(strict_types=1);

namespace App\Module\Identity\Application;

use App\Module\Identity\Domain\Accent;
use App\Module\Identity\Domain\DashboardPins;
use App\Module\Identity\Domain\InterfacePreferences;
use App\Module\Identity\Domain\Language;
use App\Module\Identity\Domain\PerformanceColumns;
use App\Module\Identity\Domain\Theme;

final readonly class InterfacePreferencesView
{
    public function __construct(
        public bool $includeUpcoming,
        public DashboardPins $dashboardPins,
        public bool $amountsHidden,
        public bool $showEmptyTransferAccounts,
        public PerformanceColumns $performanceColumns,
        public bool $showEmergencyFund,
        public Theme $theme,
        public Accent $accent,
        public Language $language,
        public int $version,
    ) {
    }

    public static function of(InterfacePreferences $preferences): self
    {
        return new self(
            $preferences->includeUpcoming,
            $preferences->dashboardPins,
            $preferences->amountsHidden,
            $preferences->showEmptyTransferAccounts,
            $preferences->performanceColumns,
            $preferences->showEmergencyFund,
            $preferences->theme,
            $preferences->accent,
            $preferences->language,
            $preferences->version,
        );
    }
}
