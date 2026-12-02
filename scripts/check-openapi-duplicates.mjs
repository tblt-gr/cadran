// Two identical component files publish the same shape under two names, and the generated client
// then carries every copy as its own type.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const componentsDirectory = fileURLToPath(
  new URL('../apps/api/openapi/src/components/', import.meta.url),
);

/**
 * @param {{ path: string, content: string }[]} files
 * @returns {string[][]} groups of paths whose content is identical, line endings and trailing
 *   whitespace aside
 */
export function findDuplicateComponents(files) {
  const groups = new Map();

  for (const { path, content } of files) {
    const normalized = content
      .split(/\r\n?|\n/)
      .map((line) => line.trimEnd())
      .join('\n')
      .trimEnd();
    const hash = createHash('sha256').update(normalized).digest('hex');
    groups.set(hash, [...(groups.get(hash) ?? []), path]);
  }

  return [...groups.values()].filter((paths) => paths.length > 1).map((paths) => paths.sort());
}

function readComponents(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const file = join(entry.parentPath, entry.name);
      return { path: relative(directory, file), content: readFileSync(file, 'utf8') };
    });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const duplicates = findDuplicateComponents(readComponents(componentsDirectory));

  if (duplicates.length > 0) {
    console.error('Identical OpenAPI components, keep one of each group:');
    for (const paths of duplicates) {
      console.error(`- ${paths.join(', ')}`);
    }
    process.exit(1);
  }
}
