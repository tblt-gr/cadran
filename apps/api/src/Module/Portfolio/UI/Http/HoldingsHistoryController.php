<?php

declare(strict_types=1);

namespace App\Module\Portfolio\UI\Http;

use App\Module\Foundation\UI\Http\JsonRequestEnvelope;
use App\Module\Foundation\UI\Http\ProblemMapper;
use App\Module\Portfolio\Application\InvalidHoldingsHistoryQuery;
use App\Module\Portfolio\Application\ReadHoldingsHistory;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final readonly class HoldingsHistoryController
{
    public function __construct(private JsonRequestEnvelope $envelope, private ProblemMapper $problems)
    {
    }

    #[Route('/api/v1/holdings/history', name: 'api_v1_holdings_history', methods: ['GET'])]
    public function __invoke(Request $request, ReadHoldingsHistory $read): Response
    {
        try {
            return $this->envelope->json($read(self::parameter($request, 'by'), self::parameter($request, 'from'), self::parameter($request, 'to')));
        } catch (\Throwable $exception) {
            return $this->problems->respond($exception, PortfolioProblems::holdingsHistory());
        }
    }

    private static function parameter(Request $request, string $name): ?string
    {
        $value = $request->query->all()[$name] ?? null;
        if (null !== $value && !is_string($value)) {
            throw new InvalidHoldingsHistoryQuery('A history parameter is a string.');
        }

        return $value;
    }
}
