<?php

declare(strict_types=1);

namespace App\Module\Budget\Infrastructure\Accounts;

use App\Module\Accounts\Application\ReadEmergencyFundAccounts;
use App\Module\Accounts\Application\SetEmergencyFundAccounts;
use App\Module\Accounts\Application\UnflaggableAccount;
use App\Module\Budget\Application\EmergencyFund\EmergencyFundInputError;
use App\Module\Budget\Application\EmergencyFund\EmergencyFundMembership;
use App\Module\Foundation\Application\WorkspaceContext;
use App\Module\Foundation\Domain\WorkspaceScope;
use Symfony\Component\DependencyInjection\Attribute\AsAlias;

#[AsAlias(EmergencyFundMembership::class)]
final readonly class AccountEmergencyFundMembership implements EmergencyFundMembership
{
    public function __construct(private ReadEmergencyFundAccounts $read, private SetEmergencyFundAccounts $set)
    {
    }

    public function accountIds(WorkspaceScope $workspace): array
    {
        return ($this->read)($workspace);
    }

    public function replace(WorkspaceContext $context, array $accountIds): bool
    {
        try {
            return ($this->set)($context, $accountIds);
        } catch (UnflaggableAccount) {
            throw new EmergencyFundInputError('invalid_emergency_fund_account', 'A fund account is an account of this workspace, not archived and counted in net worth.');
        }
    }
}
