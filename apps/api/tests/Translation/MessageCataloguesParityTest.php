<?php

declare(strict_types=1);

namespace App\Tests\Translation;

use PHPUnit\Framework\TestCase;
use Symfony\Component\Yaml\Yaml;

/** The English server texts hold exactly the keys and placeholders of the French ones. */
final class MessageCataloguesParityTest extends TestCase
{
    public function testEnglishHasTheKeysAndPlaceholdersOfFrench(): void
    {
        $french = self::placeholders('fr');

        self::assertNotEmpty($french);
        self::assertSame($french, self::placeholders('en'));
    }

    /** @return array<string, list<string>> placeholders by dotted key */
    private static function placeholders(string $locale): array
    {
        $found = [];
        $walk = static function (array $node, string $prefix) use (&$walk, &$found): void {
            foreach ($node as $name => $value) {
                if (is_array($value)) {
                    $walk($value, $prefix.$name.'.');
                    continue;
                }
                self::assertIsString($value);
                self::assertNotSame('', trim($value), $prefix.$name);
                preg_match_all('/%\w+%/', $value, $matches);
                $names = array_values(array_unique($matches[0]));
                sort($names);
                $found[$prefix.$name] = $names;
            }
        };
        $catalogue = Yaml::parseFile(\dirname(__DIR__, 2).'/translations/messages.'.$locale.'.yaml');
        self::assertIsArray($catalogue);
        $walk($catalogue, '');
        ksort($found);

        return $found;
    }
}
