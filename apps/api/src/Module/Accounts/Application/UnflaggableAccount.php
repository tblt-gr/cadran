<?php

declare(strict_types=1);

namespace App\Module\Accounts\Application;

/** Unknown, foreign, archived or excluded from net worth: deliberately one and the same failure. */
final class UnflaggableAccount extends \DomainException
{
}
