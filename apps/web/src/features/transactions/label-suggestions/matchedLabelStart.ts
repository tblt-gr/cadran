const fold = (character: string) => character.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * The first stretch of `label` that the typed `query` matched, as UTF-16 offsets, or `null`. The
 * match is case and accent insensitive and begins at a word start, like the search that proposed
 * the label.
 */
export function matchedLabelStart(
  label: string,
  query: string,
): { end: number; start: number } | null {
  const needle = Array.from(query.trim()).map(fold).join('');
  if (needle === '') return null;
  const characters = Array.from(label);
  let offset = 0;
  for (let index = 0; index < characters.length; index += 1) {
    const previous = characters[index - 1];
    if (index === 0 || previous === undefined || !/[\p{L}\p{N}]/u.test(previous)) {
      let folded = '';
      let length = 0;
      for (let end = index; end < characters.length; end += 1) {
        folded += fold(characters[end]!);
        length += characters[end]!.length;
        if (folded === needle) return { end: offset + length, start: offset };
        if (!needle.startsWith(folded)) break;
      }
    }
    offset += characters[index]!.length;
  }
  return null;
}
