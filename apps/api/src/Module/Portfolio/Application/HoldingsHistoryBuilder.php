<?php

declare(strict_types=1);

namespace App\Module\Portfolio\Application;

use App\Module\Foundation\Domain\ExactDecimal;
use App\Module\Portfolio\Domain\Valuation\Valuation;
use App\Module\Portfolio\Domain\Valuation\ValuationCompleteness;
use App\Module\Portfolio\Domain\Valuation\ValuationDetail;

/**
 * Pure value-over-time series of the investment accounts or instruments. A date holds, per account,
 * the latest active valuation on or before it (step after, nothing interpolated); sums are exact decimals.
 *
 * @phpstan-type Series array{key: string, kind: string, label: string, accountId: ?string, primaryGroupId: ?string, values: list<?string>}
 */
final class HoldingsHistoryBuilder
{
    public const int MAX_DATES = 240;
    public const int MAX_SERIES = 60;
    public const string UNSPLIT = 'UNSPLIT';
    public const string UNSPLIT_LABEL = 'Comptes valorisés en total';

    /**
     * @param list<HoldingsHistoryAccount> $accounts        in label order
     * @param array<string, string>        $instrumentNames by instrument identifier
     * @param string|null                  $from            first day kept, Y-m-d: earlier valuations only carry forward
     *
     * @return array{dates: list<string>, series: list<Series>, truncated: bool}
     */
    public static function build(string $by, array $accounts, array $instrumentNames, ?string $from): array
    {
        $all = [];
        foreach ($accounts as $account) {
            foreach ($account->valuations as $valuation) {
                $day = $valuation->valuedOn->format('Y-m-d');
                if (null === $from || $day >= $from) {
                    $all[$day] = true;
                }
            }
        }
        $dates = array_keys($all);
        sort($dates);
        $truncated = count($dates) > self::MAX_DATES;
        $dates = array_slice($dates, -self::MAX_DATES);

        $current = self::currentByDate($accounts, $dates);
        $series = 'ACCOUNT' === $by ? self::accountSeries($accounts, $dates, $current) : self::instrumentSeries($accounts, $dates, $current, $instrumentNames);
        if (count($series) > self::MAX_SERIES) {
            throw new HoldingsTooLarge('The holdings history spans more series than the read bound.');
        }

        return ['dates' => $dates, 'series' => $series, 'truncated' => $truncated];
    }

    /**
     * @param list<HoldingsHistoryAccount> $accounts
     * @param list<string>                 $dates
     *
     * @return array<string, list<?Valuation>> account identifier => the valuation in force at each date
     */
    private static function currentByDate(array $accounts, array $dates): array
    {
        $current = [];
        foreach ($accounts as $account) {
            $valuations = $account->valuations;
            usort($valuations, static fn (Valuation $left, Valuation $right): int => $left->valuedOn <=> $right->valuedOn);
            $position = 0;
            $latest = null;
            foreach ($dates as $date) {
                while (isset($valuations[$position]) && $valuations[$position]->valuedOn->format('Y-m-d') <= $date) {
                    $latest = $valuations[$position++];
                }
                $current[$account->accountId][] = $latest;
            }
        }

        return $current;
    }

    /**
     * @param list<HoldingsHistoryAccount>    $accounts
     * @param list<string>                    $dates
     * @param array<string, list<?Valuation>> $current
     *
     * @return list<Series>
     */
    private static function accountSeries(array $accounts, array $dates, array $current): array
    {
        $series = [];
        foreach ($accounts as $account) {
            if ([] === $account->valuations) {
                continue;
            }
            $values = [];
            foreach ($current[$account->accountId] ?? [] as $valuation) {
                $values[] = null === $valuation || ValuationCompleteness::PARTIAL === $valuation->completeness ? null : $valuation->securitiesValue?->toString();
            }
            $series[] = ['key' => $account->accountId, 'kind' => 'ACCOUNT', 'label' => $account->label,
                'accountId' => $account->accountId, 'primaryGroupId' => $account->primaryGroupId, 'values' => $values];
        }

        return $series;
    }

    /**
     * @param list<HoldingsHistoryAccount>    $accounts
     * @param list<string>                    $dates
     * @param array<string, list<?Valuation>> $current
     * @param array<string, string>           $names
     *
     * @return list<Series>
     */
    private static function instrumentSeries(array $accounts, array $dates, array $current, array $names): array
    {
        /** @var array<string, array<int, ?string>> $lines */
        $lines = [];
        /** @var array<int, ?string> $unsplit */
        $unsplit = [];
        $unsplitSeen = false;
        foreach (array_keys($dates) as $index) {
            $sums = [];
            $unsplitSum = ['sum' => '0', 'null' => false, 'seen' => false];
            foreach ($accounts as $account) {
                $valuation = $current[$account->accountId][$index] ?? null;
                if (null === $valuation) {
                    continue;
                }
                if (ValuationCompleteness::PARTIAL === $valuation->completeness || ValuationDetail::TOTAL === $valuation->detail) {
                    $unsplitSum = self::add($unsplitSum, ValuationCompleteness::PARTIAL === $valuation->completeness ? null : $valuation->securitiesValue?->toString());
                    continue;
                }
                foreach ($valuation->positions as $position) {
                    if (ExactDecimal::isZero($position->quantity)) {
                        continue;
                    }
                    $sums[$position->instrumentId] = self::add($sums[$position->instrumentId] ?? ['sum' => '0', 'null' => false, 'seen' => false], $position->marketValue?->toString());
                }
            }
            foreach ($sums as $instrumentId => $sum) {
                $lines[$instrumentId] ??= array_fill(0, $index, null);
                $lines[$instrumentId][$index] = self::value($sum);
            }
            foreach ($lines as $instrumentId => $values) {
                $lines[$instrumentId][$index] ??= null;
            }
            $unsplit[$index] = self::value($unsplitSum);
            $unsplitSeen = $unsplitSeen || $unsplitSum['seen'];
        }

        $series = [];
        foreach ($lines as $instrumentId => $values) {
            $series[] = ['key' => (string) $instrumentId, 'kind' => 'INSTRUMENT', 'label' => $names[$instrumentId] ?? (string) $instrumentId,
                'accountId' => null, 'primaryGroupId' => null, 'values' => array_values($values)];
        }
        usort($series, static fn (array $left, array $right): int => HoldingsAggregator::labelKey($left['label']) <=> HoldingsAggregator::labelKey($right['label']) ?: strcmp($left['key'], $right['key']));
        if ($unsplitSeen) {
            $series[] = ['key' => self::UNSPLIT, 'kind' => self::UNSPLIT, 'label' => self::UNSPLIT_LABEL,
                'accountId' => null, 'primaryGroupId' => null, 'values' => array_values($unsplit)];
        }

        return $series;
    }

    /**
     * @param array{sum: string, null: bool, seen: bool} $accumulator
     *
     * @return array{sum: string, null: bool, seen: bool}
     */
    private static function add(array $accumulator, ?string $value): array
    {
        if (null === $value) {
            return ['sum' => $accumulator['sum'], 'null' => true, 'seen' => true];
        }

        return ['sum' => ExactDecimal::addForResponse($accumulator['sum'], $value), 'null' => $accumulator['null'], 'seen' => true];
    }

    /** @param array{sum: string, null: bool, seen: bool} $accumulator */
    private static function value(array $accumulator): ?string
    {
        return $accumulator['seen'] && !$accumulator['null'] ? $accumulator['sum'] : null;
    }
}
