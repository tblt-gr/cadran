<?php

declare(strict_types=1);

namespace App\Module\Accounts\Application;

use App\Module\Accounts\Domain\NetWorthDelta;
use App\Module\Reference\Domain\Asset;

/**
 * The movement between the compared day of a history and one of its points. The amount and the
 * rate carry their own reason, exactly as the headline delta does.
 */
final readonly class NetWorthChangeView
{
    public function __construct(
        public ?NetWorthAmountView $amount,
        public ?string $amountReason,
        public ?string $ratePercentDisplay,
        public ?string $rateReason,
    ) {
    }

    /** `$reference` is the asset of the point: a delta with an amount shares it. */
    public static function fromDelta(NetWorthDelta $delta, ?Asset $reference): self
    {
        return new self(
            amount: NetWorthAmountView::of($delta->amount, $delta->asset, $reference),
            amountReason: $delta->amountReason?->value,
            ratePercentDisplay: NetWorthDeltaView::displayRate($delta->ratePercent),
            rateReason: $delta->rateReason?->value,
        );
    }
}
