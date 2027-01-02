<?php

declare(strict_types=1);

namespace App\Module\Accounts\Application;

use App\Module\Foundation\Domain\WorkspaceScope;

/** Port to the movements held by the Transactions module: which accounts moved over a period. */
interface MovingAccountsReader
{
    /**
     * Accounts carrying at least one booked or pending movement (never voided or rejected)
     * between two days, inclusive.
     *
     * @return list<string> account identifiers, ascending
     */
    public function accountIdsBetween(WorkspaceScope $workspace, \DateTimeImmutable $from, \DateTimeImmutable $to): array;
}
