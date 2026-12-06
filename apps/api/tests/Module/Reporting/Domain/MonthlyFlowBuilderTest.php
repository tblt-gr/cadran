<?php

declare(strict_types=1);

namespace App\Tests\Module\Reporting\Domain;

use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\ExactDecimal;
use App\Module\Reporting\Domain\MonthlyFlowBuilder;
use App\Module\Reporting\Domain\MonthlyFlowCategory;
use App\Module\Reporting\Domain\MonthlyFlowGraph;
use App\Module\Reporting\Domain\MonthlyFlowTooLarge;
use App\Module\Reporting\Domain\MonthlyFlowTransfer;
use PHPUnit\Framework\TestCase;

final class MonthlyFlowBuilderTest extends TestCase
{
    public function testThreeLevelTreeRollsUpAndTheSavingsBalancesExactly(): void
    {
        $graph = MonthlyFlowBuilder::build(
            [self::cat('salary', null, '3000.10')],
            [
                self::cat('home', null, '0'),
                self::cat('rent', 'home', '800.05'),
                self::cat('energy', 'home', '0'),
                self::cat('power', 'energy', '100.10'),
                self::cat('food', null, '500'),
            ],
        );

        self::assertSame('3000.10', $graph->income->toString());
        self::assertSame('1400.15', $graph->expenses->toString());
        self::assertSame('1599.95', self::linkAmount($graph, 'total', 'savings'));
        self::assertSame('900.15', self::linkAmount($graph, 'total', 'e:home'));
        self::assertSame(['total' => 1, 'i:salary' => 0, 'e:home' => 2, 'e:rent' => 3, 'e:energy' => 3, 'e:power' => 4, 'e:food' => 2, 'savings' => 2], self::columns($graph));
        self::assertSame([], $graph->merged);
    }

    public function testADirectAmountOnAParentWithChildrenGetsItsOwnNodeAndWidthsStillSum(): void
    {
        $graph = MonthlyFlowBuilder::build(
            [self::cat('salary', null, '1000')],
            [self::cat('home', null, '50'), self::cat('rent', 'home', '450')],
        );

        self::assertSame('50', self::linkAmount($graph, 'e:home', 'e:home:direct'));
        self::assertSame('450', self::linkAmount($graph, 'e:home', 'e:rent'));
        self::assertSame('500', self::linkAmount($graph, 'total', 'e:home'));
        self::assertSame(3, self::columns($graph)['e:home:direct']);
        self::assertSame('Home', self::node($graph, 'e:home:direct')->label);
    }

    public function testExpensesAboveIncomeAreDrawnFromAnInitialDeficitNode(): void
    {
        $graph = MonthlyFlowBuilder::build([self::cat('salary', null, '100')], [self::cat('food', null, '250.50')]);

        self::assertSame('150.50', self::linkAmount($graph, 'deficit', 'total'));
        self::assertSame(0, self::columns($graph)['deficit']);
        self::assertArrayNotHasKey('savings', self::columns($graph));
    }

    public function testACategoryRefundedAboveItsSpendingFlowsBackSoSavingsStayExact(): void
    {
        $graph = MonthlyFlowBuilder::build(
            [self::cat('salary', null, '1000')],
            [self::cat('food', null, '300'), self::cat('travel', null, '-120.50')],
        );

        self::assertSame('179.50', $graph->expenses->toString());
        self::assertSame('120.50', self::linkAmount($graph, 'e:travel:refund', 'total'));
        self::assertSame('820.50', self::linkAmount($graph, 'total', 'savings'));
        self::assertSame('300', self::linkAmount($graph, 'total', 'e:food'));
        self::assertSame(0, self::columns($graph)['e:travel:refund']);
        self::assertSame('travel', self::node($graph, 'e:travel:refund')->categoryId);
    }

