<?php

declare(strict_types=1);

namespace App\Module\Reporting\Domain;

final readonly class MonthlyFlowNode
{
    public const string KIND_INCOME = 'INCOME';
    public const string KIND_TOTAL = 'TOTAL';
    public const string KIND_EXPENSE = 'EXPENSE';
    public const string KIND_SAVINGS = 'SAVINGS';
    public const string KIND_DEFICIT = 'DEFICIT';

    public const string ROLE_CATEGORY = 'category';
    public const string ROLE_TOTAL = 'total';
    public const string ROLE_SAVINGS = 'savings';
    public const string ROLE_DEFICIT = 'deficit';
    public const string ROLE_OTHERS = 'others';
    public const string ROLE_DIRECT = 'direct';
    public const string ROLE_REFUND = 'refund';
    public const string ROLE_SAVINGS_ACCOUNT = 'savings_account';
    public const string ROLE_SAVINGS_REMAINDER = 'savings_remainder';
    public const string ROLE_UNCATEGORIZED = 'uncategorized';
    public const string ROLE_UNCATEGORIZED_REFUND = 'uncategorized_refund';

    /**
     * `$role` tells the presentation which wording a node without a category label takes; `$label` is the
     * category label for the roles `category`, `direct` and `refund`, the account name for `savings_account`, null otherwise.
     */
    public function __construct(
        public string $id,
        public int $column,
        public string $kind,
        public string $role,
        public ?string $label,
        public ?string $color,
        public ?string $categoryId,
    ) {
    }
}
