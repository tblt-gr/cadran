<?php

declare(strict_types=1);

namespace App\Module\Accounts\Application;

use App\Module\Accounts\Domain\Account;
use App\Module\Accounts\Domain\AccountRepository;
use App\Module\Foundation\Domain\WorkspaceScope;

/**
 * The accounts a report of a period speaks about: those open at some point of it, plus any account
 * that moved during it although its closing or archival says it had already left. Dropping the
 * latter would leave a transfer without its account, and every savings figure of the period
 * non-calculable.
 */
final readonly class ListPeriodAccounts
{
    public function __construct(
        private AccountRepository $accounts,
        private MovingAccountsReader $moving,
    ) {
    }

    /**
     * @param ?\DateTimeImmutable $movedUntil the last day whose movements count, when the period is read
     *                                        up to an earlier day than the movements it is set against
     *
     * @return list<Account> ordered by identifier, capped at $limit
     */
    public function __invoke(
        WorkspaceScope $workspace,
        \DateTimeImmutable $from,
        \DateTimeImmutable $to,
        \DateTimeZone $workspaceTimezone,
        int $limit,
        ?\DateTimeImmutable $movedUntil = null,
    ): array {
        $accounts = $this->accounts->listOpenDuring($workspace, $from, $to, $workspaceTimezone, $limit);
        if (count($accounts) >= $limit) {
            return $accounts;
        }
        $listed = [];
        foreach ($accounts as $account) {
            $listed[$account->id] = true;
        }
        foreach ($this->moving->accountIdsBetween($workspace, $from, $movedUntil ?? $to) as $id) {
            if (isset($listed[$id])) {
                continue;
            }
            $account = $this->accounts->find($workspace, $id);
            if (null !== $account) {
                $accounts[] = $account;
            }
            if (count($accounts) >= $limit) {
                break;
            }
        }
        usort($accounts, static fn (Account $left, Account $right): int => $left->id <=> $right->id);

        return $accounts;
    }
}
