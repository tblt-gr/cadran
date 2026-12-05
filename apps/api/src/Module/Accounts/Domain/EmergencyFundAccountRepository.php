<?php

declare(strict_types=1);

namespace App\Module\Accounts\Domain;

use App\Module\Foundation\Domain\WorkspaceScope;

interface EmergencyFundAccountRepository
{
    /**
     * The non-archived accounts that are flagged for the emergency fund or listed in $ids. Naming
     * ids locks the rows, in identifier order so concurrent membership writes cannot deadlock.
     *
     * @param list<string> $ids UUIDs
     *
     * @return list<Account>
     */
    public function listCandidates(WorkspaceScope $workspace, array $ids = []): array;
}
