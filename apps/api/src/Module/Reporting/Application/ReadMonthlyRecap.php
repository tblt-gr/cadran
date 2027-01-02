<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

use App\Module\Accounts\Application\NetWorthContributionView;
use App\Module\Accounts\Application\NetWorthScopeTooLarge;
use App\Module\Accounts\Application\ResolveNetWorthContributions;
use App\Module\Accounts\Domain\CalendarMonth;
use App\Module\Accounts\Domain\NetWorthContribution;
use App\Module\Foundation\Application\CallerWorkspace;
use App\Module\Foundation\Domain\ExactDecimal;
use App\Module\Portfolio\Application\ReadMonthlyPortfolioCosts;
use App\Module\Transactions\Application\ReadTransactionSummaries;

/**
 * The account, wealth and totals recap of one month.
 *
 * It composes, it does not recompute: the account rows, group subtotals and
 * shares come from the same exclusive roll-up the net-worth aggregate
 * publishes, and the movement totals come from the monthly projection. Only
 * the N−1 value of each account is read here, because the aggregate publishes
 * the compared day as a single figure rather than account by account.
 */
final readonly class ReadMonthlyRecap
{
    public function __construct(
        private CallerWorkspace $caller,
        private ReadMonthlyProjection $projection,
        private ResolveNetWorthContributions $contributions,
        private ReadTransactionSummaries $transactionSummaries,
        private ReadMonthlyPortfolioCosts $portfolioCosts,
    ) {
    }

    public function __invoke(string $requestedMonth, bool $includeUpcoming = false): MonthlyRecapView
    {
        $projection = ($this->projection)($requestedMonth, $includeUpcoming);
        $workspace = $this->caller->resolve();

        $comparedOn = new \DateTimeImmutable($projection->netWorthComparedOn, new \DateTimeZone('UTC'));
        try {
            $previous = $this->contributions->on($workspace, [$comparedOn]);
        } catch (NetWorthScopeTooLarge $exception) {
            throw new MonthlyProjectionScopeTooLarge('The monthly recap scope exceeds its bounds.', previous: $exception);
        }
        $previousByAccount = [];
        foreach ($previous->on($comparedOn) as $contribution) {
            $previousByAccount[$contribution->accountId] = $contribution;
        }
        $sourceTransactionsById = [];
        foreach (($this->transactionSummaries)($workspace, self::sourceTransactionIds($projection)) as $transaction) {
            $sourceTransactionsById[$transaction->id] = $transaction;
        }

        $accounts = array_map(
            static fn (NetWorthContributionView $current): MonthlyRecapAccountView => MonthlyRecapAccountView::of(
                $current,
                self::previousOf($previousByAccount, $current->accountId),
            ),
            array_values(array_filter(
                $projection->netWorth->contributions,
                static fn (NetWorthContributionView $current): bool => !self::leftEmptyBefore(
                    $projection,
                    $current,
                    self::previousOf($previousByAccount, $current->accountId),
                ),
            )),
        );

        return new MonthlyRecapView(
            month: $projection->month,
            previousAsOf: $projection->netWorthComparedOn,
            currentAsOf: $projection->netWorthAsOf,
            provisional: $projection->provisional,
            state: $projection->state,
            quality: $projection->netWorth->quality,
            accounts: $accounts,
            groups: $projection->netWorth->allocation,
            netWorth: MonthlyRecapNetWorthView::of($projection->netWorth),
            totals: MonthlyRecapTotalsView::of($projection, $sourceTransactionsById),
            metricPolicy: $projection->metricPolicy,
            portfolioCosts: ($this->portfolioCosts)($workspace, CalendarMonth::fromString($projection->month)),
            includesUpcoming: $projection->includesUpcoming,
            upcomingCount: $projection->upcomingCount,
        );
    }

    /** @return list<string> */
    private static function sourceTransactionIds(MonthlyProjectionView $projection): array
    {
        $ids = [];
        foreach ($projection->expensesByAxis as $metric) {
            foreach ($metric->sourceTransactionIds as $id) {
                $ids[$id] = true;
            }
        }
        foreach ($projection->recapCategories() as $category) {
            foreach ($category->metric->sourceTransactionIds as $id) {
                $ids[$id] = true;
            }
        }

        $uniqueIds = array_keys($ids);
        sort($uniqueIds, SORT_STRING);

        return $uniqueIds;
    }

    /**
     * An account that closed before the month began is only read for its N−1 value. Once that value
     * is exactly zero the row explains nothing any more; any other one, unknown included, stays so the
     * compared column still adds up.
     */
    private static function leftEmptyBefore(MonthlyProjectionView $projection, NetWorthContributionView $current, ?NetWorthContribution $previous): bool
    {
        return !$current->eligible
            && null !== $previous?->amount
            && ExactDecimal::isZero($previous->amount->value)
            && !array_any($projection->accounts, static fn (MonthlyAccountView $account): bool => $account->id === $current->accountId);
    }

    /** @param array<string, NetWorthContribution> $previousByAccount */
    private static function previousOf(array $previousByAccount, string $accountId): ?NetWorthContribution
    {
        return $previousByAccount[$accountId] ?? null;
    }
}