    public function testUncategorizedSpendingIsALevelOneNodeNeverFoldedAndSavingsAreComputedAfterIt(): void
    {
        $graph = MonthlyFlowBuilder::build(
            [self::cat('salary', null, '1000')],
            [self::cat('food', null, '300'), self::cat('tiny-a', null, '5'), self::cat('tiny-b', null, '5')],
            null,
            DecimalValue::fromString('10.50'),
        );

        self::assertSame('10.50', self::linkAmount($graph, 'total', 'e:uncategorized'));
        self::assertSame(self::columns($graph)['e:food'], self::columns($graph)['e:uncategorized']);
        self::assertSame('uncategorized', self::node($graph, 'e:uncategorized')->role);
        self::assertNull(self::node($graph, 'e:uncategorized')->categoryId);
        self::assertSame('10', self::linkAmount($graph, 'total', 'e:others:root'));
        self::assertSame('679.50', self::linkAmount($graph, 'total', 'savings'));
        self::assertSame('320.50', $graph->expenses->toString());
    }

    public function testUncategorizedSpendingAloneDrawsAMonthAndANetRefundFlowsBack(): void
    {
        $alone = MonthlyFlowBuilder::build([], [], null, DecimalValue::fromString('40'));
        self::assertSame('40', self::linkAmount($alone, 'deficit', 'total'));
        self::assertSame('40', self::linkAmount($alone, 'total', 'e:uncategorized'));

        $back = MonthlyFlowBuilder::build([self::cat('salary', null, '100')], [], null, DecimalValue::fromString('-15'));
        self::assertSame('15', self::linkAmount($back, 'e:uncategorized:refund', 'total'));
        self::assertSame('115', self::linkAmount($back, 'total', 'savings'));
        self::assertSame('uncategorized_refund', self::node($back, 'e:uncategorized:refund')->role);
        self::assertSame('-15', $back->expenses->toString());
    }

    public function testZeroUncategorizedSpendingChangesNothing(): void
    {
        $without = MonthlyFlowBuilder::build([self::cat('salary', null, '1000')], [self::cat('food', null, '300')]);
        $zero = MonthlyFlowBuilder::build([self::cat('salary', null, '1000')], [self::cat('food', null, '300')], null, DecimalValue::zero());

        self::assertEquals($without, $zero);
    }

    public function testAveragedUncategorizedSpendingIsDividedAndKeepsItsPeriodSum(): void
    {
        $graph = MonthlyFlowBuilder::build([self::cat('salary', null, '1200')], [self::cat('food', null, '600')], 12, DecimalValue::fromString('100'));

        self::assertSame('8.333333333333333333333333', self::linkAmount($graph, 'total', 'e:uncategorized'));
        self::assertSame('100', self::linkTotal($graph, 'total', 'e:uncategorized'));
        self::assertSame('41.666666666666666666666667', self::linkAmount($graph, 'total', 'savings'));
        self::assertSame('500', self::linkTotal($graph, 'total', 'savings'));
        self::assertSame('700', $graph->periodExpenses?->toString());
    }

    public function testIncomeWithoutExpenseFlowsToSavingsAndAnEmptyMonthDrawsNothing(): void
    {
        $graph = MonthlyFlowBuilder::build([self::cat('salary', null, '100')], []);

        self::assertSame('100', self::linkAmount($graph, 'total', 'savings'));
        $empty = MonthlyFlowBuilder::build([self::cat('salary', null, '0')], [self::cat('food', null, '0')]);
        self::assertSame([], $empty->nodes);
        self::assertSame([], $empty->links);
    }

    public function testSiblingsUnderTwoPercentOfIncomeAreFoldedIntoOthersAndListed(): void
    {
        $graph = MonthlyFlowBuilder::build(
            [self::cat('salary', null, '1000')],
            [self::cat('big', null, '500'), self::cat('a', null, '10'), self::cat('b', null, '19.99'), self::cat('c', 'big', '5'), self::cat('d', 'big', '495')],
        );

        self::assertSame('29.99', self::linkAmount($graph, 'total', 'e:others:root'));
        self::assertSame(['b', 'a'], array_map(static fn ($merged): string => $merged->categoryId, $graph->merged));
        self::assertArrayNotHasKey('e:a', self::columns($graph));
        // A lone small sibling stays visible: folding one category hides nothing.
        self::assertSame('5', self::linkAmount($graph, 'e:big', 'e:c'));
        self::assertNull(self::node($graph, 'e:others:root')->categoryId);
    }

