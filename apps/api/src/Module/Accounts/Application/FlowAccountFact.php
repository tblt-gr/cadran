<?php

declare(strict_types=1);

namespace App\Module\Accounts\Application;

/** An account as the money flow sees it: its name and which side of a savings transfer it sits on. */
final readonly class FlowAccountFact
{
    public function __construct(
        public string $id,
        public string $label,
        public bool $savingsDestination,
    ) {
    }
}
