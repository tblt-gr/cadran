import { canonicalHex } from '@/lib/default-colours';

/** This allowlist is also the rendering boundary: arbitrary CSS never reaches an attribute. */
export function canonicalCategoryColor(value: string | null | undefined): string | null {
  return canonicalHex(value);
}
