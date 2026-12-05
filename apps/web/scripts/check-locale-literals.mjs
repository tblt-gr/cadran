import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isChecked, localeLiterals } from './locale-literals.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

const offenders = readdirSync(root, { recursive: true })
  .map((file) => file.split(path.sep).join('/'))
  .filter(isChecked)
  .flatMap((file) =>
    localeLiterals(file, readFileSync(path.join(root, file), 'utf8')).map(
      ({ line, text }) => `src/${file}:${line}: ${text}`,
    ),
  );

if (offenders.length > 0) {
  console.error(
    `Locale or French literal outside the dictionaries (use t() and i18n.language):\n${offenders.join('\n')}`,
  );
  process.exit(1);
}
