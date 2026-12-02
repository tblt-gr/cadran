<?php

declare(strict_types=1);

namespace App\Tests\Architecture;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * A migration that rewrites rows is riskier to upgrade through than one that
 * only changes the schema, and nothing in the version list says which is
 * which. The convention: its description starts with "[data] ", and no schema
 * only migration carries that prefix.
 */
final class MigrationConventionTest extends TestCase
{
    private const MARKER = '[data] ';

    public function testEveryMigrationDescriptionMatchesWhatItDoesOnTheWayUp(): void
    {
        $files = glob(__DIR__.'/../../migrations/*.php');
        self::assertNotFalse($files);
        self::assertNotEmpty($files);

        $offenders = [];
        foreach ($files as $file) {
            $source = (string) file_get_contents($file);
            $changesData = self::changesData($source);
            $marked = str_starts_with(self::description($source), self::MARKER);

            if ($changesData && !$marked) {
                $offenders[] = basename($file).' writes data, or runs SQL that cannot be read, but its description does not start with "[data] "';
            } elseif (!$changesData && $marked) {
                $offenders[] = basename($file).' only changes the schema but its description starts with "[data] "';
            }
        }

        self::assertSame([], $offenders);
    }

    public function testNoMigrationDependsOnApplicationCode(): void
    {
        $files = glob(__DIR__.'/../../migrations/*.php');
        self::assertNotFalse($files);
        self::assertNotEmpty($files);

        $offenders = [];
        foreach ($files as $file) {
            $source = (string) file_get_contents($file);
            if (str_contains($source, 'use App\\') || str_contains($source, '\\App\\')) {
                $offenders[] = basename($file);
            }
        }

        self::assertSame([], $offenders, 'A migration is a frozen script: it must not change behaviour when the domain does.');
    }

    #[DataProvider('detectionCases')]
    public function testDetectionRecognisesDataStatementsOnly(string $upBody, bool $expected, string $otherMethods = '', string $downBody = "\$this->addSql('DELETE FROM t');"): void
    {
        $source = "<?php\nfinal class V extends M {\n public function up(Schema \$schema): void {\n".$upBody."\n }\n public function down(Schema \$schema): void {\n".$downBody."\n }\n".$otherMethods."\n}\n";

        self::assertSame($expected, self::changesData($source));
    }

    /** @return iterable<string, array{0: string, 1: bool, 2?: string, 3?: string}> */
    public static function detectionCases(): iterable
    {
        yield 'insert' => ["\$this->addSql('INSERT INTO t (a) VALUES (1)');", true];
        yield 'lowercase update' => ["\$this->addSql('  update t set a = 1');", true];
        yield 'delete' => ['$this->addSql("DELETE FROM t WHERE a = 1");', true];
        yield 'with update' => ["\$this->addSql('WITH x AS (SELECT 1) UPDATE t SET a = 1');", true];
        yield 'with insert' => ["\$this->addSql('WITH x AS (SELECT 1) INSERT INTO t SELECT * FROM x');", true];
        yield 'leading comment' => ["\$this->addSql('-- fix\nUPDATE t SET a = 1');", true];
        yield 'heredoc' => ["\$this->addSql(<<<'SQL'\n  /* c */\n  INSERT INTO t VALUES (1)\n  SQL);", true];
        yield 'ddl' => ["\$this->addSql('CREATE TABLE t (a INT)');", false];
        yield 'ddl mentioning update' => ["\$this->addSql(\"ALTER TABLE t ADD CONSTRAINT c CHECK (a <> 'UPDATE')\");", false];
        yield 'select only' => ["\$this->addSql('WITH x AS (SELECT 1) SELECT * FROM x');", false];
        yield 'insert in a private method' => ['$this->seed();', true, "private function seed(): void { \$this->addSql('INSERT INTO t VALUES (1)'); }"];
        yield 'insert only in down' => ["\$this->addSql('CREATE TABLE t (a INT)');", false, '', "\$this->addSql('INSERT INTO t VALUES (1)');"];
        yield 'parameterised insert' => ["\$this->addSql('INSERT INTO t (a) VALUES (?)', [1]);", true];
        yield 'connection statement' => ["\$this->connection->executeStatement('UPDATE t SET a = 1');", true];
        yield 'connection insert' => ["\$this->connection->insert('t', ['a' => 1]);", true];
        yield 'connection write in down only' => ["\$this->addSql('CREATE TABLE t (a INT)');", false, '', "\$this->connection->delete('t', ['a' => 1]);"];
        yield 'connection read' => ["\$this->connection->fetchOne('SELECT 1');", false];
        yield 'dynamic statement' => ['$this->addSql($sql);', true];
    }

