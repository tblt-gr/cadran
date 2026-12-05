<?php

declare(strict_types=1);

namespace App\Module\Reporting\UI\Http;

use App\Module\Foundation\Application\WorkspaceAccessDenied;
use App\Module\Foundation\UI\Http\IncludeUpcomingQuery;
use App\Module\Foundation\UI\Http\JsonRequestEnvelope;
use App\Module\Reporting\Application\InvalidMonthlyLedgerQuery;
use App\Module\Reporting\Application\MonthlyProjectionScopeTooLarge;
use App\Module\Reporting\Application\ReadMonthlyFlows;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Contracts\Translation\TranslatorInterface;

final readonly class MonthlyFlowController
{
    public function __construct(
        private JsonRequestEnvelope $envelope,
        private TranslatorInterface $translator,
    ) {
    }

    #[Route('/api/v1/reports/monthly/flows', name: 'api_v1_reports_monthly_flows', methods: ['GET'])]
    public function __invoke(Request $request, ReadMonthlyFlows $read): Response
    {
        $includeUpcoming = IncludeUpcomingQuery::of($request);
        if (null === $includeUpcoming) {
            return $this->envelope->problem(Response::HTTP_BAD_REQUEST, 'api.problem.invalid_monthly_ledger_query');
        }
        $axis = $request->query->get('axis');
        try {
            $view = $read($request->query->getString('month'), is_string($axis) && '' !== $axis ? $axis : null, $includeUpcoming);
        } catch (InvalidMonthlyLedgerQuery) {
            return $this->envelope->problem(Response::HTTP_BAD_REQUEST, 'api.problem.invalid_monthly_ledger_query');
        } catch (MonthlyProjectionScopeTooLarge) {
            return $this->envelope->problem(Response::HTTP_UNPROCESSABLE_ENTITY, 'api.problem.monthly_ledger_scope_too_large', MonthlyLedgerController::TYPE_SCOPE_TOO_LARGE);
        } catch (WorkspaceAccessDenied) {
            return $this->envelope->problem(Response::HTTP_FORBIDDEN, 'api.problem.monthly_projection_forbidden');
        }

        return new JsonResponse(MonthlyFlowRepresentation::flows($view, $this->translator), headers: ['Cache-Control' => 'no-store']);
    }
}
