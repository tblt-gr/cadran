<?php

declare(strict_types=1);

namespace App\Module\Reporting\UI\Http;

use App\Module\Reporting\Application\MonthlyMetricView;
use App\Module\Reporting\Application\PeriodFlowExcludedMonth;
use App\Module\Reporting\Application\PeriodFlowView;
use App\Module\Reporting\Domain\MonthlyFlowLink;
use App\Module\Reporting\Domain\MonthlyFlowMergedCategory;
use App\Module\Reporting\Domain\MonthlyFlowNode;
use Symfony\Contracts\Translation\TranslatorInterface;

/** The shape of the monthly flow, with the period, the divisor and the sums behind the averages. */
final class PeriodFlowRepresentation
{
    /** @return array<string, mixed> */
    public static function of(PeriodFlowView $view, TranslatorInterface $translator): array
    {
        return [
            'period' => ['from' => $view->from, 'to' => $view->to],
            'mode' => $view->mode,
            'incompleteMonths' => $view->incompleteMonths,
            'axis' => $view->axis,
            'monthCount' => $view->monthCount,
            'excludedMonths' => array_map(static fn (PeriodFlowExcludedMonth $month): array => [
                'month' => $month->month,
                'state' => $month->state,
            ], $view->excludedMonths),
            'state' => $view->state,
            'quality' => $view->quality,
            'pendingCount' => $view->pendingCount,
            'total' => self::figures($view->total),
            'periodTotal' => null === $view->periodTotal ? null : self::figures($view->periodTotal),
            'savingsTransfersExceed' => $view->savingsTransfersExceed,
            'nodes' => array_map(static fn (MonthlyFlowNode $node): array => MonthlyFlowRepresentation::node($node, $translator), $view->nodes),
            'links' => array_map(static fn (MonthlyFlowLink $link): array => [
                'source' => $link->source,
                'target' => $link->target,
                'amount' => $link->amount->toString(),
                'periodAmount' => $link->periodTotal?->toString(),
            ], $view->links),
            'mergedCategories' => array_map(static fn (MonthlyFlowMergedCategory $merged): array => [
                'nodeId' => $merged->nodeId,
                'categoryId' => $merged->categoryId,
                'label' => $merged->label,
                'amount' => $merged->amount->toString(),
                'periodAmount' => $merged->periodTotal?->toString(),
            ], $view->mergedCategories),
        ];
    }

    /**
     * @param array{MonthlyMetricView, MonthlyMetricView, MonthlyMetricView} $figures
     *
     * @return array<string, array{value: ?string, assetCode: ?string, reason: ?string}>
     */
    private static function figures(array $figures): array
    {
        [$income, $expenses, $balance] = array_map(MonthlyFlowRepresentation::metric(...), $figures);

        return ['income' => $income, 'expenses' => $expenses, 'balance' => $balance];
    }
}
