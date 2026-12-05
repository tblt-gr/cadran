<?php

declare(strict_types=1);

namespace App\Tests\Module\Reporting\Domain;

use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Reporting\Domain\MonthlyFlowBuilder;
use App\Module\Reporting\Domain\MonthlyFlowCategory;
use App\Module\Reporting\Domain\MonthlyFlowGraph;
use App\Module\Reporting\Domain\MonthlyFlowTooLarge;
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
