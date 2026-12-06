<?php

declare(strict_types=1);

namespace App\Module\Reporting\UI\Http;

use App\Module\Reporting\Application\MonthlyFlowView;
use App\Module\Reporting\Application\MonthlyMetricView;
use App\Module\Reporting\Domain\MonthlyFlowLink;
use App\Module\Reporting\Domain\MonthlyFlowMergedCategory;
use App\Module\Reporting\Domain\MonthlyFlowNode;
use Symfony\Contracts\Translation\TranslatorInterface;

final class MonthlyFlowRepresentation
{
    /** @return array<string, mixed> */
    public static function flows(MonthlyFlowView $view, TranslatorInterface $translator): array
    {
        return [
            'month' => $view->month,
            'periodStart' => $view->periodStart,
            'periodEnd' => $view->periodEnd,
            'axis' => $view->axis,
            'state' => $view->state,
            'quality' => $view->quality,
            'pendingCount' => $view->pendingCount,
            'includesUpcoming' => $view->includesUpcoming,
            'upcomingCount' => $view->upcomingCount,
            'total' => [
                'income' => self::metric($view->income),
                'expenses' => self::metric($view->expenses),
                'balance' => self::metric($view->balance),
            ],
            'savingsTransfersExceed' => $view->savingsTransfersExceed,
            'nodes' => array_map(static fn (MonthlyFlowNode $node): array => self::node($node, $translator), $view->nodes),
            'links' => array_map(static fn (MonthlyFlowLink $link): array => [
                'source' => $link->source,
                'target' => $link->target,
                'amount' => $link->amount->toString(),
            ], $view->links),
            'mergedCategories' => array_map(static fn (MonthlyFlowMergedCategory $merged): array => [
                'nodeId' => $merged->nodeId,
                'categoryId' => $merged->categoryId,
                'label' => $merged->label,
                'amount' => $merged->amount->toString(),
            ], $view->mergedCategories),
        ];
    }

    /** @return array<string, mixed> */
    public static function node(MonthlyFlowNode $node, TranslatorInterface $translator): array
    {
        $label = match ($node->role) {
            MonthlyFlowNode::ROLE_CATEGORY, MonthlyFlowNode::ROLE_SAVINGS_ACCOUNT => (string) $node->label,
            MonthlyFlowNode::ROLE_DIRECT, MonthlyFlowNode::ROLE_REFUND => $translator->trans('api.report.flow.'.$node->role, ['%label%' => (string) $node->label]),
            default => $translator->trans('api.report.flow.'.$node->role),
        };

        return [
            'id' => $node->id,
            'columnIndex' => $node->column,
            'kind' => $node->kind,
            'label' => $label,
            'color' => $node->color,
            'categoryId' => $node->categoryId,
        ];
    }

    /** @return array{value: ?string, assetCode: ?string, reason: ?string} */
    public static function metric(MonthlyMetricView $metric): array
    {
        return ['value' => $metric->value, 'assetCode' => $metric->assetCode, 'reason' => $metric->reason];
    }
}
