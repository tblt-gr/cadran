<?php

declare(strict_types=1);

namespace App\Module\Budget\Application\EmergencyFund;

use App\Module\Foundation\Application\WorkspaceContext;
use App\Module\Foundation\Domain\WorkspaceScope;

/** Which accounts back the fund. The flag belongs to the accounts; the fund only reads and sets it. */
interface EmergencyFundMembership
{
    /** @return list<string> the non-archived accounts currently flagged */
    public function accountIds(WorkspaceScope $workspace): array;

    /**
     * Makes the listed accounts, and no other non-archived one, back the fund. Runs inside the
     * caller's transaction.
     *
     * @param list<string> $accountIds
     *
     * @return bool whether any account changed
     *
     * @throws EmergencyFundInputError invalid_emergency_fund_account
     */
    public function replace(WorkspaceContext $context, array $accountIds): bool;
}
