import type { Element, Nodes } from 'hast';

import { anchorOf, DOC_ID_PREFIX, textOf } from './doc-hast.js';

const HEADING = /^h[1-6]$/u;

/** The heading over the footnotes keeps the id the references name it by. */
function isHidden(heading: Element): boolean {
    const { className } = heading.properties;

    return Array.isArray(className) && className.includes('sr-only');
}

/** The anchor, or its first numbered copy still free: `uso`, `uso-1`, `uso-2`. */
function freeAnchor(anchor: string, taken: ReadonlySet<string>): string {
    let free = anchor;

    for (let copy = 1; taken.has(free); copy += 1) {
        free = `${anchor}-${String(copy)}`;
    }

    return free;
}

function anchorHeadings(node: Nodes, taken: Set<string>): void {
    if (node.type === 'element' && HEADING.test(node.tagName) && !isHidden(node)) {
        const anchor = freeAnchor(anchorOf(textOf(node)), taken);

        taken.add(anchor);
        node.properties.id = `${DOC_ID_PREFIX}${anchor}`;
    }

    if ('children' in node) {
        node.children.forEach((child) => {
            anchorHeadings(child, taken);
        });
    }
}

/**
 * Gives every heading of the drawn page its anchor, numbering the ones that repeat the way
 * GitHub does, so two equal titles are two places. It is worked out here, once for the whole
 * page, because no heading knows how many like it came before.
 */
export function rehypeDocAnchors() {
    return (tree: Nodes): void => {
        anchorHeadings(tree, new Set());
    };
}
