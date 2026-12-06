<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\ExactDecimal;

/**
 * Builds the money flow of a month or of a period: the income sources (one node per lowest level
 * income category), a central total, then the expense tree level by level
 * and the savings, split by destination account, or the draw on savings. Every amount is rolled up
 * here, exactly, so the width of a node is always the sum of its outgoing flows. Unsplit spending
 * is one level 1 node of its own, never folded into "Autres".
 */
final class MonthlyFlowBuilder
{
    public const int MAX_NODES = 500;
    public const int MAX_EXPENSE_LEVELS = 8;
    /** A category under this share of the income is folded with its siblings. */
    public const int MERGE_PERCENT = 2;
    public const string UNCATEGORIZED_ID = 'e:uncategorized';

    /**
     * `$averagedOver` draws the monthly average over that many months. The nodes, their order and
     * the merge are decided on the sums, so both views show the same diagram; each booked amount is
     * then divided (scale 24, HALF_UP) and rolled up again, and the savings or the draw on savings
     * is the difference of the averaged figures, which carries the rounding residual.
     *
     * @param list<MonthlyFlowCategory> $income        a null or non-positive amount draws nothing
     * @param list<MonthlyFlowCategory> $expenses      net of refunds; a negative amount flows back as a refund source
     * @param DecimalValue|null         $uncategorized net unsplit spending of the period; negative when refunds exceed it, flowing back
     * @param list<MonthlyFlowTransfer> $transfers     positive net amounts received by the accounts of the savings side over the period
     */
    public static function build(array $income, array $expenses, ?int $averagedOver = null, ?DecimalValue $uncategorized = null, array $transfers = []): MonthlyFlowGraph
    {
        if (null !== $averagedOver && $averagedOver < 1) {
            throw new \InvalidArgumentException('An average needs at least one month.');
        }
        $incomeRoots = self::forest($income, 'i');
        $incomeTotal = self::rolled($incomeRoots);
        $expenseRoots = self::fold(self::forest($expenses, 'e'), $incomeTotal, 'root');
        $refunds = array_values(array_filter($expenses, static fn (MonthlyFlowCategory $category): bool => $category->direct?->isNegative() ?? false));
        $refunded = array_map(static function (MonthlyFlowCategory $category): DecimalValue {
            assert(null !== $category->direct);

            return $category->direct;
        }, $refunds);
        // Net expenses, exactly as the ledger rows add up: a net refund lowers them.
        $uncategorized ??= DecimalValue::zero();
        $expenseTotal = ExactDecimal::sum(self::rolled($expenseRoots), ExactDecimal::sum(...$refunded), $uncategorized);
        $periodIncome = null;
        $periodUncategorized = null;
        $periodExpenses = null;
        $periodRefunded = [];
        $periodTransfers = [];
        if (null !== $averagedOver) {
            $months = DecimalValue::fromString((string) $averagedOver);
            [$periodIncome, $periodExpenses, $periodRefunded, $periodUncategorized] = [$incomeTotal, $expenseTotal, $refunded, $uncategorized];
            $uncategorized = ExactDecimal::divide($uncategorized, $months);
            $periodTransfers = $transfers;
            $transfers = array_map(static fn (MonthlyFlowTransfer $transfer): MonthlyFlowTransfer => new MonthlyFlowTransfer($transfer->accountId, $transfer->label, ExactDecimal::divide($transfer->amount, $months)), $transfers);
            $incomeRoots = array_map(static fn (MonthlyFlowTreeNode $node): MonthlyFlowTreeNode => $node->averaged($months), $incomeRoots);
            $expenseRoots = array_map(static fn (MonthlyFlowTreeNode $node): MonthlyFlowTreeNode => $node->averaged($months), $expenseRoots);
            $refunded = array_map(static fn (DecimalValue $amount): DecimalValue => ExactDecimal::divide($amount, $months), $refunded);
            $incomeTotal = self::rolled($incomeRoots);
            $expenseTotal = ExactDecimal::sum(self::rolled($expenseRoots), ExactDecimal::sum(...$refunded), $uncategorized);
        }
        if ([] === $incomeRoots && [] === $expenseRoots && [] === $refunds && ExactDecimal::isZero($uncategorized) && ExactDecimal::isZero($periodUncategorized ?? DecimalValue::zero())) {
            return new MonthlyFlowGraph([], [], [], $incomeTotal, $expenseTotal, $periodIncome, $periodExpenses);
        }

        $incomeDepth = 1;
        $nodes = [new MonthlyFlowNode('total', $incomeDepth, MonthlyFlowNode::KIND_TOTAL, MonthlyFlowNode::ROLE_TOTAL, null, null, null)];
        $links = [];
        $merged = [];
        foreach ($incomeRoots as $root) {
            self::emitIncomeSources($root, $nodes, $links);
        }
        foreach ($expenseRoots as $root) {
            self::emitExpense($root, 1, $incomeDepth, 'total', $nodes, $links, $merged);
        }
        foreach ($refunds as $index => $refund) {
            $id = 'e:'.$refund->id.':refund';
            $nodes[] = new MonthlyFlowNode($id, $incomeDepth - 1, MonthlyFlowNode::KIND_INCOME, MonthlyFlowNode::ROLE_REFUND, $refund->label, $refund->color, $refund->id);
            $links[] = new MonthlyFlowLink($id, 'total', ExactDecimal::negate($refunded[$index]), isset($periodRefunded[$index]) ? ExactDecimal::negate($periodRefunded[$index]) : null);
        }
        if (!ExactDecimal::isZero($uncategorized)) {
            $flowsBack = $uncategorized->isNegative();
            $id = $flowsBack ? self::UNCATEGORIZED_ID.':refund' : self::UNCATEGORIZED_ID;
            $periodAmount = null === $periodUncategorized ? null : ($flowsBack ? ExactDecimal::negate($periodUncategorized) : $periodUncategorized);
            if ($flowsBack) {
                $nodes[] = new MonthlyFlowNode($id, $incomeDepth - 1, MonthlyFlowNode::KIND_INCOME, MonthlyFlowNode::ROLE_UNCATEGORIZED_REFUND, null, null, null);
                $links[] = new MonthlyFlowLink($id, 'total', ExactDecimal::negate($uncategorized), $periodAmount);
            } else {
                $nodes[] = new MonthlyFlowNode($id, $incomeDepth + 1, MonthlyFlowNode::KIND_EXPENSE, MonthlyFlowNode::ROLE_UNCATEGORIZED, null, null, null);
                $links[] = new MonthlyFlowLink('total', $id, $uncategorized, $periodAmount);
            }
        }

        $balance = ExactDecimal::subtract($incomeTotal, $expenseTotal);
        $exceed = false;
        $periodBalance = isset($periodIncome, $periodExpenses) ? ExactDecimal::subtract($periodIncome, $periodExpenses) : null;
        if ($balance->isNegative()) {
            $nodes[] = new MonthlyFlowNode('deficit', $incomeDepth - 1, MonthlyFlowNode::KIND_DEFICIT, MonthlyFlowNode::ROLE_DEFICIT, null, null, null);
            $links[] = new MonthlyFlowLink('deficit', 'total', ExactDecimal::negate($balance), null === $periodBalance ? null : ExactDecimal::negate($periodBalance));
        } elseif (!ExactDecimal::isZero($balance)) {
            $nodes[] = new MonthlyFlowNode('savings', $incomeDepth + 1, MonthlyFlowNode::KIND_SAVINGS, MonthlyFlowNode::ROLE_SAVINGS, null, null, null);
            $links[] = new MonthlyFlowLink('total', 'savings', $balance, $periodBalance);
            $exceed = MonthlyFlowSavingsSplit::draw($balance, $periodBalance, $transfers, $periodTransfers, $incomeDepth + 2, $nodes, $links);
        }
        if (count($nodes) > self::MAX_NODES) {
            throw new MonthlyFlowTooLarge('The money flow exceeds its node bound.');
        }

        return new MonthlyFlowGraph($nodes, $links, $merged, $incomeTotal, $expenseTotal, $periodIncome, $periodExpenses, $exceed);
    }

