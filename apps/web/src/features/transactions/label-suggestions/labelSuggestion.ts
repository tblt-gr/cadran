import type { TransactionLabelSuggestion, TransferLabelSuggestion } from '@cadran/api-client';

export type LabelSuggestion = TransactionLabelSuggestion | TransferLabelSuggestion;

export type SuggestionKind = LabelSuggestion['kind'];

export type SuggestionOfKind<K extends SuggestionKind> = Extract<LabelSuggestion, { kind: K }>;
