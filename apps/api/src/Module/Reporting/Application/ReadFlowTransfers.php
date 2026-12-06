<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

use App\Module\Accounts\Application\NetWorthScopeTooLarge;
use App\Module\Accounts\Application\ReadFlowAccounts;
use App\Module\Accounts\Domain\CalendarMonth;
use App\Module\Foundation\Domain\AssetCode;
use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\ExactDecimal;
use App\Module\Foundation\Domain\WorkspaceScope;
use App\Module\Reporting\Domain\MonthlyFlowTransfer;
use App\Module\Transactions\Application\MonthlyTransferPairFact;
use App\Module\Transactions\Application\ReadMonthlyTransferPairs;

/**
 * Where the money left the flow perimeter went: per account of the savings side, the booked transfers it
 * received from the other accounts minus what it gave back, over the months of the flow. Any pair or account
 * the read cannot classify makes the whole answer empty, so no split is ever drawn from a partial read.
 */
final readonly class ReadFlowTransfers
{
    public function __construct(
        private ReadMonthlyTransferPairs $pairs,
        private ReadFlowAccounts $accounts,
    ) {
    }

    /**
     * @param non-empty-list<CalendarMonth> $months
     *
     * @return array{list<MonthlyFlowTransfer>, AssetCode|null} the positive nets, largest first, and their asset
     */
    public function __invoke(WorkspaceScope $workspace, array $months): array
    {
        $keys = array_flip(array_map(static fn (CalendarMonth $month): string => $month->key(), $months));
        $sorted = $months;
        usort($sorted, static fn (CalendarMonth $left, CalendarMonth $right): int => $left->key() <=> $right->key());
        try {
            $accounts = [];
            foreach (($this->accounts)($workspace, $sorted[0], $sorted[count($sorted) - 1]) as $account) {
                $accounts[$account->id] = $account;
            }
            $buckets = $this->pairs->byMonth($workspace, $months);
        } catch (NetWorthScopeTooLarge) {
            return [[], null];
        }

        $nets = [];
        $asset = null;
        $seen = [];
        foreach ($buckets as $pairs) {
            if (null === $pairs) {
                return [[], null];
            }
            foreach ($pairs as $pair) {
                if ($pair->voided || isset($seen[$pair->transferId])) {
                    continue;
                }
                $seen[$pair->transferId] = true;
                $net = self::net($pair, $keys, $accounts, $asset);
                if (false === $net) {
                    return [[], null];
                }
                if (null === $net) {
                    continue;
                }
                [$destinationId, $amount] = $net;
                $nets[$destinationId] = ExactDecimal::add($nets[$destinationId] ?? DecimalValue::zero(), $amount);
            }
        }

        $transfers = [];
        foreach ($nets as $accountId => $amount) {
            if (1 === $amount->compareTo(DecimalValue::zero())) {
                $transfers[] = new MonthlyFlowTransfer($accountId, $accounts[$accountId]->label, $amount);
            }
        }
        usort($transfers, static fn (MonthlyFlowTransfer $left, MonthlyFlowTransfer $right): int => [
            $right->amount->compareTo($left->amount),
            $left->label,
            $left->accountId,
        ] <=> [0, $right->label, $right->accountId]);

        return [$transfers, $asset];
    }

    /**
     * @param array<string, int>                                              $keys
     * @param array<string, \App\Module\Accounts\Application\FlowAccountFact> $accounts
     *
     * @return array{string, DecimalValue}|false|null the destination account and its signed amount; null when the pair is outside the flow, false when it cannot be read
     */
    private static function net(MonthlyTransferPairFact $pair, array $keys, array $accounts, ?AssetCode &$asset): array|false|null
    {
        if (null === $pair->sourceAccountId || null === $pair->targetAccountId
            || null === $pair->sourceAmount || null === $pair->targetAmount
            || null === $pair->sourceAsset || null === $pair->targetAsset
            || null === $pair->sourceState || null === $pair->targetState
            || null === $pair->sourceBookedOn || null === $pair->targetBookedOn
            || $pair->sourceState !== $pair->targetState || !$pair->sourceAsset->equals($pair->targetAsset)) {
            return false;
        }
        if ('BOOKED' !== $pair->sourceState || !isset($keys[substr($pair->sourceBookedOn, 0, 7)])) {
            return null;
        }
        $source = $accounts[$pair->sourceAccountId] ?? null;
        $target = $accounts[$pair->targetAccountId] ?? null;
        if (null === $source || null === $target) {
            return false;
        }
        if ($source->savingsDestination === $target->savingsDestination) {
            return null;
        }
        if (null !== $asset && !$asset->equals($pair->sourceAsset)) {
            return false;
        }
        $asset = $pair->sourceAsset;

        // The destination receives the target leg of a transfer into it, and gives back the target leg of one out of it.
        return $target->savingsDestination
            ? [$target->id, $pair->targetAmount]
            : [$source->id, ExactDecimal::negate($pair->targetAmount)];
    }
}