    /** @param list<MonthlyFlowTreeNode> $nodes */
    private static function rolled(array $nodes): DecimalValue
    {
        return ExactDecimal::sum(...array_map(static fn (MonthlyFlowTreeNode $node): DecimalValue => $node->rolled, $nodes));
    }

    /**
     * @param list<MonthlyFlowCategory> $categories
     *
     * @return list<MonthlyFlowTreeNode>
     */
    private static function forest(array $categories, string $prefix): array
    {
        $byId = [];
        foreach ($categories as $category) {
            $byId[$category->id] = $category;
        }
        $children = [];
        foreach ($byId as $category) {
            $parent = null !== $category->parentId && isset($byId[$category->parentId]) ? $category->parentId : '';
            $children[$parent][] = $category;
        }
        $roots = [];
        foreach ($children[''] ?? [] as $root) {
            $node = self::tree($root, $children, $prefix, 1, [$root->id => true]);
            if (null !== $node) {
                $roots[] = $node;
            }
        }

        return self::ordered($roots);
    }

    /**
     * @param array<string, list<MonthlyFlowCategory>> $children
     * @param array<string, true>                      $path
     */
    private static function tree(MonthlyFlowCategory $category, array $children, string $prefix, int $depth, array $path): ?MonthlyFlowTreeNode
    {
        $zero = DecimalValue::zero();
        $direct = null !== $category->direct && 1 === $category->direct->compareTo($zero) ? $category->direct : $zero;
        $nodes = [];
        $rolled = $direct;
        foreach ($children[$category->id] ?? [] as $child) {
            if (isset($path[$child->id])) {
                continue;
            }
            $node = self::tree($child, $children, $prefix, $depth + 1, $path + [$child->id => true]);
            if (null !== $node) {
                $nodes[] = $node;
                $rolled = ExactDecimal::add($rolled, $node->rolled);
            }
        }
        if (ExactDecimal::isZero($rolled)) {
            return null;
        }
        if ($depth > self::MAX_EXPENSE_LEVELS) {
            throw new MonthlyFlowTooLarge('The money flow exceeds its depth bound.');
        }

        return new MonthlyFlowTreeNode($prefix.':'.$category->id, $category->label, $category->color, $category->id, $direct, $rolled, self::ordered($nodes));
    }

