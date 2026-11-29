<?php

declare(strict_types=1);

namespace App\Tests\Module\Reporting\Application;

use App\Module\Accounts\Domain\CalendarMonth;
use App\Module\Reporting\Application\AnnualCatalogue;
use App\Module\Reporting\Application\AnnualMonth;
use App\Module\Reporting\Application\AnnualPolicyView;
use App\Module\Reporting\Application\ComputedAnnualYear;
use App\Module\Reporting\Application\MonthFigures;
use App\Module\Reporting\Application\MonthlyMetricView;
use App\Module\Reporting\Application\MultiYearTopCategories;
use App\Module\Reporting\Domain\Aggregation\IncompleteMonths;
use App\Module\Reporting\Domain\Aggregation\MonthState;
use PHPUnit\Framework\TestCase;

final class MultiYearTopCategoriesTest extends TestCase
{
    public function testYearsInTwoAssetsAreNeverAdded(): void
    {
        $top = $this->over($this->month(2025, '300', 'EUR'), $this->month(2026, '100', 'USD'));

        self::assertSame('MIXED_ASSETS', $top->categories->reason);
        self::assertSame([], $top->categories->items);
        self::assertNull($top->categories->assetCode);
        self::assertSame('PARTIAL', $top->quality);
    }

    public function testYearsUnderTwoPoliciesAreNeverAdded(): void
    {
        $top = $this->over($this->month(2025, '300', 'EUR'), $this->month(2026, '100', 'EUR', policy: 2));

        self::assertSame('MIXED_METRIC_POLICIES', $top->categories->reason);
        self::assertSame([], $top->categories->items);
    }

    public function testACategoryCellWithAGapLeavesNoPartialSum(): void
    {
        $top = $this->over($this->month(2025, '300', 'EUR'), $this->month(2026, '100', 'EUR', gap: true));

        self::assertSame('MISSING_MONTH_VALUE', $top->categories->reason);
        self::assertSame([], $top->categories->items);
    }

    private function over(AnnualMonth $first, AnnualMonth $second): \App\Module\Reporting\Application\MultiYearTopCategoriesView
    {
        $catalogue = new AnnualCatalogue(['c1' => 'A'], [], []);
        $year = static fn (int $number, AnnualMonth $month): ComputedAnnualYear => new ComputedAnnualYear(
            $number, IncompleteMonths::EXCLUDE, $catalogue, [], [$month], [], new AnnualPolicyView(AnnualPolicyView::SINGLE, 1, null, [1]), [],
        );

        return (new MultiYearTopCategories())([2025 => $year(2025, $first), 2026 => $year(2026, $second)], 2025, 2026, IncompleteMonths::EXCLUDE);
    }

    private function month(int $year, string $amount, string $asset, int $policy = 1, bool $gap = false): AnnualMonth
    {
        $month = new CalendarMonth($year, 1);
        $cells = [
            'budgetExpenses' => new MonthlyMetricView($amount, $asset, null),
            'ownCategory:c1' => $gap ? new MonthlyMetricView(null, null, 'MISSING_VALUATION') : new MonthlyMetricView($amount, $asset, null),
        ];

        return new AnnualMonth($month, MonthState::COMPLETE, false, false, new MonthFigures(
            $month->key(), $policy, 'COMPLETE', 0, $month->lastDay()->format('Y-m-d'), $cells, ['c1'], [], [],
        ));
    }
}
