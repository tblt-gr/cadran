<?php

declare(strict_types=1);

namespace App\Module\Accounts\Application;

use App\Module\Accounts\Domain\AccountRepository;
use App\Module\Accounts\Domain\CalendarMonth;
use App\Module\Foundation\Application\WorkspaceTimezoneReader;
use App\Module\Foundation\Domain\WorkspaceScope;

/** The accounts open at some point of a range of months, without any valuation: the flow only needs their side. */
final readonly class ReadFlowAccounts
{
    public function __construct(
        private AccountRepository $accounts,
        private WorkspaceTimezoneReader $timezones,
    ) {
    }

    /** @return list<FlowAccountFact> */
    public function __invoke(WorkspaceScope $workspace, CalendarMonth $first, CalendarMonth $last): array
    {
        $accounts = $this->accounts->listOpenDuring(
            $workspace,
            $first->firstDay(),
            $last->lastDay(),
            new \DateTimeZone($this->timezones->timezone($workspace)),
            ReadMonthlyAccountFacts::MAX_ACCOUNTS + 1,
        );
        if (count($accounts) > ReadMonthlyAccountFacts::MAX_ACCOUNTS) {
            throw new NetWorthScopeTooLarge('A money flow reads at most 500 accounts.');
        }

        return array_map(
            static fn ($account): FlowAccountFact => new FlowAccountFact($account->id, $account->label, $account->kind->isSavingsDestination()),
            $accounts,
        );
    }
}
