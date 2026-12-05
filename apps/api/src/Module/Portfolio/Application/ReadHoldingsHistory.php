<?php

declare(strict_types=1);

namespace App\Module\Portfolio\Application;

use App\Module\Accounts\Application\ListPortfolioAccounts;
use App\Module\Foundation\Application\CallerWorkspaceContext;
use App\Module\Foundation\Application\WorkspaceCalendar;
use App\Module\Portfolio\Domain\InstrumentRepository;
use App\Module\Portfolio\Domain\Valuation\ValuationRepository;

/** The value of each portfolio account, or of each instrument across accounts, over time: the series a chart plots. */
final readonly class ReadHoldingsHistory
{
    public const array MODES = ['ACCOUNT', 'INSTRUMENT'];

    public function __construct(
        private CallerWorkspaceContext $caller,
        private ListPortfolioAccounts $accounts,
        private WorkspaceCalendar $calendar,
        private ValuationRepository $valuations,
        private InstrumentRepository $instruments,
    ) {
    }

    /** @return array<string, mixed> */
    public function __invoke(?string $by, ?string $from, ?string $to): array
    {
        if (null === $by || !in_array($by, self::MODES, true)) {
            throw new InvalidHoldingsHistoryQuery('The history grouping is ACCOUNT or INSTRUMENT.');
        }
        $fromDay = null === $from ? null : self::day($from);
        $today = $this->calendar->today();
        $toDay = null === $to ? $today : self::day($to);
        if ($toDay > $today || (null !== $fromDay && $fromDay > $toDay)) {
            throw new InvalidHoldingsHistoryQuery('The range is empty or ends in the future.');
        }

        $workspace = $this->caller->resolveContext()->workspace;
        $accounts = ($this->accounts)($workspace);
        if (count($accounts) > ListPortfolios::MAX_ACCOUNTS) {
            throw new HoldingsTooLarge('The holdings history spans more accounts than the read bound.');
        }
        $assets = array_values(array_unique(array_map(static fn ($account): string => $account->assetCode, $accounts)));
        $body = ['by' => $by, 'from' => $from, 'to' => $toDay->format('Y-m-d'), 'assetCode' => 1 === count($assets) ? $assets[0] : null,
            'reason' => count($assets) > 1 ? 'MIXED_ASSETS' : null, 'truncated' => false, 'dates' => [], 'series' => []];
        if (count($assets) > 1) {
            return $body;
        }

        $inputs = [];
        $instrumentIds = [];
        foreach ($accounts as $account) {
            $found = array_reverse($this->valuations->search($workspace, $account->id, $fromDay, $toDay, ReadPortfolioValuationHistory::MAX_POINTS + 1, 0));
            if (null !== $fromDay) {
                $carried = $this->valuations->latestActiveBefore($workspace, $account->id, $fromDay);
                if (null !== $carried) {
                    array_unshift($found, $carried);
                }
            }
            foreach ($found as $valuation) {
                foreach ($valuation->positions as $position) {
                    $instrumentIds[$position->instrumentId] = true;
                }
            }
            $inputs[] = new HoldingsHistoryAccount($account->id, $account->label, $account->primaryGroupId, $found);
        }
        $names = [];
        if ('INSTRUMENT' === $by) {
            foreach ($this->instruments->findMany($workspace, array_keys($instrumentIds)) as $instrument) {
                $names[$instrument->id] = $instrument->name;
            }
        }

        return [...$body, ...HoldingsHistoryBuilder::build($by, $inputs, $names, $fromDay?->format('Y-m-d'))];
    }

    private static function day(string $literal): \DateTimeImmutable
    {
        $date = 1 === preg_match('/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/D', $literal)
            ? \DateTimeImmutable::createFromFormat('!Y-m-d', $literal, new \DateTimeZone('UTC'))
            : false;
        if (false === $date || $date->format('Y-m-d') !== $literal) {
            throw new InvalidHoldingsHistoryQuery('A date is a real ISO 8601 calendar day.');
        }

        return $date;
    }
}
