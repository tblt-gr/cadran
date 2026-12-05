import ts from 'typescript';

const LOCALE = /^fr(-FR)?$/;
const ACCENTED = /[àâäçéèêëîïôöùûüÿœæ]/i;

/**
 * The literals of one source file that belong to a dictionary or to the active language: a French
 * locale tag, or any string, template part or JSX text holding a French accented letter.
 */
export function localeLiterals(fileName, source) {
  const found = [];
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const visit = (node) => {
    const text =
      ts.isStringLiteralLike(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isJsxText(node)
        ? node.text
        : null;
    if (text !== null && (LOCALE.test(text) || ACCENTED.test(text))) {
      const { line } = file.getLineAndCharacterOfPosition(node.getStart());
      found.push({ line: line + 1, text: text.trim() });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** Dictionaries are JSON; specs and their fixtures write French on purpose; i18n.ts names it. */
export function isChecked(path) {
  return (
    /\.tsx?$/.test(path) &&
    !/\.(spec|d)\.|[Ff]ixtures?\.tsx?$|(^|\/)testing\/|^(i18n|test-setup)\.ts$/.test(path)
  );
}
