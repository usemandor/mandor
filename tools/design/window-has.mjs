/**
 * A `:has()` asked of the window is answered by everything inside it, so each thing drawn anywhere
 * may change the answer and the browser styles the whole window again. Two connections receiving
 * forty messages a second made the typing stutter with one rule of these. Ask it of the part that
 * holds what is looked for, or of a sibling; what only the window knows, it says in an attribute.
 */

const ASKED_OF_THE_WINDOW = /(?<![\w-])(?:html|body|:root|#root)(?:\[[^\]]*\])*:has\(/u;
const COMMENT = /\/\*[^]*?\*\//gu;

/** The text without its comments, each line where it was. */
function codeOf(text) {
    return text.replaceAll(COMMENT, (comment) => comment.replaceAll(/[^\n]/gu, ' '));
}

function askedIn(file) {
    return codeOf(file.text)
        .split('\n')
        .flatMap((line, index) =>
            ASKED_OF_THE_WINDOW.test(line)
                ? [
                      `${file.path}:${String(index + 1)}: \`${line.trim()}\` asks the whole window. ` +
                          'Hang the :has() from the part or the sibling that holds it, or say it ' +
                          'in an attribute of the root.',
                  ]
                : [],
        );
}

/** The rules of the sheets that look inside the whole window for something. */
export function windowHasProblems(files) {
    return files.filter((file) => file.path.endsWith('.css')).flatMap(askedIn);
}
