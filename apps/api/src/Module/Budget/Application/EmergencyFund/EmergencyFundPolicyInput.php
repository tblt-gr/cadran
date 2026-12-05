<?php

declare(strict_types=1);

namespace App\Module\Budget\Application\EmergencyFund;

final readonly class EmergencyFundPolicyInput
{
    /**
     * @param list<string>      $essentialCategoryIds
     * @param list<string>|null $accountIds           null keeps the current membership
     */
    public function __construct(
        public string $essentialMode,
        public array $essentialCategoryIds,
        public string $referenceMode,
        public ?int $trailingMonths,
        public string $targetMonths,
        public int $expectedVersion,
        public string $targetMode = 'MONTHS',
        public ?string $targetAmount = null,
        public ?string $targetAssetCode = null,
        public ?string $targetRatio = null,
        public ?array $accountIds = null,
    ) {
    }
}
