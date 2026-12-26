/** A raw template, whose text is taken as it is written: an escape in it would be read as letters. */
const RAW_TEMPLATE = /String\.raw\s*`(?:\\[^]|[^\\`])*`/gu;

const FOREIGN = /[^\0-\x7F]/u;

/** A character out of ASCII, with the backslashes that stand before it. */
const FOREIGN_WITH_SLASHES = /(?<slashes>\\*)(?<character>[^\0-\x7F])/gu;

function escapeOf(unit) {
    return `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`;
}

/** A backslash that was escaping the character goes with it, or it would escape the new one. */
function escaped(slashes, character) {
    const kept = slashes.length % 2 === 0 ? slashes : slashes.slice(1);

    return `${kept}${character.split('').map(escapeOf).join('')}`;
}

/** The same program with every character out of ASCII written as its escape. */
export function asciiCode(code) {
    const raw = code.match(RAW_TEMPLATE)?.find((template) => FOREIGN.test(template));

    if (raw !== undefined) {
        throw new Error(`a raw template takes no escape, write it in ASCII: ${raw.slice(0, 80)}`);
    }

    return code.replaceAll(FOREIGN_WITH_SLASHES, (_match, slashes, character) =>
        escaped(slashes, character),
    );
}

/**
 * Writes a bundle in ASCII alone, once nothing else will print it again. Whoever runs a file keeps
 * its text for as long as it runs, at one byte a letter, or at two when a single one asks for it:
 * one accent in the texts of the interface doubled what the code of the app weighs in memory.
 */
export function asciiBundle() {
    return {
        name: 'mandor:ascii-bundle',
        apply: 'build',
        generateBundle: {
            order: 'post',
            handler(_options, bundle) {
                for (const output of Object.values(bundle)) {
                    if (output.type === 'chunk') {
                        output.code = asciiCode(output.code);
                    }
                }
            },
        },
    };
}
