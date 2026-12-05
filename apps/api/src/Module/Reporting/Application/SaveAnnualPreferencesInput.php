<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

final readonly class SaveAnnualPreferencesInput
{
    /** @param list<string> $columns */
    public function __construct(
        public array $columns,
        public string $incompleteMonths,
        public int $version,
        /** Null keeps the stored setting (false when nothing is stored). */
        public ?bool $goalMarks = null,
        /** Null keeps the stored setting (false when nothing is stored). */
        public ?bool $showChanges = null,
    ) {
    }
}
