<?php

declare(strict_types=1);

namespace App\Tests\Module\Accounts\Application;

use App\Module\Accounts\Application\FirstNetWorthDataDayReader;
use App\Module\Accounts\Application\InvalidNetWorthQuery;
use App\Module\Accounts\Application\NetWorthPointView;
use App\Module\Accounts\Application\ReadNetWorthHistory;
use App\Module\Accounts\Application\ResolveNetWorthContributions;
use App\Module\Accounts\Domain\Account;
use App\Module\Accounts\Domain\AccountBalanceSnapshot;
use App\Module\Accounts\Domain\AccountValuationMode;
use App\Module\Accounts\Domain\BalanceSnapshotSource;
use App\Module\Accounts\Domain\LiquidityLevel;
use App\Module\Accounts\Domain\ReconciliationStatus;
use App\Module\Catalog\Domain\AccountKind;
use App\Module\Foundation\Application\WorkspaceCalendar;
use App\Module\Foundation\Domain\AssetAmount;
use App\Module\Foundation\Domain\AssetCode;
use App\Module\Foundation\Domain\DecimalValue;
use App\Module\Foundation\Domain\WorkspaceScope;
use App\Tests\Module\Accounts\Application\Double\FixedCallerWorkspace;
use App\Tests\Module\Accounts\Application\Double\FixedWorkspaceTimezoneReader;
use App\Tests\Module\Accounts\Application\Double\InMemoryAccountBalanceSnapshotRepository;
use App\Tests\Module\Accounts\Application\Double\InMemoryAccountRepository;
use App\Tests\Module\Accounts\Domain\AccountGroupFixture;
use App\Tests\Module\Reference\Application\Double\InMemoryAssetCatalog;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Clock\MockClock;

/**
 * The curve is recomputed day by day from the valuations that were valid on
 * each day, so a late entry lands on the day it describes.
 */
final class ReadNetWorthHistoryTest extends TestCase
{
    private const string WORKSPACE = AccountGroupFixture::WORKSPACE;
    private const string CASH = '00000000-0000-7000-8000-0000000000d1';
    private const string SECOND = '00000000-0000-7000-8000-0000000000d2';

    public function testTheCurveEndsOnTheRequestedDayAndCarriesMonthEndsBefore(): void
    {
        $history = ($this->read())(months: 3);

        self::assertSame('MONTH', $history->granularity);
        self::assertSame(
            ['2026-07-31', '2026-08-31', '2026-09-05'],
            array_map(static fn ($point): string => $point->on, $history->points),
        );
        self::assertSame('10000.00', $history->points[0]->total?->amount);
        self::assertSame('12000.00', $history->points[1]->total?->amount);
        self::assertSame('12500.00', $history->points[2]->total?->amount);
    }

    public function testAMonthWithoutAValuationKeepsItsPlaceWithAReason(): void
    {
        $history = ($this->read())(months: 12);

        self::assertCount(12, $history->points);

        // 2025-10-31, before the account was opened: nothing was eligible yet.
        self::assertSame('2025-10-31', $history->points[0]->on);
        self::assertNull($history->points[0]->total);
        self::assertSame('NO_ELIGIBLE_ACCOUNT', $history->points[0]->reason);

        // 2026-01-31, the account exists but carries no valuation yet.
        self::assertSame('2026-01-31', $history->points[3]->on);
        self::assertNull($history->points[3]->total);
        self::assertSame('MISSING_VALUATION', $history->points[3]->reason);
        self::assertSame('MISSING', $history->points[3]->quality);
    }

    public function testACarriedForwardMonthIsMarkedStale(): void
    {
        $history = ($this->read())(months: 2);

        self::assertSame('12000.00', $history->points[0]->total?->amount);
        self::assertSame('STALE', $history->points[0]->quality);
    }

    public function testASpanOutsideItsBoundsIsRefused(): void
    {
        $this->expectException(InvalidNetWorthQuery::class);

        ($this->read())(months: ReadNetWorthHistory::MAX_MONTHS + 1);
    }

    public function testAZeroSpanIsRefused(): void
    {
        $this->expectException(InvalidNetWorthQuery::class);

        ($this->read())(months: 0);
    }

    public function testNamedDefaultHasExactlyTheLegacyTwelvePoints(): void
    {
        $read = $this->read();
        self::assertCount(12, $read(months: 12)->points);
        self::assertCount(13, $read(period: 'LAST_12_MONTHS')->points);
        self::assertEquals($read(months: 12)->points, array_slice($read(period: 'LAST_12_MONTHS')->points, 1));
        self::assertSame('LAST_12_MONTHS', $read()->period);
        self::assertNull($read(months: 12)->period);
    }

