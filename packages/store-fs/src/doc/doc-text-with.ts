import { parseYaml } from '@mandor/merge';

import { docParts, frontYaml, type DocParts } from './doc-parts.js';

export type DocPatch = { body?: string; title?: string };

/** The mark some editors open a file with: it stays the first thing of the file. */
const BYTE_ORDER_MARK = '\uFEFF';

/** The front matter block with its title set, every other key and comment left as it was. */
function frontWithTitle(front: string, title: string): string {
    const yaml = parseYaml(frontYaml(front));

    yaml.set('title', title);

    return `---\n${yaml.toString()}---\n`;
}

/** A block with keys of its own at the top: one that holds nothing is two rules of markdown. */
function bringsHeader(body: string): boolean {
    return parseYaml(frontYaml(docParts(body).front)).contents !== null;
}

/**
 * The header and the body of a doc once this body is written over it. A header newly written at
 * the top of the body is the header of the doc: the editor keeps showing it until the doc is read
 * again, so each save must not stack it over itself.
 */
function writtenOver(kept: DocParts, body: string): Pick<DocParts, 'body' | 'front'> {
    if (bringsHeader(body) && !bringsHeader(kept.body)) {
        return docParts(body);
    }

    return { front: kept.front, body };
}

/**
 * The text of a doc with its body, its title, or both replaced and everything else kept. The
 * title lives in the front matter, so a doc with none gets one only when a title is given: a
 * body written over a doc that never had a title stays plain markdown.
 */
export function docTextWith(text: string, patch: DocPatch): string {
    const kept = docParts(text);
    const { front, body } = patch.body === undefined ? kept : writtenOver(kept, patch.body);

    if (patch.title === undefined) {
        return front + body;
    }

    const whole = front + body;
    const mark = whole.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK : '';
    const rest = front === '' ? body.slice(mark.length) : body;

    return mark + frontWithTitle(front, patch.title) + rest;
}
