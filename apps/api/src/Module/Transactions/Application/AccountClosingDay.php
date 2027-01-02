<?php

declare(strict_types=1);

namespace App\Module\Transactions\Application;

use App\Module\Accounts\Domain\Account;

/**
 * A closed account keeps its movements editable, but none may move past its closing day: its month
 * would lose the account. One already recorded beyond that day keeps its date, so a closing date set
 * too early never freezes a label. A caller moving a day later reads the account under its lock, so a
 * concurrent closing cannot slip under this check.
 */
final class AccountClosingDay
{
    private function __construct()
    {
    }

    public static function isOverstepped(Account $account, \DateTimeImmutable $bookedOn, \DateTimeImmutable $currentDay): bool
    {
        return null !== $account->closedOn && $bookedOn > $account->closedOn && $bookedOn != $currentDay;
    }
}
