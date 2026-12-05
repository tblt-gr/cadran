<?php

declare(strict_types=1);

namespace App\Module\Transactions\Application;

enum SuggestionKind: string
{
    case TRANSACTION = 'TRANSACTION';
    case TRANSFER = 'TRANSFER';
}
