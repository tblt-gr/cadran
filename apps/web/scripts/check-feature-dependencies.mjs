import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { featureDependencyViolations } from './feature-dependencies.mjs';

const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

const entries = await readdir(sourceRoot, { recursive: true, withFileTypes: true });
const files = await Promise.all(
  entries
    .filter((entry) => entry.isFile() && /(?<!\.spec)\.tsx?$/.test(entry.name))
    .map(async (entry) => {
      const filePath = path.join(entry.parentPath, entry.name);

      return {
        path: path.relative(sourceRoot, filePath).split(path.sep).join('/'),
        source: await readFile(filePath, 'utf8'),
      };
    }),
);

const violations = featureDependencyViolations(files);

if (violations.length > 0) {
  console.error(violations.join('\n'));
  process.exit(1);
}
