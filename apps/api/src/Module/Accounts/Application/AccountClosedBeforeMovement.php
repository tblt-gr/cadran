<?php

declare(strict_types=1);

namespace App\Module\Accounts\Application;

/** The requested closing day would leave live movements outside the life of their account. */
final class AccountClosedBeforeMovement extends InvalidAccountInput
{
    public function __construct(public readonly \DateTimeImmutable $lastMovementOn)
    {
        parent::__construct('An account cannot be closed before its last movement.');
    }
}