    public function testAveragingDividesEveryFlowKeepsTheTotalAndBalancesToTheLastDecimal(): void
    {
        $graph = MonthlyFlowBuilder::build(
            [self::cat('salary', null, '12000')],
            [self::cat('home', null, '600'), self::cat('rent', 'home', '6000'), self::cat('food', null, '1000'), self::cat('travel', null, '-120')],
            12,
        );

        self::assertSame('1000.000000000000000000000000', self::linkAmount($graph, 'i:salary', 'total'));
        self::assertSame('12000', self::linkTotal($graph, 'i:salary', 'total'));
        self::assertSame('50.000000000000000000000000', self::linkAmount($graph, 'e:home', 'e:home:direct'));
        self::assertSame('500.000000000000000000000000', self::linkAmount($graph, 'e:home', 'e:rent'));
        self::assertSame('550.000000000000000000000000', self::linkAmount($graph, 'total', 'e:home'));
        self::assertSame('6600', self::linkTotal($graph, 'total', 'e:home'));
        self::assertSame('83.333333333333333333333333', self::linkAmount($graph, 'total', 'e:food'));
        self::assertSame('10.000000000000000000000000', self::linkAmount($graph, 'e:travel:refund', 'total'));
        self::assertSame('120', self::linkTotal($graph, 'e:travel:refund', 'total'));
        // Savings = averaged income - averaged expenses, so it carries the residual of the divisions.
        self::assertSame('376.666666666666666666666667', self::linkAmount($graph, 'total', 'savings'));
        self::assertSame('4520', self::linkTotal($graph, 'total', 'savings'));
        self::assertSame('1000.000000000000000000000000', $graph->income->toString());
        self::assertSame('623.333333333333333333333333', $graph->expenses->toString());
        self::assertSame('12000', $graph->periodIncome?->toString());
        self::assertSame('7480', $graph->periodExpenses?->toString());
    }

    public function testAverageKeepsTheNodesOfTheTotalViewAndEveryNodeEqualsItsFlows(): void
    {
        $income = [self::cat('salary', null, '1000')];
        // `a` and `b` are folded; `edge` sits exactly on the threshold and must stay out in both modes.
        $expenses = [self::cat('home', null, '0'), self::cat('x', 'home', '100'), self::cat('y', 'home', '100'), self::cat('z', 'home', '100'), self::cat('a', null, '10'), self::cat('b', null, '10'), self::cat('edge', null, '20')];
        $total = MonthlyFlowBuilder::build($income, $expenses);
        $average = MonthlyFlowBuilder::build($income, $expenses, 7);

        self::assertSame(self::columns($total), self::columns($average));
        self::assertNull($total->periodIncome);
        self::assertNull($total->links[0]->periodTotal);
        self::assertSame(
            ExactDecimal::sum(...array_map(static fn (string $id): DecimalValue => self::amountOf($average, 'e:home', 'e:'.$id), ['x', 'y', 'z']))->toString(),
            self::linkAmount($average, 'total', 'e:home'),
        );
        self::assertSame(
            ExactDecimal::sum(...array_map(static fn ($merged): DecimalValue => $merged->amount, $average->merged))->toString(),
            self::linkAmount($average, 'total', 'e:others:root'),
        );
        self::assertSame(['10', '10'], array_map(static fn ($merged): ?string => $merged->periodTotal?->toString(), $average->merged));
        $out = ExactDecimal::sum(...array_map(
            static fn (string $target): DecimalValue => self::amountOf($average, 'total', $target),
            ['e:home', 'e:edge', 'e:others:root', 'savings'],
        ));
        self::assertSame(0, $out->compareTo(self::amountOf($average, 'i:salary', 'total')));
    }

    public function testAveragedDeficitIsTheShortfallOfTheAveragedFigures(): void
    {
        $graph = MonthlyFlowBuilder::build([self::cat('salary', null, '100')], [self::cat('food', null, '250')], 3);

        self::assertSame('50.000000000000000000000000', self::linkAmount($graph, 'deficit', 'total'));
        self::assertSame('150', self::linkTotal($graph, 'deficit', 'total'));
        $this->expectException(\InvalidArgumentException::class);
        MonthlyFlowBuilder::build([], [], 0);
    }

