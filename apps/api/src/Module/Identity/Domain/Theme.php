<?php

declare(strict_types=1);

namespace App\Module\Identity\Domain;

/** The closed set of themes; `system` is resolved by the client. */
enum Theme: string
{
    case Dark = 'dark';
    case Light = 'light';
    case System = 'system';
}