    /**
     * @param list<MonthlyFlowTreeNode> $nodes
     *
     * @return list<MonthlyFlowTreeNode>
     */
    private static function ordered(array $nodes): array
    {
        usort($nodes, static fn (MonthlyFlowTreeNode $left, MonthlyFlowTreeNode $right): int => [
            $right->rolled->compareTo($left->rolled),
            (string) $left->label,
            $left->id,
        ] <=> [0, (string) $right->label, $right->id]);

        return $nodes;
    }

    /**
     * Folds the siblings under the merge threshold into one "Autres", at their own level.
     *
     * @param list<MonthlyFlowTreeNode> $nodes
     *
     * @return list<MonthlyFlowTreeNode>
     */
    private static function fold(array $nodes, DecimalValue $income, string $parent): array
    {
        $small = [];
        $kept = [];
        foreach ($nodes as $node) {
            $isSmall = 1 === $income->compareTo(DecimalValue::zero())
                && -1 === ExactDecimal::multiply($node->rolled, DecimalValue::fromString('100'))->compareTo(ExactDecimal::multiply($income, DecimalValue::fromString((string) self::MERGE_PERCENT)));
            if ($isSmall) {
                $small[] = $node;
                continue;
            }
            $kept[] = new MonthlyFlowTreeNode(
                $node->id,
                $node->label,
                $node->color,
                $node->categoryId,
                $node->direct,
                $node->rolled,
                self::fold($node->children, $income, $node->id),
            );
        }
        if (count($small) >= 2) {
            $kept[] = new MonthlyFlowTreeNode(
                'e:others:'.$parent,
                null,
                null,
                null,
                DecimalValue::zero(),
                ExactDecimal::sum(...array_map(static fn (MonthlyFlowTreeNode $node): DecimalValue => $node->rolled, $small)),
                [],
                array_map(static fn (MonthlyFlowTreeNode $node): MonthlyFlowMergedCategory => new MonthlyFlowMergedCategory('e:others:'.$parent, (string) $node->categoryId, (string) $node->label, $node->rolled), $small),
            );
        } else {
            array_push($kept, ...$small);
            $kept = self::ordered($kept);
        }

        return $kept;
    }

    /**
     * One source per lowest level income category. An amount booked on a category that also has
     * sub-categories is a source of its own, so the sources still add up to the income.
     *
     * @param list<MonthlyFlowNode> $nodes
     * @param list<MonthlyFlowLink> $links
     */
    private static function emitIncomeSources(MonthlyFlowTreeNode $node, array &$nodes, array &$links): void
    {
        if ([] === $node->children) {
            $nodes[] = new MonthlyFlowNode($node->id, 0, MonthlyFlowNode::KIND_INCOME, MonthlyFlowNode::ROLE_CATEGORY, $node->label, $node->color, $node->categoryId);
            $links[] = new MonthlyFlowLink($node->id, 'total', $node->rolled, $node->periodRolled);

            return;
        }
        if ($node->hasDirectNode()) {
            $id = $node->id.':direct';
            $nodes[] = new MonthlyFlowNode($id, 0, MonthlyFlowNode::KIND_INCOME, MonthlyFlowNode::ROLE_DIRECT, $node->label, $node->color, $node->categoryId);
            $links[] = new MonthlyFlowLink($id, 'total', $node->direct, $node->periodDirect);
        }
        foreach ($node->children as $child) {
            self::emitIncomeSources($child, $nodes, $links);
        }
    }

    /**
     * @param list<MonthlyFlowNode>           $nodes
     * @param list<MonthlyFlowLink>           $links
     * @param list<MonthlyFlowMergedCategory> $merged
     */
    private static function emitExpense(MonthlyFlowTreeNode $node, int $level, int $incomeDepth, string $source, array &$nodes, array &$links, array &$merged): void
    {
        $column = $incomeDepth + $level;
        $role = $node->isOthers() ? MonthlyFlowNode::ROLE_OTHERS : MonthlyFlowNode::ROLE_CATEGORY;
        $nodes[] = new MonthlyFlowNode($node->id, $column, MonthlyFlowNode::KIND_EXPENSE, $role, $node->label, $node->color, $node->categoryId);
        $links[] = new MonthlyFlowLink($source, $node->id, $node->rolled, $node->periodRolled);
        array_push($merged, ...$node->folded);
        if ($node->hasDirectNode()) {
            $nodes[] = new MonthlyFlowNode($node->id.':direct', $column + 1, MonthlyFlowNode::KIND_EXPENSE, MonthlyFlowNode::ROLE_DIRECT, $node->label, $node->color, $node->categoryId);
            $links[] = new MonthlyFlowLink($node->id, $node->id.':direct', $node->direct, $node->periodDirect);
        }
        foreach ($node->children as $child) {
            self::emitExpense($child, $level + 1, $incomeDepth, $node->id, $nodes, $links, $merged);
        }
    }
}
