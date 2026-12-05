<?php

declare(strict_types=1);

namespace App\Module\Identity\Domain;

use App\Module\Foundation\Domain\WorkspaceScope;

/**
 * The display preferences of one workspace, with the version a concurrent
 * editor has to match. They only change what is shown, never a figure.
 *
 * Version 0 means "nothing stored yet": the workspace reads the defaults and
 * its first save inserts the row.
 */
final readonly class InterfacePreferences
{
    public const int UNSAVED_VERSION = 0;

    public function __construct(
        public WorkspaceScope $workspace,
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
        public ?\DateTimeImmutable $updatedAt = null,
    ) {
        if ($version < self::UNSAVED_VERSION) {
            throw new \InvalidArgumentException('An interface preference version is never negative.');
        }
    }

    public static function unsaved(WorkspaceScope $workspace): self
    {
        return new self($workspace, true, DashboardPins::defaults(), false, false, PerformanceColumns::none(), true, Theme::Dark, Accent::Platine, Language::French, self::UNSAVED_VERSION);
    }

    public function saved(
        bool $includeUpcoming,
        DashboardPins $dashboardPins,
        bool $amountsHidden,
        bool $showEmptyTransferAccounts,
        PerformanceColumns $performanceColumns,
        bool $showEmergencyFund,
        Theme $theme,
        Accent $accent,
        Language $language,
        \DateTimeImmutable $at,
    ): self {
        return new self($this->workspace, $includeUpcoming, $dashboardPins, $amountsHidden, $showEmptyTransferAccounts, $performanceColumns, $showEmergencyFund, $theme, $accent, $language, $this->version + 1, $at);
    }
}
