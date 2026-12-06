<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\ExactDecimal;

final class MonthlyLedgerCalculator
{
    public static function validTransfer(MonthlySavingsTransfer $pair): bool
    {
        return !$pair->voided
            && 'BOOKED' === $pair->sourceState
            && self::wellFormedTransfer($pair);
    }

    public static function wellFormedTransfer(MonthlySavingsTransfer $pair): bool
    {
        if ($pair->voided) {
            return true;
        }
        if (null === $pair->sourceTransactionId || null === $pair->targetTransactionId
            || null === $pair->sourceAccountId || null === $pair->targetAccountId
            || null === $pair->sourceAmount || null === $pair->targetAmount
            || null === $pair->sourceAsset || null === $pair->targetAsset
            || null === $pair->sourceState || $pair->sourceState !== $pair->targetState
            || !in_array($pair->sourceState, ['BOOKED', 'PENDING', 'VOIDED', 'REJECTED'], true)
            || null === $pair->sourceBookedOn || $pair->sourceBookedOn !== $pair->targetBookedOn
            || !$pair->sourceAsset->equals($pair->targetAsset)
            || !$pair->sourceAmount->isNegative() || $pair->targetAmount->isNegative()
        ) {
            return false;
        }

        return ExactDecimal::isZero(ExactDecimal::add($pair->sourceAmount, $pair->targetAmount));
    }

    /**
     * One source per transaction. `$categoryId` is one category, or the list of a category and all
     * its descendants (a roll-up): a transaction split across several of them counts once, for the
     * exact sum of the selected splits.
     *
     * @param list<MonthlyLedgerEntry> $entries
     * @param string|list<string>      $categoryId
     *
     * @return list<MonthlyLedgerSource>
     */
    public static function categorySources(
        array $entries,
        string $categoryType,
        string|array $categoryId,
        ?string $axis,
    ): array {
        $categoryIds = (array) $categoryId;
        $sources = [];
        foreach ($entries as $entry) {
            if (!self::matchesType($entry->kind, $categoryType)) {
                continue;
            }

            $selected = array_filter(
                $entry->splits,
                static fn (MonthlySplit $split): bool => in_array($split->categoryId, $categoryIds, true)
                    && ('EXPENSE' !== $categoryType || null === $axis || in_array($axis, $split->analyticAxes, true)),
            );
            if ([] === $selected) {
                continue;
            }

            $amount = DecimalValue::zero();
            foreach ($selected as $split) {
                $amount = ExactDecimal::add($amount, $split->amount);
            }
            $sources[] = new MonthlyLedgerSource(
                $entry->id,
                $entry->id,
                $entry->bookedOn,
                $entry->label,
                $amount,
                $entry->asset,
            );
        }

        usort($sources, static fn (MonthlyLedgerSource $left, MonthlyLedgerSource $right): int => [
            $right->bookedOn->format('Y-m-d'),
            $right->id,
        ] <=> [
            $left->bookedOn->format('Y-m-d'),
            $left->id,
        ]);

        return $sources;
    }

    /**
     * One source per booked unsplit expense, fee or refund: the movements the recap counts as
     * uncategorized spending, signed as the ledger holds them.
     *
     * @param list<MonthlyLedgerEntry> $entries
     *
     * @return list<MonthlyLedgerSource>
     */
    public static function uncategorizedSources(array $entries): array
    {
        $sources = [];
        foreach ($entries as $entry) {
            if ([] !== $entry->splits || !MonthlyProjectionCalculator::contributesToBudgetExpenses($entry->kind)) {
                continue;
            }
            $sources[] = new MonthlyLedgerSource($entry->id, $entry->id, $entry->bookedOn, $entry->label, $entry->amount, $entry->asset);
        }

        return $sources;
    }

    /** @param list<MonthlyLedgerSource> $sources */
    public static function total(array $sources, bool $invert): MonthlyLedgerTotal
    {
        if ([] === $sources) {
            return new MonthlyLedgerTotal(null, null, 'NO_MOVEMENTS', 0, false);
        }

        $assets = [];
        foreach ($sources as $source) {
            $assets[$source->asset->toString()] = $source->asset;
        }
        if (1 !== count($assets)) {
            return new MonthlyLedgerTotal(null, null, 'MIXED_ASSETS', count($sources), true);
        }

        $value = DecimalValue::zero();
        foreach ($sources as $source) {
            $value = ExactDecimal::add($value, $source->amount);
        }
        if ($invert) {
            $value = ExactDecimal::negate($value);
        }

        return new MonthlyLedgerTotal($value, array_values($assets)[0], null, count($sources), true);
    }

    private static function matchesType(MonthlyMovementKind $kind, string $categoryType): bool
    {
        return match ($categoryType) {
            'INCOME' => MonthlyMovementKind::INCOME === $kind,
            'EXPENSE' => MonthlyProjectionCalculator::contributesToBudgetExpenses($kind),
            default => false,
        };
    }
}
