<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

use App\Module\Foundation\Domain\AssetCode;
use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\ExactDecimal;
use App\Module\Reporting\Domain\MonthlyFlowBuilder;
use App\Module\Reporting\Domain\MonthlyFlowCategory;
use App\Module\Reporting\Domain\MonthlyFlowGraph;
use App\Module\Reporting\Domain\MonthlyFlowTooLarge;
use App\Module\Reporting\Domain\MonthlyFlowTransfer;

/** What the flow of a month or of a period is built from. */
final readonly class FlowFacts
{
    /**
     * @param list<MonthlyFlowCategory> $income
     * @param list<MonthlyFlowCategory> $expenses
     * @param AssetCode|null            $asset    null without any movement, or with several assets
     * @param bool                      $mixed    several assets: no figure may be computed from the categories
     */
    public function __construct(
        public array $income,
        public array $expenses,
        public ?AssetCode $asset,
        public bool $mixed,
        public int $bookedCount,
        public int $pendingCount,
        public int $upcomingCount,
        /** Net booked unsplit spending, spending positive; null when no unsplit movement was booked. */
        public ?DecimalValue $uncategorized = null,
        /** @var list<MonthlyFlowTransfer> what each account of the savings side received from the perimeter; empty when unknown */
        public array $transfers = [],
    ) {
    }

    public function graph(?int $averagedOver = null): MonthlyFlowGraph
    {
        try {
            return MonthlyFlowBuilder::build($this->income, $this->expenses, $averagedOver, $this->uncategorized, $this->transfers);
        } catch (MonthlyFlowTooLarge $exception) {
            throw new MonthlyProjectionScopeTooLarge('The money flow exceeds its node or depth bound.', previous: $exception);
        }
    }

    /**
     * @return array{MonthlyMetricView, MonthlyMetricView, MonthlyMetricView} income, expenses and balance,
     *                                                                        all null with `$reason` without an asset
     */
    public static function figures(?DecimalValue $income, ?DecimalValue $expenses, ?AssetCode $asset, string $reason): array
    {
        if (null === $income || null === $expenses || null === $asset) {
            $missing = new MonthlyMetricView(null, null, $reason);

            return [$missing, $missing, $missing];
        }
        $code = $asset->toString();

        return [
            new MonthlyMetricView($income->toString(), $code, null),
            new MonthlyMetricView($expenses->toString(), $code, null),
            new MonthlyMetricView(ExactDecimal::subtract($income, $expenses)->toString(), $code, null),
        ];
    }
}
