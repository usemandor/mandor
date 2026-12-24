/**
 * A colour utility that names a colour the theme does not declare generates nothing: no error, no
 * style, and the text takes the colour of its parent. The theme drops the palette of Tailwind, so
 * the `--color-*` it declares are all the colours there are, and both they and the words a colour
 * of ours starts with are read from the stylesheets.
 */

/** A colour the theme declares, by the name its utilities take. */
const DECLARED = /(?<![\w-])--color-([a-z0-9-]+)\s*:/g;

/** A step of a ramp: the name of the ramp is also how somebody would ask for one of its colours. */
const RAMP = /(?<![\w-])--primitive-([a-z]+)-/g;

/** The utilities that paint with a colour, before the colour they name. */
const PREFIX =
    'text|bg|border(?:-[trblxyse])?|fill|stroke|outline|ring(?:-offset)?|divide(?:-[xy])?';

/** Every first capture of the pattern across the stylesheets. */
function capturedIn(sheets, pattern) {
    return new Set(sheets.flatMap((sheet) => [...sheet.text.matchAll(pattern)].map((m) => m[1])));
}

function classPattern(families) {
    const colour = `(?:${[...families].join('|')})-[a-z0-9]+(?:-[a-z0-9]+)*`;

    return new RegExp(`(?<![\\w-])(?:${PREFIX})-(${colour})(?![\\w-])`, 'g');
}

function deadIn(file, pattern, declared) {
    const named = [...file.text.matchAll(pattern)].filter((match) => !declared.has(match[1]));

    return [...new Set(named.map((match) => match[0]))].map(
        (utility) =>
            `${file.path}: \`${utility}\` names a colour the theme does not declare, so it ` +
            'paints nothing. Use one of the `--color-*` of `index.css`.',
    );
}

/** @param {readonly {path: string, text: string}[]} files */
export function colorClassProblems(files) {
    const sheets = files.filter((file) => file.path.endsWith('.css'));
    const declared = capturedIn(sheets, DECLARED);

    if (declared.size === 0) {
        return [];
    }

    const families = new Set([
        ...[...declared].map((name) => name.split('-')[0]),
        ...capturedIn(sheets, RAMP),
        'primitive',
    ]);
    const pattern = classPattern(families);
    const sources = files.filter((file) => /\.tsx?$/.test(file.path));

    return sources.flatMap((file) => deadIn(file, pattern, declared));
}