    public function testYearToDateIncludesJanuaryAndEndsOnAsOf(): void
    {
        $history = ($this->read())(asOf: '2026-03-07', period: 'YTD');
        self::assertSame(['2025-12-31', '2026-01-31', '2026-02-28', '2026-03-07'], array_map(static fn ($point): string => $point->on, $history->points));
        self::assertCount(2, ($this->read())(asOf: '2026-01-07', period: 'YTD')->points);
        self::assertNull($history->points[0]->total);
    }

    public function testAllStartsAtTheFirstDataMonthAndCapsAtSixty(): void
    {
        $history = ($this->read(firstMonth: '2026-07'))(period: 'ALL');
        self::assertCount(3, $history->points);
        self::assertSame('2026-07', $history->firstDataMonth);
        self::assertFalse($history->truncated);
        $truncated = ($this->read(firstMonth: '2000-01'))(period: 'ALL');
        self::assertCount(60, $truncated->points);
        self::assertSame('2021-10-31', $truncated->points[0]->on);
        self::assertTrue($truncated->truncated);
        self::assertFalse(($this->read(firstMonth: '2021-10'))(period: 'ALL')->truncated);
    }

    public function testAllWithoutDataKeepsASingleNonComputablePoint(): void
    {
        $history = ($this->read(firstMonth: null))(asOf: '2025-01-07', period: 'ALL');
        self::assertCount(1, $history->points);
        self::assertNull($history->points[0]->total);
        self::assertNull($history->firstDataMonth);
        self::assertFalse($history->truncated);
    }

    /** Reference rows: compared day at 1200.00, then 1245.00 and 1000.00. */
    public function testEveryPointCarriesItsChangeFromTheComparedDay(): void
    {
        $history = ($this->readFrom(['2025-12-31' => '1200.00', '2026-01-31' => '1245.00', '2026-02-28' => '1000.00']))(asOf: '2026-03-07', period: 'YTD');

        self::assertSame(
            [['0.00', '0.00', null], ['45.00', '3.75', null], ['-200.00', '-16.67', null], ['-200.00', '-16.67', null]],
            array_map(self::changeOf(...), $history->points),
        );
        $last = $history->points[3]->change;
        self::assertEquals($history->delta->amount, $last->amount);
        self::assertSame($history->delta->ratePercentDisplay, $last->ratePercentDisplay);
        self::assertSame($history->delta->amountReason, $last->amountReason);
        self::assertSame($history->delta->rateReason, $last->rateReason);
    }

    public function testAZeroBaseKeepsTheAmountAndDropsTheRate(): void
    {
        $history = ($this->readFrom(['2025-12-31' => '0', '2026-01-31' => '45.00']))(asOf: '2026-01-31', period: 'YTD');

        self::assertSame([['0', null, 'ZERO_BASE'], ['45.00', null, 'ZERO_BASE']], array_map(self::changeOf(...), $history->points));
    }

    public function testANegativeBaseKeepsTheAmountAndSaysSo(): void
    {
        $history = ($this->readFrom(['2025-12-31' => '-100.00', '2026-01-31' => '-50.00']))(asOf: '2026-01-31', period: 'YTD');

        self::assertSame([['0.00', null, 'NEGATIVE_BASE'], ['50.00', null, 'NEGATIVE_BASE']], array_map(self::changeOf(...), $history->points));
    }

    public function testAGapPointHasNoChangeAndStatesItsReason(): void
    {
        $history = ($this->readFrom(
            ['2025-12-31' => '1200.00'],
            [$this->account(self::SECOND, '2026-02-01')],
        ))(asOf: '2026-02-28', period: 'YTD');

        $gap = $history->points[2]->change;
        self::assertNull($gap->amount);
        self::assertSame('MISSING_VALUATION', $gap->amountReason);
        self::assertNull($gap->ratePercentDisplay);
        self::assertSame('MISSING_VALUATION', $gap->rateReason);
    }

    public function testAPointInAnotherAssetThanTheComparedDayIsMixed(): void
    {
        // The first account closes and the second, in USD, takes over: each day has one asset.
        $history = ($this->readFrom(
            ['2025-12-31' => '1200.00'],
            [$this->account(self::SECOND, '2026-02-01', 'USD')],
            [$this->snapshot('2026-02-01', '1300.00', self::SECOND, 'USD')],
            closedOn: '2026-01-31',
        ))(asOf: '2026-02-28', period: 'YTD');

        $point = $history->points[2];
        self::assertSame('USD', $point->total?->asset);
        self::assertNull($point->change->amount);
        self::assertSame('MIXED_ASSETS', $point->change->amountReason);
        self::assertSame('MIXED_ASSETS', $point->change->rateReason);
    }

    public function testNamedPeriodAndLegacySpanCannotBeCombined(): void
    {
        $this->expectException(InvalidNetWorthQuery::class);
        ($this->read())(months: 12, period: 'ALL');
    }

