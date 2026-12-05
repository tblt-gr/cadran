<?php

declare(strict_types=1);

namespace App\Tests\Module\Portfolio\Application;

use App\Module\Foundation\Domain\AssetCode;
use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\WorkspaceScope;
use App\Module\Portfolio\Application\HoldingsHistoryAccount;
use App\Module\Portfolio\Application\HoldingsHistoryBuilder;
use App\Module\Portfolio\Application\HoldingsTooLarge;
use App\Module\Portfolio\Domain\Valuation\CashSource;
use App\Module\Portfolio\Domain\Valuation\PositionSnapshot;
use App\Module\Portfolio\Domain\Valuation\PriceQuality;
use App\Module\Portfolio\Domain\Valuation\Valuation;
use App\Module\Portfolio\Domain\Valuation\ValuationCompleteness;
use App\Module\Portfolio\Domain\Valuation\ValuationDetail;
use App\Module\Portfolio\Domain\Valuation\ValuationSource;
use PHPUnit\Framework\TestCase;

final class HoldingsHistoryBuilderTest extends TestCase
{
    private const string A = '00000000-0000-7000-8000-0000000000c1';
    private const string B = '00000000-0000-7000-8000-0000000000c2';
    private const string X = '00000000-0000-7000-8000-000000000b01';
    private const string Y = '00000000-0000-7000-8000-000000000b02';

    public function testTheReferenceExampleByAccountKeepsTheGapOfThePartialValuation(): void
    {
        $result = HoldingsHistoryBuilder::build('ACCOUNT', self::example(), [], null);

        self::assertSame(['2026-01-31', '2026-02-28'], $result['dates']);
        self::assertFalse($result['truncated']);
        self::assertSame(['1500.00', '1550.00'], $result['series'][0]['values']);
        self::assertSame(['2000.00', null], $result['series'][1]['values']);
        self::assertSame([self::A, self::B], array_column($result['series'], 'accountId'));
        self::assertSame(['group-1', null], array_column($result['series'], 'primaryGroupId'));
    }

    public function testTheReferenceExampleByInstrumentSumsLinesAndSplitsTheUnsplitAccounts(): void
    {
        $result = HoldingsHistoryBuilder::build('INSTRUMENT', self::example(), [self::X => 'ETF X', self::Y => 'ETF Y'], null);

        self::assertSame(['ETF X', 'ETF Y', 'Comptes valorisés en total'], array_column($result['series'], 'label'));
        self::assertSame(['INSTRUMENT', 'INSTRUMENT', 'UNSPLIT'], array_column($result['series'], 'kind'));
        self::assertSame(['1000.00', '1100.00'], $result['series'][0]['values']);
        self::assertSame(['500.00', '450.00'], $result['series'][1]['values']);
        self::assertSame(['2000.00', null], $result['series'][2]['values']);
        self::assertNull($result['series'][0]['accountId']);
        self::assertNull($result['series'][0]['primaryGroupId']);
    }

    public function testAnInstrumentHeldOnTwoAccountsIsSummedExactlyAndAGapPoisonsTheSum(): void
    {
        $accounts = [
            new HoldingsHistoryAccount(self::A, 'A', null, [
                self::valuation(self::A, '2026-01-31', [self::X => '0.1'], '0.1'),
                self::valuation(self::A, '2026-02-28', [self::X => '0.1'], '0.1'),
            ]),
            new HoldingsHistoryAccount(self::B, 'B', null, [
                self::valuation(self::B, '2026-01-31', [self::X => '0.2'], '0.2'),
                self::valuation(self::B, '2026-02-28', [self::X => null], '0'),
            ]),
        ];

        $result = HoldingsHistoryBuilder::build('INSTRUMENT', $accounts, [self::X => 'ETF X'], null);

        self::assertSame(['0.3', null], $result['series'][0]['values']);
    }

    public function testAnAccountKeepsItsLastValuationBetweenTheDatesOfAnotherAndNothingIsInterpolated(): void
    {
        $accounts = [
            new HoldingsHistoryAccount(self::A, 'A', null, [
                self::valuation(self::A, '2026-01-31', [self::X => '100.00'], '100.00'),
                self::valuation(self::A, '2026-03-31', [self::X => '120.00'], '120.00'),
            ]),
            new HoldingsHistoryAccount(self::B, 'B', null, [self::valuation(self::B, '2026-02-28', [self::X => '10.00'], '10.00')]),
        ];

        $result = HoldingsHistoryBuilder::build('ACCOUNT', $accounts, [], null);

        self::assertSame(['2026-01-31', '2026-02-28', '2026-03-31'], $result['dates']);
        self::assertSame(['100.00', '100.00', '120.00'], $result['series'][0]['values']);
        self::assertSame([null, '10.00', '10.00'], $result['series'][1]['values']);
    }

