<?php

declare(strict_types=1);

namespace App\Module\Portfolio\Application;

use App\Module\Portfolio\Domain\Valuation\Valuation;

/** One portfolio account and its active valuations, oldest first, the only input of the holdings history. */
final readonly class HoldingsHistoryAccount
{
    /** @param list<Valuation> $valuations the carried-in valuation before the range first, when there is one */
    public function __construct(
        public string $accountId,
        public string $label,
        public ?string $primaryGroupId,
        public array $valuations,
    ) {
    }
}
