<?php

declare(strict_types=1);

namespace App\Module\Reporting\UI\Http;

use App\Module\Foundation\UI\Http\ProblemMapper;
use App\Module\Reporting\Application\PeriodFlowQuery;
use App\Module\Reporting\Application\ReadPeriodFlows;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Contracts\Translation\TranslatorInterface;

final readonly class PeriodFlowController
{
    public function __construct(
        private ProblemMapper $problems,
        private TranslatorInterface $translator,
    ) {
    }

    #[Route('/api/v1/reports/flows', name: 'api_v1_reports_flows', methods: ['GET'])]
    public function __invoke(Request $request, ReadPeriodFlows $read): Response
    {
        try {
            $view = $read(PeriodFlowQuery::parse(
                self::query($request, 'from'),
                self::query($request, 'to'),
                self::query($request, 'mode'),
                self::query($request, 'incompleteMonths'),
                self::query($request, 'axis'),
            ));
        } catch (\Throwable $exception) {
            return $this->problems->respond($exception, ReportingProblems::periodFlow());
        }

        return new JsonResponse(PeriodFlowRepresentation::of($view, $this->translator), Response::HTTP_OK, ['Cache-Control' => 'no-store']);
    }

    private static function query(Request $request, string $name): ?string
    {
        return $request->query->has($name) ? $request->query->getString($name) : null;
    }
}
