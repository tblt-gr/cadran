<?php

declare(strict_types=1);

namespace App\Tests\Support;

use Doctrine\DBAL\Connection;
use PHPUnit\Framework\Assert;

/**
 * Waits until concurrent workers are really queued behind the locks of the
 * test connection, instead of hoping a fixed sleep was long enough. A second
 * waiter on one row queues behind the first rather than behind the holder, so
 * the whole chain starting at the test connection is counted.
 */
final class PostgresLockProbe
{
    public static function waitUntilBlocked(Connection $connection, int $workers, float $timeoutSeconds = 10.0): void
    {
        $pid = $connection->fetchOne('SELECT pg_backend_pid()');
        $blocked = 0;
        $deadline = microtime(true) + $timeoutSeconds;

        do {
            // The caller holds a transaction open, in which the activity view
            // is otherwise frozen at its first read.
            $connection->executeQuery('SELECT pg_stat_clear_snapshot()');
            $count = $connection->fetchOne(<<<'SQL'
                WITH RECURSIVE blocked (pid) AS (
                    SELECT pid FROM pg_stat_activity WHERE :pid = ANY(pg_blocking_pids(pid))
                    UNION
                    SELECT a.pid FROM pg_stat_activity a JOIN blocked b ON b.pid = ANY(pg_blocking_pids(a.pid))
                )
                SELECT count(*) FROM blocked
                SQL, ['pid' => $pid]);
            Assert::assertIsNumeric($count);
            $blocked = (int) $count;
            if ($blocked >= $workers) {
                Assert::assertGreaterThanOrEqual($workers, $blocked);

                return;
            }
            usleep(5_000);
        } while (microtime(true) < $deadline);

        Assert::fail(sprintf('Expected %d blocked backends, observed %d after %.1f seconds.', $workers, $blocked, $timeoutSeconds));
    }
}