    public function testMoreThanEightLevelsIsRefused(): void
    {
        $categories = [];
        for ($level = 1; $level <= 9; ++$level) {
            $categories[] = self::cat('c'.$level, $level > 1 ? 'c'.($level - 1) : null, 9 === $level ? '10' : '0');
        }
        $this->expectException(MonthlyFlowTooLarge::class);
        MonthlyFlowBuilder::build([], $categories);
    }

    public function testMoreThanFiveHundredNodesIsRefused(): void
    {
        $categories = [];
        for ($index = 0; $index < 501; ++$index) {
            $categories[] = self::cat('c'.$index, null, '1');
        }
        $this->expectException(MonthlyFlowTooLarge::class);
        MonthlyFlowBuilder::build([self::cat('salary', null, '10')], $categories);
    }

    public function testIncomeSourcesAreTheLowestLevelCategoriesAndStillAddUpToTheIncome(): void
    {
        $graph = MonthlyFlowBuilder::build(
            [self::cat('work', null, '0'), self::cat('salary', 'work', '2000'), self::cat('bonus', 'work', '500'), self::cat('benefit', null, '300')],
            [self::cat('food', null, '100')],
        );

        self::assertSame('2000', self::linkAmount($graph, 'i:salary', 'total'));
        self::assertSame('500', self::linkAmount($graph, 'i:bonus', 'total'));
        self::assertSame('300', self::linkAmount($graph, 'i:benefit', 'total'));
        self::assertSame(['e:food' => 2, 'i:benefit' => 0, 'i:bonus' => 0, 'i:salary' => 0, 'savings' => 2, 'total' => 1], self::sorted(self::columns($graph)));
        self::assertSame('2800', $graph->income->toString());
        self::assertSame('2700', self::linkAmount($graph, 'total', 'savings'));
    }

    public function testAnAmountBookedOnAnIncomeParentIsASourceOfItsOwn(): void
    {
        $graph = MonthlyFlowBuilder::build(
            [self::cat('work', null, '100'), self::cat('salary', 'work', '2000')],
            [],
            3,
        );

        self::assertSame('100', self::linkTotal($graph, 'i:work:direct', 'total'));
        self::assertSame('Work', self::node($graph, 'i:work:direct')->label);
        self::assertSame('direct', self::node($graph, 'i:work:direct')->role);
        self::assertSame('2000', self::linkTotal($graph, 'i:salary', 'total'));
        self::assertSame('700.000000000000000000000000', self::linkAmount($graph, 'total', 'savings'));
    }

    public function testSavingsSplitByDestinationAccountAndWhatStaysOnTheCurrentAccount(): void
    {
        $graph = MonthlyFlowBuilder::build(
            [self::cat('salary', null, '3000')],
            [self::cat('food', null, '1000')],
            null,
            null,
            [self::transfer('a1', 'Livret A', '400'), self::transfer('a2', 'PEA', '250.50')],
        );

        self::assertSame('2000', self::linkAmount($graph, 'total', 'savings'));
        self::assertSame('400', self::linkAmount($graph, 'savings', 's:a1'));
        self::assertSame('250.50', self::linkAmount($graph, 'savings', 's:a2'));
        self::assertSame('1349.50', self::linkAmount($graph, 'savings', 's:remainder'));
        self::assertSame('Livret A', self::node($graph, 's:a1')->label);
        self::assertSame(3, self::columns($graph)['s:a1']);
        self::assertFalse($graph->savingsTransfersExceed);
    }

    public function testASingleDestinationAccountSplitsTheSavingsAndNoTransferLeavesThemWhole(): void
    {
        $one = MonthlyFlowBuilder::build([self::cat('salary', null, '1000')], [], null, null, [self::transfer('a1', 'Livret A', '1000')]);

        self::assertSame('1000', self::linkAmount($one, 'savings', 's:a1'));
        self::assertArrayNotHasKey('s:remainder', self::columns($one));
        $none = MonthlyFlowBuilder::build([self::cat('salary', null, '1000')], []);

        self::assertArrayNotHasKey('s:remainder', self::columns($none));
        self::assertFalse($none->savingsTransfersExceed);
    }

