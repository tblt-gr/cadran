<?php

declare(strict_types=1);

namespace App\Module\Budget\UI\Http;

use App\Module\Budget\Application\EmergencyFund\EmergencyFundConflict;
use App\Module\Budget\Application\EmergencyFund\EmergencyFundCoverageView;
use App\Module\Budget\Application\EmergencyFund\EmergencyFundInputError;
use App\Module\Budget\Application\EmergencyFund\EmergencyFundPolicyInput;
use App\Module\Budget\Application\EmergencyFund\EmergencyFundPolicyView;
use App\Module\Budget\Application\EmergencyFund\EmergencyFundScopeTooLarge;
use App\Module\Budget\Application\EmergencyFund\ReadEmergencyFundCoverage;
use App\Module\Budget\Application\EmergencyFund\ReadEmergencyFundPolicy;
use App\Module\Budget\Application\EmergencyFund\UpdateEmergencyFundPolicy;
use App\Module\Foundation\Application\WorkspaceAccessDenied;
use App\Module\Foundation\UI\Http\BodyLimit;
use App\Module\Foundation\UI\Http\JsonRequestEnvelope;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final readonly class EmergencyFundController
{
    private const array POLICY_FIELDS = ['essentialMode', 'essentialCategoryIds', 'referenceMode', 'trailingMonths', 'targetMonths', 'version'];
    /** A months target needs none of these: a body that omits them keeps the months mode. */
    private const array TARGET_FIELDS = ['targetMode', 'targetAmount', 'targetRatio'];
    /** Omitted keeps the membership of the fund. */
    private const string ACCOUNTS_FIELD = 'accountIds';

    public function __construct(private JsonRequestEnvelope $envelope, private GoalProblems $problems)
    {
    }

    // Ranked above `/goals/{id}`, which would otherwise answer this path as an unknown goal.
    #[Route('/api/v1/goals/emergency-fund', name: 'api_v1_goals_emergency_fund', methods: ['GET'], priority: 10)]
    public function coverage(Request $request, ReadEmergencyFundCoverage $read): Response
    {
        try {
            return $this->envelope->json(self::coverageRepresentation($read($request->query->get('asOf'))));
        } catch (EmergencyFundInputError $error) {
            return $this->problems->problem('future_emergency_fund_as_of' === $error->errorCode ? Response::HTTP_UNPROCESSABLE_ENTITY : Response::HTTP_BAD_REQUEST, $error->errorCode);
        } catch (EmergencyFundScopeTooLarge) {
            return $this->problems->problem(Response::HTTP_UNPROCESSABLE_ENTITY, 'emergency_fund_scope_too_large');
        } catch (WorkspaceAccessDenied) {
            return $this->problems->problem(Response::HTTP_FORBIDDEN, 'emergency_fund_forbidden');
        }
    }

    #[Route('/api/v1/goals/emergency-fund/policy', name: 'api_v1_goals_emergency_fund_policy_read', methods: ['GET'], priority: 10)]
    public function readPolicy(ReadEmergencyFundPolicy $read): Response
    {
        try {
            return $this->envelope->json(self::policyRepresentation($read()));
        } catch (WorkspaceAccessDenied) {
            return $this->problems->problem(Response::HTTP_FORBIDDEN, 'emergency_fund_forbidden');
        }
    }

    #[Route('/api/v1/goals/emergency-fund/policy', name: 'api_v1_goals_emergency_fund_policy_update', methods: ['PUT'], priority: 10)]
    public function updatePolicy(Request $request, UpdateEmergencyFundPolicy $update): Response
    {
        $body = $this->envelope->body($request, BodyLimit::Standard, 'api.problem.budget_payload_too_large');
        if ($body instanceof Response) {
            return $body;
        }
        try {
            $result = $update(self::policyInput($body));
        } catch (EmergencyFundInputError $error) {
            return $this->problems->problem(Response::HTTP_UNPROCESSABLE_ENTITY, $error->errorCode);
        } catch (EmergencyFundConflict $error) {
            return $this->problems->problem(Response::HTTP_CONFLICT, $error->errorCode);
        } catch (WorkspaceAccessDenied) {
            return $this->problems->problem(Response::HTTP_FORBIDDEN, 'emergency_fund_forbidden');
        }

        return $this->envelope->json(self::policyRepresentation($result));
    }

    /** @param array<mixed> $body */
    private static function policyInput(array $body): EmergencyFundPolicyInput
    {
        $malformed = new EmergencyFundInputError('invalid_emergency_fund_policy', 'The policy body is malformed.');
        foreach (array_keys($body) as $key) {
            if (!in_array($key, [...self::POLICY_FIELDS, ...self::TARGET_FIELDS, self::ACCOUNTS_FIELD], true)) {
                throw $malformed;
            }
        }
        foreach (self::POLICY_FIELDS as $key) {
            if (!array_key_exists($key, $body)) {
                throw $malformed;
            }
        }
        $ids = $body['essentialCategoryIds'];
        if (!is_array($ids) || !array_is_list($ids)) {
            throw $malformed;
        }
        $categoryIds = [];
        foreach ($ids as $id) {
            $categoryIds[] = is_string($id) ? $id : throw $malformed;
        }
        $accountIds = null;
        if (array_key_exists(self::ACCOUNTS_FIELD, $body)) {
            $listed = $body[self::ACCOUNTS_FIELD];
            if (!is_array($listed) || !array_is_list($listed)) {
                throw $malformed;
            }
            $accountIds = [];
            foreach ($listed as $id) {
                $accountIds[] = is_string($id) ? $id : throw $malformed;
            }
        }
        $trailing = $body['trailingMonths'];
        if (!is_string($body['essentialMode']) || !is_string($body['referenceMode']) || !is_string($body['targetMonths']) || !is_int($body['version']) || (null !== $trailing && !is_int($trailing))) {
            throw $malformed;
        }

        $mode = $body['targetMode'] ?? 'MONTHS';
        $amount = $body['targetAmount'] ?? null;
        $ratio = $body['targetRatio'] ?? null;
        if (!is_string($mode) || (null !== $ratio && !is_string($ratio)) || (null !== $amount && (!is_array($amount) || !is_string($amount['value'] ?? null) || !is_string($amount['assetCode'] ?? null) || 2 !== count($amount)))) {
            throw $malformed;
        }

        return new EmergencyFundPolicyInput($body['essentialMode'], $categoryIds, $body['referenceMode'], $trailing, $body['targetMonths'], $body['version'], $mode, null === $amount ? null : $amount['value'], null === $amount ? null : $amount['assetCode'], $ratio, $accountIds);
    }

    /** @return array<string, mixed> */
    private static function policyRepresentation(EmergencyFundPolicyView $view): array
    {
        return [
            'essentialMode' => $view->essentialMode,
            'essentialCategories' => $view->essentialCategories,
            'referenceMode' => $view->referenceMode,
            'trailingMonths' => $view->trailingMonths,
            'targetMonths' => $view->targetMonths,
            'version' => $view->version,
            'targetMode' => $view->targetMode,
            'targetAmount' => null === $view->targetAmount ? null : ['value' => $view->targetAmount, 'assetCode' => $view->targetAssetCode],
            'targetRatio' => $view->targetRatio,
            'accountIds' => $view->accountIds,
        ];
    }

    /** @return array<string, mixed> */
    private static function coverageRepresentation(EmergencyFundCoverageView $view): array
    {
        return [
            'asOf' => $view->asOf,
            'liquidAssets' => [
                'value' => $view->liquidAssets,
                'assetCode' => $view->liquidAssetCode,
                'reason' => $view->liquidReason,
                'accounts' => $view->accounts,
            ],
            'reference' => [
                'start' => $view->referenceStart,
                'end' => $view->referenceEnd,
                'usedMonths' => $view->usedMonths,
                'expectedMonths' => $view->expectedMonths,
                'excludedMonths' => $view->excludedMonths,
                'average' => $view->average,
                'averageReason' => $view->averageReason,
                'assetCode' => $view->referenceAssetCode,
                'months' => $view->months,
            ],
            'targetMonths' => $view->targetMonths,
            'target' => [
                'mode' => $view->targetMode,
                'amount' => null === $view->targetAmount ? null : ['value' => $view->targetAmount, 'assetCode' => $view->targetAssetCode],
                'ratio' => $view->targetRatio,
                'impliedMonths' => $view->impliedTargetMonths,
                'incomeAverage' => $view->incomeAverage,
            ],
            'requiredAmount' => $view->requiredAmount,
            'gap' => $view->gap,
            'coveredMonths' => $view->coveredMonths,
            'coveredMonthsDisplay' => $view->coveredMonthsDisplay,
            'reason' => $view->reason,
            'quality' => $view->quality,
        ];
    }
}
