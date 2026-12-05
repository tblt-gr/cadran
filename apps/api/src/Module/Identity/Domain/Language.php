<?php

declare(strict_types=1);

namespace App\Module\Identity\Domain;

/** Language of the interface. It changes texts and number separators, never a figure. */
enum Language: string
{
    case French = 'fr';
    case English = 'en';
}
