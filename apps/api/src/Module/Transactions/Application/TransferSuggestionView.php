<?php

declare(strict_types=1);

namespace App\Module\Transactions\Application;

/**
 * @phpstan-type Money array{value: string, assetCode: string}
 */
final readonly class TransferSuggestionView
{
    /**
     * @param Money                              $sourceAmount
     * @param Money|null                         $targetAmount
     * @param array{min: Money, max: Money}|null $amountVariation
     */
    public function __construct(
        public string $label,
        public ?string $sourceAccountId,
        public ?string $targetAccountId,
        public array $sourceAmount,
        public ?array $targetAmount,
        public ?array $amountVariation,
        public int $occurrences,
        public string $lastBookedOn,
    ) {
    }
}