    public function testTransfersAboveTheSavingsDrawNoChildAndSaySo(): void
    {
        $graph = MonthlyFlowBuilder::build(
            [self::cat('salary', null, '1000')],
            [self::cat('food', null, '900')],
            null,
            null,
            [self::transfer('a1', 'Livret A', '100.01')],
        );

        self::assertTrue($graph->savingsTransfersExceed);
        self::assertSame(['e:food' => 2, 'i:salary' => 0, 'savings' => 2, 'total' => 1], self::sorted(self::columns($graph)));
    }

    public function testADeficitMonthSplitsNothing(): void
    {
        $graph = MonthlyFlowBuilder::build([self::cat('salary', null, '100')], [self::cat('food', null, '250')], null, null, [self::transfer('a1', 'Livret A', '50')]);

        self::assertArrayNotHasKey('savings', self::columns($graph));
        self::assertArrayNotHasKey('s:a1', self::columns($graph));
        self::assertFalse($graph->savingsTransfersExceed);
    }

    public function testAveragedSavingsChildrenFollowTheAverageRuleAndTheRemainderCarriesTheResidue(): void
    {
        $graph = MonthlyFlowBuilder::build(
            [self::cat('salary', null, '1000')],
            [self::cat('food', null, '100')],
            3,
            null,
            [self::transfer('a1', 'Livret A', '200')],
        );

        self::assertSame('300.000000000000000000000000', self::linkAmount($graph, 'total', 'savings'));
        self::assertSame('66.666666666666666666666667', self::linkAmount($graph, 'savings', 's:a1'));
        self::assertSame('200', self::linkTotal($graph, 'savings', 's:a1'));
        self::assertSame('233.333333333333333333333333', self::linkAmount($graph, 'savings', 's:remainder'));
        self::assertSame('700', self::linkTotal($graph, 'savings', 's:remainder'));
        $children = ExactDecimal::add(self::amountOf($graph, 'savings', 's:a1'), self::amountOf($graph, 'savings', 's:remainder'));
        self::assertSame(0, $children->compareTo(self::amountOf($graph, 'total', 'savings')));
    }

    /**
     * @param array<string, int> $columns
     *
     * @return array<string, int>
     */
    private static function sorted(array $columns): array
    {
        ksort($columns);

        return $columns;
    }

    private static function transfer(string $id, string $label, string $amount): MonthlyFlowTransfer
    {
        return new MonthlyFlowTransfer($id, $label, DecimalValue::fromString($amount));
    }

    private static function cat(string $id, ?string $parent, string $amount): MonthlyFlowCategory
    {
        return new MonthlyFlowCategory($id, $parent, ucfirst($id), null, DecimalValue::fromString($amount));
    }

    private static function linkAmount(MonthlyFlowGraph $graph, string $source, string $target): string
    {
        foreach ($graph->links as $link) {
            if ($link->source === $source && $link->target === $target) {
                return $link->amount->toString();
            }
        }
        self::fail(sprintf('No link %s -> %s.', $source, $target));
    }

    private static function amountOf(MonthlyFlowGraph $graph, string $source, string $target): DecimalValue
    {
        return DecimalValue::fromString(self::linkAmount($graph, $source, $target));
    }

    private static function linkTotal(MonthlyFlowGraph $graph, string $source, string $target): ?string
    {
        foreach ($graph->links as $link) {
            if ($link->source === $source && $link->target === $target) {
                return $link->periodTotal?->toString();
            }
        }
        self::fail(sprintf('No link %s -> %s.', $source, $target));
    }

    /** @return array<string, int> */
    private static function columns(MonthlyFlowGraph $graph): array
    {
        $columns = [];
        foreach ($graph->nodes as $node) {
            $columns[$node->id] = $node->column;
        }

        return $columns;
    }

    private static function node(MonthlyFlowGraph $graph, string $id): \App\Module\Reporting\Domain\MonthlyFlowNode
    {
        foreach ($graph->nodes as $node) {
            if ($node->id === $id) {
                return $node;
            }
        }
        self::fail('Missing node '.$id);
    }
}
