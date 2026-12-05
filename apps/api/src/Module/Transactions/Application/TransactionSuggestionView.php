<?php

declare(strict_types=1);

namespace App\Module\Transactions\Application;

/**
 * @phpstan-type Money array{value: string, assetCode: string}
 */
final readonly class TransactionSuggestionView
{
    /**
     * @param Money                              $amount
     * @param array{min: Money, max: Money}|null $amountVariation
     */
    public function __construct(
        public string $label,
        public string $nature,
        public ?string $accountId,
        public ?string $categoryId,
        public ?string $categoryLabel,
        public ?string $categoryColor,
        public ?string $categoryIcon,
        public ?string $counterparty,
        public array $amount,
        public ?array $amountVariation,
        public int $occurrences,
        public string $lastBookedOn,
    ) {
    }
}
