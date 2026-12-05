<?php

declare(strict_types=1);

namespace App\Module\Reporting\Infrastructure\Persistence;

use App\Module\Foundation\Domain\WorkspaceScope;
use App\Module\Foundation\Infrastructure\Persistence\DbalValue;
use App\Module\Reporting\Domain\Aggregation\IncompleteMonths;
use App\Module\Reporting\Domain\AnnualReportPreferences;
use App\Module\Reporting\Domain\AnnualReportPreferencesRepository;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\DBAL\ParameterType;
use Symfony\Component\DependencyInjection\Attribute\AsAlias;

#[AsAlias(AnnualReportPreferencesRepository::class)]
final readonly class DbalAnnualReportPreferencesRepository implements AnnualReportPreferencesRepository
{
    public function __construct(private Connection $connection)
    {
    }

    public function find(WorkspaceScope $workspace): ?AnnualReportPreferences
    {
        $row = $this->connection->fetchAssociative(
            'SELECT workspace_id, columns, incomplete_months, goal_marks, show_changes, version, updated_at
             FROM reporting_annual_report_preferences WHERE workspace_id = :workspace_id',
            ['workspace_id' => $workspace->id],
        );
        if (false === $row) {
            return null;
        }
        if ($workspace->id !== $row['workspace_id']) {
            throw new \UnexpectedValueException('An annual preference row escaped its requested workspace.');
        }
        $columns = json_decode(DbalValue::text($row['columns']), true, flags: JSON_THROW_ON_ERROR);
        if (!is_array($columns)) {
            throw new \UnexpectedValueException('Expected an annual preference array column.');
        }

        return new AnnualReportPreferences(
            $workspace,
            array_values(array_map(DbalValue::text(...), $columns)),
            IncompleteMonths::from(DbalValue::text($row['incomplete_months'])),
            (int) DbalValue::text($row['version']),
            new \DateTimeImmutable(DbalValue::text($row['updated_at'])),
            (bool) $row['goal_marks'],
            (bool) $row['show_changes'],
        );
    }

    public function save(AnnualReportPreferences $preferences, int $expectedVersion): bool
    {
        if (null === $preferences->updatedAt) {
            throw new \UnexpectedValueException('A stored annual selection carries the instant it was saved.');
        }
        $columns = [
            'columns' => json_encode($preferences->columns, JSON_THROW_ON_ERROR),
            'incomplete_months' => $preferences->incompleteMonths->value,
            'goal_marks' => $preferences->goalMarks,
            'show_changes' => $preferences->showChanges,
            'version' => $preferences->version,
            'updated_at' => $preferences->updatedAt->format('Y-m-d H:i:s.uP'),
        ];
        $types = ['goal_marks' => ParameterType::BOOLEAN, 'show_changes' => ParameterType::BOOLEAN];
        if (AnnualReportPreferences::UNSAVED_VERSION === $expectedVersion) {
            try {
                $this->connection->insert('reporting_annual_report_preferences', ['workspace_id' => $preferences->workspace->id, ...$columns], $types);
            } catch (UniqueConstraintViolationException) {
                return false;
            }

            return true;
        }

        return 1 === (int) $this->connection->update(
            'reporting_annual_report_preferences',
            $columns,
            ['workspace_id' => $preferences->workspace->id, 'version' => $expectedVersion],
            $types,
        );
    }
}
