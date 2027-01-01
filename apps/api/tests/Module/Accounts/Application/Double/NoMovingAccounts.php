<?php

declare(strict_types=1);

namespace App\Tests\Module\Accounts\Application\Double;

use App\Module\Accounts\Application\MovingAccountsReader;
use App\Module\Foundation\Domain\WorkspaceScope;

/** A period without any movement, for the reads that only exercise the lifecycle of the accounts. */
final class NoMovingAccounts implements MovingAccountsReader
{
    public function accountIdsBetween(WorkspaceScope $workspace, \DateTimeImmutable $from, \DateTimeImmutable $to): array
    {
        return [];
    }
}
