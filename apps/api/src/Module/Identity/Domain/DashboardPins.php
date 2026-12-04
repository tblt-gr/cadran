<?php

declare(strict_types=1);

namespace App\Module\Identity\Domain;

/** The ordered cards of the dashboard summary: at most eight, none twice, possibly none. */
final readonly class DashboardPins
{
    public const int MAX = 8;

    /** @param list<DashboardPin> $pins */
    private function __construct(public array $pins)
    {
    }

    /** @param list<DashboardPin> $pins */
    public static function of(array $pins): self
    {
        if (count($pins) > self::MAX) {
            throw new InvalidDashboardPins(sprintf('At most %d cards are pinned.', self::MAX));
        }
        $identities = array_map(static fn (DashboardPin $pin): string => $pin->identity(), $pins);
        if (count(array_unique($identities)) !== count($identities)) {
            throw new InvalidDashboardPins('A card is pinned once.');
        }

        return new self($pins);
    }

    /** What a workspace that never customized its dashboard shows. */
    public static function defaults(): self
    {
        return new self([DashboardPin::indicator('cashIncome'), DashboardPin::indicator('budgetExpenses'), DashboardPin::indicator('cashSavingsRate')]);
    }

    /**
     * @param array<mixed> $document a stored or submitted list of pin objects
     *
     * @throws InvalidDashboardPins
     */
    public static function fromDocument(array $document): self
    {
        if (!array_is_list($document)) {
            throw new InvalidDashboardPins('Pins are a list.');
        }
        $pins = [];
        foreach ($document as $entry) {
            if (!is_array($entry)) {
                throw new InvalidDashboardPins('A pin is an object.');
            }
            $kind = $entry['kind'] ?? null;
            $names = array_keys($entry);
            sort($names);
            $pins[] = match (true) {
                DashboardPin::KIND_KPI === $kind && ['key', 'kind'] === $names && is_string($entry['key']) => DashboardPin::indicator($entry['key']),
                DashboardPin::KIND_GOAL === $kind && ['goalId', 'kind'] === $names && is_string($entry['goalId']) => DashboardPin::goal($entry['goalId']),
                default => throw new InvalidDashboardPins('A pin is exactly a KPI with its key or a GOAL with its goal id.'),
            };
        }

        return self::of($pins);
    }

    /** @return list<array{kind: string, key: string}|array{kind: string, goalId: string}> */
    public function toDocument(): array
    {
        return array_map(static fn (DashboardPin $pin): array => $pin->toArray(), $this->pins);
    }

    /**
     * One attribute per slot for the audit trail, identifiers only.
     *
     * @return array<string, string|null>
     */
    public function auditSlots(): array
    {
        $slots = [];
        for ($index = 0; $index < self::MAX; ++$index) {
            $slots['pinnedCard'.($index + 1)] = ($this->pins[$index] ?? null)?->identity();
        }

        return $slots;
    }
}
