<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\ExactDecimal;

/** Splits the savings node of a flow by destination account. */
final class MonthlyFlowSavingsSplit
{
    /**
     * One child per destination account and the rest left on the current account, which carries the rounding
     * residue of an average. Transfers above the savings are not split: no figure is invented.
     *
     * @param list<MonthlyFlowTransfer> $transfers
     * @param list<MonthlyFlowTransfer> $periodTransfers the sums behind the averages, empty otherwise
     * @param list<MonthlyFlowNode>     $nodes
     * @param list<MonthlyFlowLink>     $links
     *
     * @return bool whether the transfers exceed the savings
     */
    public static function draw(DecimalValue $savings, ?DecimalValue $periodSavings, array $transfers, array $periodTransfers, int $column, array &$nodes, array &$links): bool
    {
        if ([] === $transfers) {
            return false;
        }
        $transferred = ExactDecimal::sum(...array_map(static fn (MonthlyFlowTransfer $transfer): DecimalValue => $transfer->amount, $transfers));
        if (1 === $transferred->compareTo($savings)) {
            return true;
        }
        foreach ($transfers as $index => $transfer) {
            $id = 's:'.$transfer->accountId;
            $nodes[] = new MonthlyFlowNode($id, $column, MonthlyFlowNode::KIND_SAVINGS, MonthlyFlowNode::ROLE_SAVINGS_ACCOUNT, $transfer->label, null, null);
            $links[] = new MonthlyFlowLink('savings', $id, $transfer->amount, isset($periodTransfers[$index]) ? $periodTransfers[$index]->amount : null);
        }
        $remainder = ExactDecimal::subtract($savings, $transferred);
        if (1 === $remainder->compareTo(DecimalValue::zero())) {
            $periodRemainder = null;
            if (null !== $periodSavings) {
                $periodRemainder = ExactDecimal::subtract($periodSavings, ExactDecimal::sum(...array_map(static fn (MonthlyFlowTransfer $transfer): DecimalValue => $transfer->amount, $periodTransfers)));
                $periodRemainder = $periodRemainder->isNegative() ? DecimalValue::zero() : $periodRemainder;
            }
            $nodes[] = new MonthlyFlowNode('s:remainder', $column, MonthlyFlowNode::KIND_SAVINGS, MonthlyFlowNode::ROLE_SAVINGS_REMAINDER, null, null, null);
            $links[] = new MonthlyFlowLink('savings', 's:remainder', $remainder, $periodRemainder);
        }

        return false;
    }
}
