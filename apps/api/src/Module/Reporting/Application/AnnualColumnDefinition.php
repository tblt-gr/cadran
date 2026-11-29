<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

/**
 * What one report column sums and over which records. A fixed column carries the formula and scope
 * of the monthly indicator of the same id; a workspace column has one sentence per type. The texts
 * are static: they never quote workspace data.
 */
final readonly class AnnualColumnDefinition
{
    private function __construct(
        public string $formula,
        public string $scope,
    ) {
    }

    public static function of(string $columnId): self
    {
        $kpi = MonthlyKpi::tryFrom($columnId);
        if (null !== $kpi) {
            return new self($kpi->formula(), $kpi->scope());
        }

        return match (explode(':', $columnId, 2)[0]) {
            'axis' => new self(
                'axis spending = negative sum of the signed budget expense splits carrying the analytic axis; axes may overlap and do not add up to spending',
                'Booked, non-voided EXPENSE, FEE and REFUND splits of budget-included categories on accounts inside the cash perimeter of the governing metric policy, in the caller workspace and month.',
            ),
            'category' => new self(
                'category total = signed sum of the amounts of the category and its sub-categories; an expense category is shown as the negative of that sum, so refunds reduce it',
                'Booked, non-voided amounts classified in the category or one of its sub-categories, on accounts inside the cash perimeter of the governing metric policy, in the caller workspace and month.',
            ),
            'group' => new self(
                'group value = sum of the signed valuations of the eligible accounts of the group and its sub-groups on the last effective day of the month',
                'Eligible accounts of the group and its sub-groups, in the group tree as it stands today, and their latest valid valuation in the caller workspace.',
            ),
            'account' => new self(
                'account value = latest valid valuation of the account on the last effective day of the month',
                'The one account of the column and its valuations in the caller workspace, up to the end of the month or the workspace-local current day while that month is still running.',
            ),
            default => throw new \LogicException('A report column is a fixed indicator, an axis, a category, a group or an account.'),
        };
    }
}
