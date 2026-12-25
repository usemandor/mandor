import { parseYaml } from '@mandor/merge';
import { isMap, isScalar } from 'yaml';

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

/** The keys of the header a text opens with; a block that holds none is two rules of markdown. */
function headerKeys(front: string): string[] {
    const { contents } = parseYaml(frontYaml(front));

    if (!isMap(contents)) {
        return [];
    }

    return contents.items.map(({ key }) => String(isScalar(key) ? key.value : key));
}

/**
 * Whether the header newly written at the top of the body takes the place of the one of the doc:
 * only when no key of that one would be lost, and the body did not already hold one on disk.
 */
function replacesHeader(kept: DocParts, body: string): boolean {
    const written = headerKeys(docParts(body).front);

    return (
        written.length > 0 &&
        headerKeys(docParts(kept.body).front).length === 0 &&
        headerKeys(kept.front).every((key) => written.includes(key))
    );
}

function unmarked(text: string): string {
    return text.startsWith(BYTE_ORDER_MARK) ? text.slice(BYTE_ORDER_MARK.length) : text;
}

/**
 * The header and the body of a doc once this body is written over it. The editor keeps showing a
 * pasted header until the doc is read again, so a body that is already the whole file changes
 * nothing: each save must not stack the header over itself.
 */
function writtenOver(kept: DocParts, body: string): Pick<DocParts, 'body' | 'front'> {
    if (unmarked(body) === unmarked(kept.front + kept.body)) {
        return kept;
    }

    if (!replacesHeader(kept, body)) {
        return { front: kept.front, body };
    }

    const written = docParts(body);
    const mark = kept.front.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK : '';

    return { front: mark + unmarked(written.front), body: written.body };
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
