<?php

declare(strict_types=1);

namespace App\Module\Transactions\Application;

/**
 * One previous entry that matches the typed label. For a transfer it is the source leg:
 * `accountId` and `amount` are those of the source, `targetAccountId` and `targetAmount` those of the target.
 */
final readonly class SuggestionCandidate
{
    public function __construct(
        public string $id,
        public string $label,
        public string $nature,
        public string $accountId,
        public ?string $counterparty,
        public string $amount,
        public string $assetCode,
        public string $bookedOn,
        public ?string $targetAccountId = null,
        public ?string $targetAmount = null,
        public ?string $targetAssetCode = null,
    ) {
    }
}
