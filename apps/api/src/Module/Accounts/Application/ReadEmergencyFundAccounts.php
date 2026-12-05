<?php

declare(strict_types=1);

namespace App\Module\Accounts\Application;

use App\Module\Accounts\Domain\Account;
use App\Module\Accounts\Domain\EmergencyFundAccountRepository;
use App\Module\Foundation\Domain\WorkspaceScope;

/** The non-archived accounts flagged for the emergency fund. */
final readonly class ReadEmergencyFundAccounts
{
    public function __construct(private EmergencyFundAccountRepository $members)
    {
    }

    /** @return list<string> */
    public function __invoke(WorkspaceScope $workspace): array
    {
        return array_map(static fn (Account $account): string => $account->id, $this->members->listCandidates($workspace));
    }
}
