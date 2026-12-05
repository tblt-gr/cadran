<?php

declare(strict_types=1);

namespace App\Module\Accounts\Application;

use App\Module\Accounts\Domain\AccountRepository;
use App\Module\Accounts\Domain\EmergencyFundAccountRepository;
use App\Module\Audit\Application\AuditEventRecord;
use App\Module\Audit\Application\RecordAuditEvent;
use App\Module\Audit\Domain\AuditDiff;
use App\Module\Foundation\Application\WorkspaceContext;
use Symfony\Component\Clock\ClockInterface;

/**
 * Sets the emergency-fund membership of a workspace exactly. Only a changed account is written, with
 * one audit event carrying the flag alone. The caller owns the transaction and the authorization.
 */
final readonly class SetEmergencyFundAccounts
{
    public function __construct(
        private AccountRepository $accounts,
        private EmergencyFundAccountRepository $members,
        private RecordAuditEvent $recordAuditEvent,
        private ClockInterface $clock,
    ) {
    }

    /**
     * @param list<string> $accountIds distinct UUIDs
     *
     * @return bool whether any account changed
     */
    public function __invoke(WorkspaceContext $context, array $accountIds): bool
    {
        $candidates = $this->members->listCandidates($context->workspace, $accountIds);
        $wanted = array_fill_keys($accountIds, true);
        $flaggable = [];
        foreach ($candidates as $account) {
            if ($account->includeInNetWorth) {
                $flaggable[$account->id] = true;
            }
        }
        if ([] !== array_diff_key($wanted, $flaggable)) {
            throw new UnflaggableAccount();
        }

        $changed = false;
        foreach ($candidates as $account) {
            $flag = isset($wanted[$account->id]);
            if ($flag === $account->includeInEmergencyFund) {
                continue;
            }
            // Everything but the flag is carried over, including the grouping and the primary choice.
            $updated = $account->reconfigure(
                $account->label, $account->kind, $account->productCode, $account->productModelId,
                $account->institution, $account->maskedIdentifier, $account->valuationMode,
                $account->liquidityLevel, $account->includeInNetWorth, $flag,
                $account->openedOn, $account->closedOn, $this->clock->now(),
            );
            if (!$this->accounts->update($updated, $account->version)) {
                throw new StaleAccountVersion('The account was changed by another request.');
            }
            ($this->recordAuditEvent)(new AuditEventRecord(
                workspace: $context->workspace,
                actorId: $context->actorId,
                eventType: AccountAuditEvents::UPDATED,
                entityType: AccountAuditEvents::ENTITY,
                entityId: $account->id,
                diff: AuditDiff::change(
                    ['includeInEmergencyFund' => $account->includeInEmergencyFund],
                    ['includeInEmergencyFund' => $flag],
                ),
            ));
            $changed = true;
        }

        return $changed;
    }
}
