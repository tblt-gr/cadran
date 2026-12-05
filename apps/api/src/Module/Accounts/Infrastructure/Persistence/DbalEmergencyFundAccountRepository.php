<?php

declare(strict_types=1);

namespace App\Module\Accounts\Infrastructure\Persistence;

use App\Module\Accounts\Domain\Account;
use App\Module\Accounts\Domain\EmergencyFundAccountRepository;
use App\Module\Foundation\Domain\WorkspaceScope;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Symfony\Component\DependencyInjection\Attribute\AsAlias;

#[AsAlias(EmergencyFundAccountRepository::class)]
final readonly class DbalEmergencyFundAccountRepository implements EmergencyFundAccountRepository
{
    public function __construct(private Connection $connection)
    {
    }

    public function listCandidates(WorkspaceScope $workspace, array $ids = []): array
    {
        $listed = [] === $ids ? '' : ' OR id IN (:ids)';
        $rows = $this->connection->fetchAllAssociative(
            'SELECT * FROM account_financial_accounts WHERE workspace_id = :workspace_id AND archived_at IS NULL'
            .' AND (include_in_emergency_fund = true'.$listed.') ORDER BY id'.([] === $ids ? '' : ' FOR UPDATE'),
            ['workspace_id' => $workspace->id, 'ids' => $ids],
            ['ids' => ArrayParameterType::STRING],
        );

        return array_map(static fn (array $row): Account => AccountRow::hydrate($row, $workspace), $rows);
    }
}
