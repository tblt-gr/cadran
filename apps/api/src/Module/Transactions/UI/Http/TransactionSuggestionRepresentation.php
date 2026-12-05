<?php

declare(strict_types=1);

namespace App\Module\Transactions\UI\Http;

use App\Module\Transactions\Application\SuggestionKind;
use App\Module\Transactions\Application\TransactionSuggestionView;
use App\Module\Transactions\Application\TransferSuggestionView;

final readonly class TransactionSuggestionRepresentation
{
    /** @return array<string, mixed> */
    public static function one(TransactionSuggestionView|TransferSuggestionView $suggestion): array
    {
        if ($suggestion instanceof TransferSuggestionView) {
            return [
                'kind' => SuggestionKind::TRANSFER->value,
                'label' => $suggestion->label,
                'sourceAccountId' => $suggestion->sourceAccountId,
                'targetAccountId' => $suggestion->targetAccountId,
                'sourceAmount' => $suggestion->sourceAmount,
                'targetAmount' => $suggestion->targetAmount,
                'amountVariation' => $suggestion->amountVariation,
                'occurrences' => $suggestion->occurrences,
                'lastBookedOn' => $suggestion->lastBookedOn,
            ];
        }

        return [
            'kind' => SuggestionKind::TRANSACTION->value,
            'label' => $suggestion->label,
            'nature' => $suggestion->nature,
            'accountId' => $suggestion->accountId,
            'categoryId' => $suggestion->categoryId,
            'categoryLabel' => $suggestion->categoryLabel,
            'categoryColor' => $suggestion->categoryColor,
            'categoryIcon' => $suggestion->categoryIcon,
            'counterparty' => $suggestion->counterparty,
            'amount' => $suggestion->amount,
            'amountVariation' => $suggestion->amountVariation,
            'occurrences' => $suggestion->occurrences,
            'lastBookedOn' => $suggestion->lastBookedOn,
        ];
    }
}
