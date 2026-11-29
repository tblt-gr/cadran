<?php

declare(strict_types=1);

namespace App\Tests\Module\Reporting\Application;

use App\Module\Reporting\Application\AnnualColumnDefinition;
use App\Module\Reporting\Application\MonthlyKpi;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class AnnualColumnDefinitionTest extends TestCase
{
    /** @return iterable<string, array{string}> */
    public static function fixedColumns(): iterable
    {
        foreach (['cashIncome', 'nonCashBenefits', 'budgetExpenses', 'benefitSpending', 'uncategorizedExpenses', 'budgetSurplus', 'cashSavingsRate', 'savingsInflows', 'savingsWithdrawals', 'netSavingsTransfers', 'netSavingsRate', 'netWorthDelta', 'endNetWorth'] as $id) {
            yield $id => [$id];
        }
    }

    #[DataProvider('fixedColumns')]
    public function testAFixedColumnHasTheDefinitionOfItsMonthlyIndicator(string $id): void
    {
        $definition = AnnualColumnDefinition::of($id);

        self::assertNotSame('', $definition->formula);
        self::assertNotSame('', $definition->scope);
        self::assertSame(MonthlyKpi::from($id)->formula(), $definition->formula);
        self::assertSame(MonthlyKpi::from($id)->scope(), $definition->scope);
    }

    public function testEachWorkspaceColumnTypeHasItsOwnSentences(): void
    {
        $definitions = array_map(
            AnnualColumnDefinition::of(...),
            ['axis:FIXED', 'category:any', 'group:any', 'account:any'],
        );

        self::assertCount(4, array_unique(array_column($definitions, 'formula')));
        self::assertCount(4, array_unique(array_column($definitions, 'scope')));
        self::assertEquals($definitions[3], AnnualColumnDefinition::of('account:another'));
    }

    public function testAnIdOfNoColumnTypeIsRefused(): void
    {
        $this->expectException(\LogicException::class);

        AnnualColumnDefinition::of('nope');
    }
}
