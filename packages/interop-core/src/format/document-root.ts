import { parse } from 'yaml';

import { isRecord } from '../ir/is-record.js';

type Root = Record<string, unknown> | null;

/** The last text read and its root, until the work that asked for it is over. */
let last: { text: string; root: Root } | null = null;

/**
 * The top-level object of a text that is JSON or YAML, or null when it is neither or holds no
 * object at its root. Every format of the app sniffs a file in turn, in one go: the text is read
 * the first time, and the others are handed the same root, which none of them changes. It is let
 * go once that work is done, so a document of a hundred megabytes does not stay in memory.
 */
export function documentRootOf(text: string): Root {
    if (last?.text !== text) {
        last = { text, root: rootOf(text) };
        queueMicrotask(() => {
            last = null;
        });
    }

    return last.root;
}

/** JSON goes first: it is the cheap way through a big recording, and YAML only reads what JSON refused. */
function rootOf(text: string): Root {
    try {
        const root: unknown = JSON.parse(text);

        return isRecord(root) ? root : null;
    } catch {
        return yamlRootOf(text);
    }
}

function yamlRootOf(text: string): Root {
    try {
        const root: unknown = parse(text, { logLevel: 'error' });

        return isRecord(root) ? root : null;
    } catch {
        return null;
    }
}
