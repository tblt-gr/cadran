<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

use App\Module\Foundation\Domain\WorkspaceScope;
use App\Module\Reporting\Domain\Aggregation\IncompleteMonths;

/**
 * The columns, the incomplete-month setting, the goal colouring and the year-over-year changes the annual and
 * multi-year reports of one workspace show. It picks what is displayed and never changes a formula or a policy.
 * Version 0 means nothing is stored yet.
 */
final readonly class AnnualReportPreferences
{
    public const int UNSAVED_VERSION = 0;
    public const int MAX_COLUMNS = 40;

    /** @param list<string> $columns */
    public function __construct(
        public WorkspaceScope $workspace,
        public array $columns,
        public IncompleteMonths $incompleteMonths,
        public int $version,
        public ?\DateTimeImmutable $updatedAt = null,
        public bool $goalMarks = false,
        public bool $showChanges = false,
    ) {
        if ($version < self::UNSAVED_VERSION) {
            throw new \InvalidArgumentException('An annual report preference version is never negative.');
        }
        if (count($columns) > self::MAX_COLUMNS || count($columns) !== count(array_unique($columns))) {
            throw new \InvalidArgumentException('An annual report selection holds at most 40 distinct columns.');
        }
    }

    /** @param list<string> $columns */
    public function saved(array $columns, IncompleteMonths $incompleteMonths, \DateTimeImmutable $at, ?bool $goalMarks = null, ?bool $showChanges = null): self
    {
        return new self($this->workspace, $columns, $incompleteMonths, $this->version + 1, $at, $goalMarks ?? $this->goalMarks, $showChanges ?? $this->showChanges);
    }
}
