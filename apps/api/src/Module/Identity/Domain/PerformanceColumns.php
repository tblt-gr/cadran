<?php

declare(strict_types=1);

namespace App\Module\Identity\Domain;

use App\Module\Foundation\Domain\Uuid;

/**
 * Which columns of the performance table each investment account shows, in order. An account
 * without an entry shows them all. The set of valid ids belongs to the web client, which drops
 * the ones it does not know: only their shape and their number are checked here.
 */
final readonly class PerformanceColumns
{
    public const int MAX_ACCOUNTS = 200;
    public const int MAX_COLUMNS = 20;
    private const string COLUMN_ID = '/^[a-z][A-Za-z0-9_.-]{0,40}$/D';

    /** @param array<string, list<string>> $byAccount */
    private function __construct(public array $byAccount)
    {
    }

    public static function none(): self
    {
        return new self([]);
    }

    /**
     * @param array<mixed> $document a stored or submitted map of account id to column ids
     *
     * @throws InvalidPerformanceColumns
     */
    public static function fromDocument(array $document): self
    {
        if (count($document) > self::MAX_ACCOUNTS) {
            throw new InvalidPerformanceColumns(sprintf('At most %d accounts choose their columns.', self::MAX_ACCOUNTS));
        }
        $byAccount = [];
        foreach ($document as $accountId => $ids) {
            if (!is_string($accountId) || !Uuid::isValid($accountId)) {
                throw new InvalidPerformanceColumns('Columns are chosen per account UUID.');
            }
            $byAccount[$accountId] = self::columns($ids);
        }

        return new self($byAccount);
    }

    /** @return list<string> */
    private static function columns(mixed $ids): array
    {
        if (!is_array($ids) || !array_is_list($ids) || count($ids) > self::MAX_COLUMNS) {
            throw new InvalidPerformanceColumns(sprintf('An account lists at most %d column ids.', self::MAX_COLUMNS));
        }
        $columns = [];
        foreach ($ids as $id) {
            if (!is_string($id) || 1 !== preg_match(self::COLUMN_ID, $id)) {
                throw new InvalidPerformanceColumns('A column id starts with a lower case letter and holds at most 41 characters.');
            }
            if (in_array($id, $columns, true)) {
                throw new InvalidPerformanceColumns('A column is listed once.');
            }
            $columns[] = $id;
        }

        return $columns;
    }
}
