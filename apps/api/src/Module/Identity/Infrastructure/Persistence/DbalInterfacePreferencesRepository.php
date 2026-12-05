<?php

declare(strict_types=1);

namespace App\Module\Identity\Infrastructure\Persistence;

use App\Module\Foundation\Domain\WorkspaceScope;
use App\Module\Identity\Domain\Accent;
use App\Module\Identity\Domain\DashboardPins;
use App\Module\Identity\Domain\InterfacePreferences;
use App\Module\Identity\Domain\InterfacePreferencesRepository;
use App\Module\Identity\Domain\Language;
use App\Module\Identity\Domain\PerformanceColumns;
use App\Module\Identity\Domain\Theme;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\DBAL\ParameterType;
use Symfony\Component\DependencyInjection\Attribute\AsAlias;

#[AsAlias(InterfacePreferencesRepository::class)]
final readonly class DbalInterfacePreferencesRepository implements InterfacePreferencesRepository
{
    public function __construct(private Connection $connection)
    {
    }

    public function find(WorkspaceScope $workspace): InterfacePreferences
    {
        $row = $this->connection->fetchAssociative(
            'SELECT include_upcoming, dashboard_pins, amounts_hidden, show_empty_transfer_accounts, performance_columns, show_emergency_fund, theme, accent, language, version, updated_at
             FROM identity_interface_preferences WHERE workspace_id = :workspace_id',
            ['workspace_id' => $workspace->id],
        );
        if (false === $row) {
            return InterfacePreferences::unsaved($workspace);
        }
        $version = $row['version'] ?? null;
        $updatedAt = $row['updated_at'] ?? null;
        if (!is_int($version) && !(is_string($version) && ctype_digit($version)) || !is_string($updatedAt)) {
            throw new \UnexpectedValueException('Unreadable interface preferences row.');
        }

        return new InterfacePreferences(
            $workspace,
            (bool) $row['include_upcoming'],
            DashboardPins::fromDocument(self::document($row['dashboard_pins'] ?? null, 'Unreadable dashboard pins.')),
            (bool) $row['amounts_hidden'],
            (bool) $row['show_empty_transfer_accounts'],
            PerformanceColumns::fromDocument(self::document($row['performance_columns'] ?? null, 'Unreadable performance columns.')),
            (bool) $row['show_emergency_fund'],
            Theme::from(is_string($row['theme'] ?? null) ? $row['theme'] : ''),
            Accent::from(is_string($row['accent'] ?? null) ? $row['accent'] : ''),
            Language::from(is_string($row['language'] ?? null) ? $row['language'] : ''),
            (int) $version,
            new \DateTimeImmutable($updatedAt),
        );
    }

    public function save(InterfacePreferences $preferences, int $expectedVersion): bool
    {
        $columns = [
            'include_upcoming' => $preferences->includeUpcoming,
            'dashboard_pins' => json_encode($preferences->dashboardPins->toDocument(), JSON_THROW_ON_ERROR),
            'amounts_hidden' => $preferences->amountsHidden,
            'show_empty_transfer_accounts' => $preferences->showEmptyTransferAccounts,
            // An object even when empty: an empty PHP array would be stored as a list.
            'performance_columns' => json_encode((object) $preferences->performanceColumns->byAccount, JSON_THROW_ON_ERROR),
            'show_emergency_fund' => $preferences->showEmergencyFund,
            'theme' => $preferences->theme->value,
            'accent' => $preferences->accent->value,
            'language' => $preferences->language->value,
            'version' => $preferences->version,
            'updated_at' => ($preferences->updatedAt ?? new \DateTimeImmutable())->format('Y-m-d H:i:s.uP'),
        ];
        $types = [
            'include_upcoming' => ParameterType::BOOLEAN,
            'amounts_hidden' => ParameterType::BOOLEAN,
            'show_empty_transfer_accounts' => ParameterType::BOOLEAN,
            'show_emergency_fund' => ParameterType::BOOLEAN,
        ];
        if (InterfacePreferences::UNSAVED_VERSION === $expectedVersion) {
            try {
                $this->connection->insert(
                    'identity_interface_preferences',
                    ['workspace_id' => $preferences->workspace->id, ...$columns],
                    $types,
                );
            } catch (UniqueConstraintViolationException) {
                // Another writer inserted the row between this caller's read and its save.
                return false;
            }

            return true;
        }

        return 1 === (int) $this->connection->update(
            'identity_interface_preferences',
            $columns,
            ['workspace_id' => $preferences->workspace->id, 'version' => $expectedVersion],
            $types,
        );
    }

    /** @return array<mixed> */
    private static function document(mixed $json, string $unreadable): array
    {
        $document = is_string($json) ? json_decode($json, true, 8, JSON_THROW_ON_ERROR) : null;

        return is_array($document) ? $document : throw new \UnexpectedValueException($unreadable);
    }
}
