import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stylesRoot = path.join(webRoot, 'src');
const variablesPath = path.join(stylesRoot, 'styles', 'variables.css');

async function collectFiles(directory, pattern) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        return collectFiles(entryPath, pattern);
      }

      return entry.isFile() && pattern.test(entry.name) ? [entryPath] : [];
    }),
  );

  return files.flat();
}

const tokenizedProperties = [
  /^(?:margin|padding)(?:-.+)?$/,
  /^(?:gap|row-gap|column-gap)$/,
  /^(?:color|background|background-color|fill|stroke)$/,
  /^(?:font-size|font-weight|line-height|letter-spacing)$/,
  /^border(?:-(?!collapse).+)?$/,
  /^outline(?:-.+)?$/,
  /^box-shadow$/,
  /^(?:text-decoration-thickness|text-underline-offset)$/,
  /^(?:transition|transition-duration|animation|animation-duration)$/,
];

const allowedKeywords = new Set(['inherit', 'none', 'currentColor']);
const variablesSource = await readFile(variablesPath, 'utf8');
const definedTokens = new Set(
  [...variablesSource.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gim)].map((match) => match[1]),
);
const errors = [];

for (const filePath of await collectFiles(stylesRoot, /\.css$/)) {
  const source = await readFile(filePath, 'utf8');
  const relativePath = path.relative(webRoot, filePath);

  if (filePath !== variablesPath) {
    for (const match of source.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gim)) {
      errors.push(
        `${relativePath}: custom property ${match[1]} must be declared in src/styles/variables.css`,
      );
    }

    // @font-face descriptors (font-weight ranges, unicode-range) describe a font file, not a
    // styled element, so they are not design tokens.
    const sourceWithoutComments = source
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/@font-face\s*\{[^}]*\}/g, '');

    for (const match of sourceWithoutComments.matchAll(/^\s*([a-z-]+)\s*:\s*([^;]+);/gim)) {
      const [, property, rawValue] = match;
      const value = rawValue.trim();

      if (tokenizedProperties.some((pattern) => pattern.test(property))) {
        const usesToken = value.includes('var(');
        const isAllowedKeyword = allowedKeywords.has(value);
        const valueWithoutFunctions = value.replace(/(?:var|env)\([^)]*\)/g, '');
        const containsLiteralNumber = /(?:^|[^a-z-])-?\d*\.?\d+(?:[a-z%]+)?/i.test(
          valueWithoutFunctions,
        );

        if ((!usesToken && !isAllowedKeyword) || containsLiteralNumber) {
          errors.push(
            `${relativePath}: ${property} must use tokens exclusively from src/styles/variables.css`,
          );
        }
      }
    }

    if (/(?:#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\()/i.test(sourceWithoutComments)) {
      errors.push(`${relativePath}: literal colors must be declared in src/styles/variables.css`);
    }
  }

  for (const match of source.matchAll(/var\((--[a-z0-9-]+)\)/gim)) {
    if (!definedTokens.has(match[1])) {
      errors.push(`${relativePath}: ${match[1]} is not declared in src/styles/variables.css`);
    }
  }
}

const primitivesSource = await readFile(path.join(stylesRoot, 'styles', 'primitives.css'), 'utf8');

// A bare <input> must never fall back to the browser default look.
if (!/:where\(\s*input:not\([^)]*\)[\s\S]*?textarea\s*\)\s*\{[^}]*border:/.test(primitivesSource)) {
  errors.push(
    'src/styles/primitives.css: the zero-specificity base style for input, select and textarea is missing',
  );
}

// Colours written in scripts and markup. The exceptions are data or paint without a stylesheet: the
// default colour of a user's group or category, and the theme-color of the installed-app bar.
const colorLiteralAllowed = new Set([
  'src/features/account-groups/group-color.ts',
  'src/features/categories/category-color-picker/CategoryColorPicker.tsx',
  'src/lib/appearance.ts',
]);
for (const filePath of await collectFiles(stylesRoot, /\.tsx?$/)) {
  const relativePath = path.relative(webRoot, filePath).split(path.sep).join('/');
  if (/\.spec\.|fixture/i.test(relativePath) || colorLiteralAllowed.has(relativePath)) continue;
  const source = (await readFile(filePath, 'utf8')).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');

  if (/['"`](?:#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})['"`]|(?:rgb|hsl)a?\()/i.test(source)) {
    errors.push(`${relativePath}: literal colors must be declared in src/styles/variables.css`);
  }
}

if (errors.length > 0) {
  console.error(
    ['CSS token validation failed:', ...errors.map((error) => `- ${error}`)].join('\n'),
  );
  process.exitCode = 1;
} else {
  console.log('CSS token validation passed.');
}
