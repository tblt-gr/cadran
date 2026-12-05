<?php

declare(strict_types=1);

namespace App\Module\Transactions\UI\Http;

use App\Module\Foundation\UI\Http\ProblemMapper;
use App\Module\Transactions\Application\InvalidSuggestionQuery;
use App\Module\Transactions\Application\SuggestionKind;
use App\Module\Transactions\Application\SuggestLabelMatches;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Previous entries to repeat while typing a label: read only, no audit and nothing logged. */
final readonly class TransactionSuggestionController
{
    private const array QUERY_FIELDS = ['q', 'kind', 'limit'];

    public function __construct(
        private TransactionHttpEnvelope $envelope,
        private ProblemMapper $problems,
        #[Autowire(service: 'limiter.transaction_suggestions')]
        private RateLimiterFactoryInterface $limiter,
    ) {
    }

    #[Route('/api/v1/transactions/suggestions', name: 'api_v1_transactions_suggestions', methods: ['GET'], priority: 10)]
    public function suggestions(Request $request, #[CurrentUser] UserInterface $user, SuggestLabelMatches $suggest): Response
    {
        // One budget per user, so a new session does not refill it, keyed by a digest so the
        // limiter's storage never holds the email itself.
        $quota = $this->limiter->create(hash('sha256', $user->getUserIdentifier()))->consume();
        if (!$quota->isAccepted()) {
            return $this->envelope->problem(
                Response::HTTP_TOO_MANY_REQUESTS,
                'api.problem.transaction_suggestions_throttled',
                headers: ['Retry-After' => (string) max(1, $quota->getRetryAfter()->getTimestamp() - time())],
            );
        }

        try {
            [$q, $kind, $limit] = self::parse($request);
            $items = $suggest($q, $kind, $limit);
        } catch (\Throwable $exception) {
            return $this->problems->respond($exception, TransactionProblems::suggestions());
        }

        return $this->envelope->json(['items' => array_map(TransactionSuggestionRepresentation::one(...), $items)]);
    }

    /**
     * @return array{string, SuggestionKind, int}
     *
     * @throws InvalidSuggestionQuery
     */
    private static function parse(Request $request): array
    {
        $query = $request->query->all();
        if ([] !== array_diff(array_keys($query), self::QUERY_FIELDS)) {
            throw new InvalidSuggestionQuery('Unknown suggestion parameter.');
        }
        foreach (self::QUERY_FIELDS as $field) {
            if (isset($query[$field]) && !is_string($query[$field])) {
                throw new InvalidSuggestionQuery('A suggestion parameter must be a single value.');
            }
        }
        $kind = SuggestionKind::tryFrom($request->query->has('kind') ? $request->query->getString('kind') : SuggestionKind::TRANSACTION->value)
            ?? throw new InvalidSuggestionQuery('Unknown suggestion kind.');
        $limit = $request->query->has('limit') ? $request->query->getString('limit') : (string) SuggestLabelMatches::DEFAULT_LIMIT;
        if (1 !== preg_match('/^[0-9]{1,3}$/D', $limit)) {
            throw new InvalidSuggestionQuery('The suggestion limit must be an integer.');
        }

        return [$request->query->getString('q'), $kind, (int) $limit];
    }
}
