import { isDeepStrictEqual } from 'node:util';

import { type Alias, type Document, isAlias, type Node, visit } from 'yaml';

/** Each alias of the document replaced by its own copy of what it says, remembered by the copy. */
function writeOut(document: Document): Map<unknown, Alias> {
    const written = new Map<unknown, Alias>();

    visit(document, {
        Alias: (_key, alias) => {
            const copy = document.createNode(alias.toJS(document), {
                aliasDuplicateObjects: false,
            });

            copy.commentBefore = alias.commentBefore ?? null;
            copy.comment = alias.comment ?? null;
            written.set(copy, alias);

            return copy;
        },
    });

    return written;
}

/** Puts back each alias whose copy still says what the anchor before it says. */
function putBack(document: Document, written: Map<unknown, Alias>): void {
    const anchors = new Map<string, Node>();

    visit(document, {
        Node: (_key, node) => {
            const alias = written.get(node);

            if (alias === undefined) {
                rememberAnchor(anchors, node);

                return undefined;
            }

            const anchored = anchors.get(alias.source);
            const same =
                anchored !== undefined &&
                isDeepStrictEqual(anchored.toJS(document), node.toJS(document));

            return same ? alias : undefined;
        },
    });
}

function rememberAnchor(anchors: Map<string, Node>, node: Node): void {
    if (!isAlias(node) && node.anchor !== undefined) {
        anchors.set(node.anchor, node);
    }
}

/**
 * Runs `change` over a document with its aliases written out, and puts back every alias that is
 * still true afterwards. A change can edit, move or drop what an anchor names: an alias left
 * pointing there would change with it, or could not be written at all.
 */
export function withAliasesWrittenOut(document: Document, change: () => void): void {
    const written = writeOut(document);

    change();

    if (written.size > 0) {
        putBack(document, written);
    }
}