    private static function description(string $source): string
    {
        $inMethod = false;
        foreach (\PhpToken::tokenize($source) as $token) {
            if ($token->is(T_STRING) && 'getDescription' === $token->text) {
                $inMethod = true;
            }
            if ($inMethod && $token->is(T_CONSTANT_ENCAPSED_STRING)) {
                return stripcslashes(substr($token->text, 1, -1));
            }
        }

        return '';
    }

    private static function changesData(string $source): bool
    {
        foreach (self::statementsOutsideDown($source) as $sql) {
            if (null === $sql) {
                return true;
            }
            $sql = trim((string) preg_replace('~(--[^\n]*|/\*.*?\*/)~s', ' ', $sql));
            if (1 === preg_match('~^(INSERT|UPDATE|DELETE)\b~i', $sql)) {
                return true;
            }
            if (1 === preg_match('~^WITH\b~i', $sql)) {
                $withoutLiterals = (string) preg_replace("~'(?:[^']|'')*'~", "''", $sql);
                if (1 === preg_match('~\b(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b~i', $withoutLiterals)) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * Every statement a migration can run on the way up, whichever method holds
     * it: addSql() and the connection's own write methods.
     *
     * @return list<?string> the SQL, or null when it is not written literally
     */
    private static function statementsOutsideDown(string $source): array
    {
        $tokens = array_values(array_filter(
            \PhpToken::tokenize($source),
            static fn (\PhpToken $t): bool => !$t->is([T_WHITESPACE, T_COMMENT, T_DOC_COMMENT]),
        ));
        $count = count($tokens);
        $statements = [];

        for ($i = 0; $i < $count; ++$i) {
            if ($tokens[$i]->is(T_FUNCTION) && 'down' === ($tokens[$i + 1]->text ?? '')) {
                $i = self::endOfBody($tokens, $i);
                continue;
            }
            $name = $tokens[$i]->text;
            if (!$tokens[$i]->is(T_STRING) || '(' !== ($tokens[$i + 1]->text ?? '')) {
                continue;
            }
            $onConnection = 'connection' === ($tokens[$i - 2]->text ?? '');
            if ($onConnection && in_array($name, ['insert', 'update', 'delete'], true)) {
                // These name a table rather than carry SQL, and always write.
                $statements[] = strtoupper($name);
            } elseif ('addSql' === $name || ($onConnection && 'executeStatement' === $name)) {
                $statements[] = self::literalAt($tokens, $i + 2);
            }
        }

        return $statements;
    }

    /**
     * @param list<\PhpToken> $tokens
     *
     * @return int the index of the brace closing the body of the function at $start
     */
    private static function endOfBody(array $tokens, int $start): int
    {
        $count = count($tokens);
        $depth = 0;
        for ($i = $start; $i < $count; ++$i) {
            if ('{' === $tokens[$i]->text || $tokens[$i]->is(T_CURLY_OPEN)) {
                ++$depth;
            } elseif ('}' === $tokens[$i]->text && 0 === --$depth) {
                return $i;
            }
        }

        return $count;
    }

    /** @param list<\PhpToken> $tokens */
    private static function literalAt(array $tokens, int $index): ?string
    {
        $first = $tokens[$index] ?? null;
        if ($first?->is(T_CONSTANT_ENCAPSED_STRING)) {
            return stripcslashes(substr($first->text, 1, -1));
        }
        if (!$first?->is(T_START_HEREDOC) || !($tokens[$index + 1] ?? null)?->is(T_ENCAPSED_AND_WHITESPACE)) {
            return null;
        }

        $body = '';
        for ($j = $index + 1, $count = count($tokens); $j < $count && !$tokens[$j]->is(T_END_HEREDOC); ++$j) {
            $body .= $tokens[$j]->text;
        }

        return $body;
    }
}
