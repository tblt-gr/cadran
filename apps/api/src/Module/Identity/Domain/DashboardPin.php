<?php

declare(strict_types=1);

namespace App\Module\Identity\Domain;

use App\Module\Foundation\Domain\Uuid;

/**
 * One card pinned on the dashboard summary: a flow indicator of the monthly report or a goal.
 *
 * A pin carries an identifier only, never a label or a figure: the dashboard reads those from
 * the report and goal reads at display time.
 */
final readonly class DashboardPin
{
    public const string KIND_KPI = 'KPI';
    public const string KIND_GOAL = 'GOAL';

    /** The flow indicators of the monthly flows summary, in the order of that summary. */
    public const array INDICATORS = [
        'cashIncome', 'nonCashBenefits', 'benefitSpending', 'budgetExpenses', 'uncategorizedExpenses', 'budgetSurplus',
        'savingsTransfers', 'cashSavingsRate', 'savingsInflows', 'savingsWithdrawals', 'netSavingsTransfers', 'netSavingsRate',
    ];

    private function __construct(public string $kind, public string $reference)
    {
    }

    public static function indicator(string $key): self
    {
        if (!in_array($key, self::INDICATORS, true)) {
            throw new InvalidDashboardPins('A pinned indicator is one of the flow indicators.');
        }

        return new self(self::KIND_KPI, $key);
    }

    public static function goal(string $goalId): self
    {
        if (!Uuid::isValid($goalId)) {
            throw new InvalidDashboardPins('A pinned goal is a canonical UUID.');
        }

        return new self(self::KIND_GOAL, $goalId);
    }

    /** The slot name of the audit trail and the duplicate check. */
    public function identity(): string
    {
        return $this->kind.':'.$this->reference;
    }

    /** @return array{kind: string, key: string}|array{kind: string, goalId: string} */
    public function toArray(): array
    {
        return self::KIND_KPI === $this->kind
            ? ['kind' => $this->kind, 'key' => $this->reference]
            : ['kind' => $this->kind, 'goalId' => $this->reference];
    }
}