    public function testAValuationBeforeTheRangeCarriesInWithoutAddingADate(): void
    {
        $accounts = [new HoldingsHistoryAccount(self::A, 'A', null, [
            self::valuation(self::A, '2025-12-31', [self::X => '90.00'], '90.00'),
            self::valuation(self::A, '2026-02-28', [self::X => '95.00'], '95.00'),
        ])];

        $result = HoldingsHistoryBuilder::build('ACCOUNT', $accounts, [], '2026-01-01');

        self::assertSame(['2026-02-28'], $result['dates']);
        self::assertSame(['95.00'], $result['series'][0]['values']);
    }

    public function testMoreThanTwoHundredFortyDatesKeepTheMostRecentOnes(): void
    {
        $valuations = [];
        $day = new \DateTimeImmutable('2025-01-01');
        for ($i = 0; $i < 241; ++$i) {
            $valuations[] = self::valuation(self::A, $day->modify('+'.$i.' days')->format('Y-m-d'), [self::X => (string) ($i + 1)], (string) ($i + 1));
        }

        $result = HoldingsHistoryBuilder::build('ACCOUNT', [new HoldingsHistoryAccount(self::A, 'A', null, $valuations)], [], null);

        self::assertTrue($result['truncated']);
        self::assertCount(240, $result['dates']);
        self::assertSame('2025-01-02', $result['dates'][0]);
        self::assertSame('2', $result['series'][0]['values'][0]);
    }

    public function testMoreThanSixtySeriesAreRefused(): void
    {
        $positions = [];
        $names = [];
        for ($i = 0; $i < 61; ++$i) {
            $id = sprintf('00000000-0000-7000-8100-%012d', $i);
            $positions[$id] = '1.00';
            $names[$id] = 'I'.$i;
        }

        $this->expectException(HoldingsTooLarge::class);
        HoldingsHistoryBuilder::build('INSTRUMENT', [new HoldingsHistoryAccount(self::A, 'A', null, [self::valuation(self::A, '2026-01-31', $positions, '61.00')])], $names, null);
    }

    public function testTheAggregationNeverUsesBinaryFloatingPoint(): void
    {
        $source = (string) file_get_contents(dirname(__DIR__, 4).'/src/Module/Portfolio/Application/HoldingsHistoryBuilder.php');

        self::assertSame(0, preg_match('/\(float\)|floatval|\bfloat\b|\(double\)/', $source));
    }

    /** @return list<HoldingsHistoryAccount> account A holds X and Y with lines, B is valued in total then partially */
    private static function example(): array
    {
        return [
            new HoldingsHistoryAccount(self::A, 'A', 'group-1', [
                self::valuation(self::A, '2026-01-31', [self::X => '1000.00', self::Y => '500.00'], '1500.00'),
                self::valuation(self::A, '2026-02-28', [self::X => '1100.00', self::Y => '450.00'], '1550.00'),
            ]),
            new HoldingsHistoryAccount(self::B, 'B', null, [
                self::valuation(self::B, '2026-01-31', [], '2000.00', ValuationDetail::TOTAL),
                self::valuation(self::B, '2026-02-28', [], null, ValuationDetail::POSITIONS, ValuationCompleteness::PARTIAL),
            ]),
        ];
    }

    /** @param array<string, ?string> $lines market value by instrument identifier */
    private static function valuation(string $accountId, string $day, array $lines, ?string $securities, ValuationDetail $detail = ValuationDetail::POSITIONS, ValuationCompleteness $completeness = ValuationCompleteness::COMPLETE): Valuation
    {
        $id = 'v-'.$accountId.$day;
        $positions = [];
        foreach ($lines as $instrumentId => $value) {
            $positions[] = new PositionSnapshot('p-'.$id.$instrumentId, $id, $instrumentId, DecimalValue::fromString('1'), null, null, null,
                null === $value ? null : DecimalValue::fromString($value), null, PriceQuality::CURRENT);
        }
        $partial = ValuationCompleteness::PARTIAL === $completeness;

        return new Valuation(
            id: $id, workspace: WorkspaceScope::fromString('00000000-0000-7000-8000-0000000000a1'), accountId: $accountId,
            valuedOn: new \DateTimeImmutable($day), assetCode: AssetCode::fromString('EUR'), cash: DecimalValue::fromString('0'),
            derivedCash: DecimalValue::fromString('0'), cashSource: CashSource::DERIVED,
            securitiesValue: null === $securities ? null : DecimalValue::fromString($securities),
            totalValue: $partial ? null : DecimalValue::fromString($securities ?? '0'), observedTotal: null, detail: $detail,
            completeness: $completeness, source: ValuationSource::MANUAL, note: null, supersedesId: null, supersededAt: null,
            withdrawn: false, recordedAt: new \DateTimeImmutable('2026-11-04T10:00:00+00:00'),
            recordedBy: '00000000-0000-7000-8000-000000000001', version: 1, positions: $positions,
        );
    }
}
