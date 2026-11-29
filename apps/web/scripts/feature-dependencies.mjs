// Dependency rules between the folders of src/. Pure functions: the CLI feeds them the sources.

/** Two-way pairs that predate the check. The list only shrinks. */
export const KNOWN_TWO_WAY = [
  'accounts|portfolio',
  'auth|dashboard',
  'budget|categories',
  'budget|goals',
  'budget|reports',
  'budget|transactions',
  'investments|portfolio',
];

const SHARED_FOLDERS = ['components', 'hooks', 'lib'];

/** Building-block features, with the only features each of them may import. */
const LEAF_FEATURES = { 'account-groups': ['auth'] };

// Static imports, re-exports, side-effect imports and `import()`; `vi.mock` paths are not matched.
const FEATURE_IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]@\/features\/([^/'"]+)/g;

function ownerOf(path) {
  const [root, name] = path.split('/');
  return root === 'features' ? { feature: name } : { folder: root };
}

/**
 * @param files `{ path, source }` entries, paths relative to src/ with forward slashes, specs excluded.
 * @returns one message per broken rule, naming the files involved.
 */
export function featureDependencyViolations(files, knownTwoWay = KNOWN_TWO_WAY) {
  const violations = [];
  const edges = new Map();

  for (const { path, source } of files) {
    const { feature, folder } = ownerOf(path);

    for (const [, target] of source.matchAll(FEATURE_IMPORT)) {
      if (SHARED_FOLDERS.includes(folder)) {
        violations.push(
          `${path}: ${folder}/ is shared code and must not import a feature (${target}).`,
        );
      }

      if (feature === undefined || feature === target) {
        continue;
      }

      if (LEAF_FEATURES[feature] && !LEAF_FEATURES[feature].includes(target)) {
        violations.push(
          `${path}: ${feature} may import no feature but ${LEAF_FEATURES[feature].join(', ')} (${target}).`,
        );
      }

      const key = `${feature}>${target}`;
      edges.set(key, (edges.get(key) ?? new Set()).add(path));
    }
  }

  const twoWay = new Set();

  for (const [key, importers] of edges) {
    const [from, to] = key.split('>');
    const back = edges.get(`${to}>${from}`);

    if (!back || from > to) {
      continue;
    }

    const pair = `${from}|${to}`;
    twoWay.add(pair);

    if (!knownTwoWay.includes(pair)) {
      violations.push(
        `${pair}: two features must not import each other.\n` +
          `  ${from} imports ${to} in ${[...importers].sort().join(', ')}\n` +
          `  ${to} imports ${from} in ${[...back].sort().join(', ')}`,
      );
    }
  }

  for (const pair of knownTwoWay) {
    if (!twoWay.has(pair)) {
      violations.push(
        `${pair}: listed in KNOWN_TWO_WAY (scripts/feature-dependencies.mjs) but no longer two-way, remove it.`,
      );
    }
  }

  return violations;
}