    public function testTheDefaultDayIsTheLocalDayOfTheWorkspaceCalendar(): void
    {
        $read = $this->read(now: '2026-09-04 23:30:00', timezone: 'Europe/Paris');

        self::assertSame('2026-09-05', $read()->asOf);
        self::assertSame('2026-09-03', $read('2026-09-03')->asOf);
    }

    /** @return array{?string, ?string, ?string} amount, displayed rate, rate reason */
    private static function changeOf(NetWorthPointView $point): array
    {
        return [$point->change->amount?->amount, $point->change->ratePercentDisplay, $point->change->rateReason];
    }

    /**
     * @param array<string, string>        $balances       of the main account, by day
     * @param list<Account>                $otherAccounts
     * @param list<AccountBalanceSnapshot> $otherSnapshots
     */
    private function readFrom(array $balances, array $otherAccounts = [], array $otherSnapshots = [], ?string $closedOn = null): ReadNetWorthHistory
    {
        $snapshots = [];
        foreach ($balances as $day => $amount) {
            $snapshots[] = $this->snapshot($day, $amount);
        }

        return $this->reader(
            [$this->account(openedOn: '2025-12-01', closedOn: $closedOn), ...$otherAccounts],
            [...$snapshots, ...$otherSnapshots],
        );
    }

    private function read(?string $firstMonth = '2026-07', string $now = '2026-09-05 09:00:00', string $timezone = 'UTC'): ReadNetWorthHistory
    {
        return $this->reader([$this->account()], [
            $this->snapshot('2026-07-20', '10000.00'),
            $this->snapshot('2026-08-15', '12000.00'),
            $this->snapshot('2026-09-05', '12500.00'),
        ], $firstMonth, $now, $timezone);
    }

    /**
     * @param list<Account>                $accounts
     * @param list<AccountBalanceSnapshot> $snapshots
     */
    private function reader(array $accounts, array $snapshots, ?string $firstMonth = '2026-07', string $now = '2026-09-05 09:00:00', string $timezone = 'UTC'): ReadNetWorthHistory
    {
        $first = $this->createStub(FirstNetWorthDataDayReader::class);
        $first->method('onOrBefore')->willReturn(null === $firstMonth ? null : new \DateTimeImmutable($firstMonth.'-01'));

        return new ReadNetWorthHistory(
            new FixedCallerWorkspace(self::WORKSPACE),
            new ResolveNetWorthContributions(
                new InMemoryAccountRepository(...$accounts), new \App\Module\Accounts\Application\ResolveAccountValuations(new InMemoryAccountBalanceSnapshotRepository(...$snapshots), new Double\EmptyBookedMovementTotals()),
                new FixedWorkspaceTimezoneReader(),
            ),
            InMemoryAssetCatalog::withCodes('EUR', 'USD'),
            new WorkspaceCalendar(new MockClock($now, 'UTC'), new FixedCallerWorkspace(self::WORKSPACE), new FixedWorkspaceTimezoneReader($timezone)),
            $first,
        );
    }

    private function account(string $id = self::CASH, string $openedOn = '2026-01-10', string $asset = 'EUR', ?string $closedOn = null): Account
    {
        $now = new \DateTimeImmutable('2026-03-01T10:00:00+00:00');

        return new Account(
            id: $id,
            workspace: WorkspaceScope::fromString(self::WORKSPACE),
            label: 'Compte courant',
            assetCode: AssetCode::fromString($asset),
            kind: AccountKind::CURRENT,
            productCode: null,
            productModelId: null,
            institution: null,
            maskedIdentifier: null,
            valuationMode: AccountValuationMode::TRANSACTIONS,
            liquidityLevel: LiquidityLevel::IMMEDIATE,
            includeInNetWorth: true,
            includeInEmergencyFund: false,
            openedOn: new \DateTimeImmutable($openedOn, new \DateTimeZone('UTC')),
            closedOn: null === $closedOn ? null : new \DateTimeImmutable($closedOn, new \DateTimeZone('UTC')),
            version: 1,
            createdAt: $now,
            updatedAt: $now,
        );
    }

    private function snapshot(string $asOf, string $amount, string $account = self::CASH, string $asset = 'EUR'): AccountBalanceSnapshot
    {
        return new AccountBalanceSnapshot(
            id: substr(sha1($account.$asOf), 0, 8).'-0000-7000-8000-000000000000',
            workspace: WorkspaceScope::fromString(self::WORKSPACE),
            accountId: $account,
            asOf: new \DateTimeImmutable($asOf, new \DateTimeZone('UTC')),
            amount: new AssetAmount(DecimalValue::fromString($amount), AssetCode::fromString($asset)),
            source: BalanceSnapshotSource::MANUAL,
            reconciliationStatus: ReconciliationStatus::UNRECONCILED,
            comment: null,
            version: 1,
            recordedAt: new \DateTimeImmutable($asOf.'T10:00:00+00:00'),
            recordedBy: '00000000-0000-7000-8000-000000000001',
        );
    }
}
