<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\ExactDecimal;

/** A category of the flow with its roll-up: its own amount plus everything below it. */
final readonly class MonthlyFlowTreeNode
{
    /**
     * @param list<self>                      $children
     * @param list<MonthlyFlowMergedCategory> $folded   the categories an "Autres" node stands for, empty otherwise
     */
    public function __construct(
        public string $id,
        public ?string $label,
        public ?string $color,
        public ?string $categoryId,
        public DecimalValue $direct,
        public DecimalValue $rolled,
        public array $children,
        public array $folded = [],
        public ?DecimalValue $periodDirect = null,
        public ?DecimalValue $periodRolled = null,
    ) {
    }

    /**
     * The same node per month: each booked amount is divided, then rolled up again, so a node stays
     * the exact sum of its flows. The sums over the period are kept beside the averages.
     */
    public function averaged(DecimalValue $months): self
    {
        $children = array_map(static fn (self $child): self => $child->averaged($months), $this->children);
        $folded = array_map(static fn (MonthlyFlowMergedCategory $merged): MonthlyFlowMergedCategory => $merged->averaged($months), $this->folded);
        $direct = ExactDecimal::divide($this->direct, $months);
        $rolled = ExactDecimal::sum(
            $direct,
            ...array_map(static fn (self $child): DecimalValue => $child->rolled, $children),
            ...array_map(static fn (MonthlyFlowMergedCategory $merged): DecimalValue => $merged->amount, $folded),
        );

        return new self($this->id, $this->label, $this->color, $this->categoryId, $direct, $rolled, $children, $folded, $this->direct, $this->rolled);
    }

    public function isOthers(): bool
    {
        return null === $this->categoryId;
    }

    public function depth(): int
    {
        $below = 0;
        foreach ($this->children as $child) {
            $below = max($below, $child->depth());
        }
        if ([] !== $this->children && $this->hasDirectNode()) {
            $below = max($below, 1);
        }

        return 1 + $below;
    }

    /** An amount booked on a category that also has children is drawn apart, so a width stays the sum of its flows. */
    public function hasDirectNode(): bool
    {
        return [] !== $this->children && 1 === $this->direct->compareTo(DecimalValue::zero());
    }
}
