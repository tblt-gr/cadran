<?php

declare(strict_types=1);

namespace App\Module\Transactions\Infrastructure\Persistence;

use App\Module\Accounts\Application\MovingAccountsReader;
use App\Module\Foundation\Domain\WorkspaceScope;
use App\Module\Foundation\Infrastructure\Persistence\DbalValue;
use Doctrine\DBAL\Connection;

final readonly class DbalMovingAccountsReader implements MovingAccountsReader
{
    public function __construct(private Connection $connection)
    {
    }

    public function accountIdsBetween(WorkspaceScope $workspace, \DateTimeImmutable $from, \DateTimeImmutable $to): array
    {
        $ids = $this->connection->fetchFirstColumn(
            'SELECT DISTINCT account_id FROM transaction_transactions'
            ." WHERE workspace_id = :workspace_id AND state IN ('BOOKED', 'PENDING') AND voided_at IS NULL"
            .' AND booked_on BETWEEN :from_day AND :to_day ORDER BY account_id',
            [
                'workspace_id' => $workspace->id,
                'from_day' => $from->format('Y-m-d'),
                'to_day' => $to->format('Y-m-d'),
            ],
        );

        return array_map(DbalValue::text(...), $ids);
    }
}
