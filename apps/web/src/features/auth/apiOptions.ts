/** The `Idempotency-Key` of a create, chosen once per submit so a CSRF retry replays the same one. */
export function idempotencyOptions(key: string) {
  return { headers: { 'Idempotency-Key': key } };
}
