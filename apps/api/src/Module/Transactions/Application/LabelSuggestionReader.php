<?php

declare(strict_types=1);

namespace App\Module\Transactions\Application;

use App\Module\Foundation\Domain\WorkspaceScope;

interface LabelSuggestionReader
{
    /** The most recent rows grouped by the use case, never more. */
    public const int SCAN_LIMIT = 2000;

    /**
     * Booked or pending expense, income and fee rows on or after $since whose display or raw label
     * has a word starting with $q (already trimmed), newest first, at most {@see SCAN_LIMIT}.
     *
     * @return list<SuggestionCandidate>
     */
    public function transactions(WorkspaceScope $workspace, string $q, \DateTimeImmutable $since): array;

    /**
     * The same for the source leg of each live transfer, with the target leg beside it.
     *
     * @return list<SuggestionCandidate>
     */
    public function transfers(WorkspaceScope $workspace, string $q, \DateTimeImmutable $since): array;

    /**
     * The category of each given transaction that has splits, by transaction identifier.
     *
     * @param list<string> $transactionIds
     *
     * @return array<string, list<string>>
     */
    public function splitCategories(WorkspaceScope $workspace, array $transactionIds): array;
}
