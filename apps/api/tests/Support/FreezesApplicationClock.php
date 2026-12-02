<?php

declare(strict_types=1);

namespace App\Tests\Support;

use App\Module\Foundation\UI\Http\SignedCsrfToken;
use Symfony\Component\Clock\ClockInterface;
use Symfony\Component\Clock\MockClock;

/**
 * Pins the application clock of a WebTestCase, so a test gives the same answer
 * on every calendar day. The using test owns a `$client` and a seeded fixture,
 * and is left signed in as the first owner.
 */
trait FreezesApplicationClock
{
    /** A mid-month Wednesday in Paris, so "running month" branches stay observable. */
    private const string FROZEN_INSTANT = '2026-09-16T10:00:00+02:00';

    private function freezeApplicationClock(string $instant): void
    {
        // Signing in happens under the real clock: the container is rebuilt
        // afterwards, because a clock cannot be replaced once it was used.
        $this->refreshCsrfToken();
        $this->client->request('POST', '/api/v1/session', server: ['CONTENT_TYPE' => 'application/json'], content: json_encode([
            'email' => WorkspaceFixture::OWNER_EMAIL,
            'password' => WorkspaceFixture::OWNER_PASSWORD,
        ], JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame(204);

        $this->client->getKernel()->shutdown();
        $this->client->getKernel()->boot();
        $this->client->disableReboot();
        self::getContainer()->set(ClockInterface::class, new MockClock(new \DateTimeImmutable($instant)));
        $this->refreshCsrfToken();
    }

    /** The frozen calendar day in Paris, carried at UTC midnight like the application's dates. */
    private static function frozenToday(): \DateTimeImmutable
    {
        return new \DateTimeImmutable(
            (new \DateTimeImmutable(self::FROZEN_INSTANT))->setTimezone(new \DateTimeZone('Europe/Paris'))->format('Y-m-d'),
            new \DateTimeZone('UTC'),
        );
    }

    private function refreshCsrfToken(): void
    {
        $this->client->request('GET', '/api/v1/session');
        $csrf = $this->client->getCookieJar()->get(SignedCsrfToken::COOKIE_NAME);
        self::assertNotNull($csrf);
        $this->client->setServerParameter('HTTP_X_CSRF_TOKEN', $csrf->getValue());
    }
}
