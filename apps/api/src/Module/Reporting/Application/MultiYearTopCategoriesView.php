<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

/** The top spending categories of a whole range, with the quality of the total they share. */
final readonly class MultiYearTopCategoriesView
{
    public function __construct(
        public AnnualTopCategoriesView $categories,
        public string $quality,
    ) {
    }
}
