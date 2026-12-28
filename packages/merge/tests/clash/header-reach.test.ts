import { describe, expect, it } from 'vitest';

import { openClash } from '../../src/clash/read-clash.js';

const DOCUMENT = 'workspaces/w/docs/guia.md';

function page(title: string, first: string, last = 'fin'): string {
    return ['---', `title: ${title}`, '---', first, '', 'texto', '', last].join('\n');
}

function bothOffered(base: string, ours: string, theirs: string): boolean[] {
    const opened = openClash({ path: DOCUMENT, base, ours, theirs });

    return (opened?.parts ?? []).flatMap((part) =>
        part.rows.flatMap((row) => ('units' in row ? [row.canBoth] : [])),
    );
}

describe('keeping both in a document', () => {
    it('is not offered inside its header, and is below it', () => {
        const offered = bothOffered(
            page('A', 'a', 'z'),
            page('M', 'a', 'mine'),
            page('T', 'a', 'other'),
        );

        expect(offered).toEqual([false, true]);
    });

    it('is not offered in a clash that runs out of the header', () => {
        // Ours took the closing line away, so one clash starts in the header and ends below it.
        const ours = ['---', 'title: M', 'mine', '', 'texto', '', 'fin'].join('\n');

        expect(bothOffered(page('A', 'a'), ours, page('T', 'other'))).toEqual([false]);
    });

    it('is not offered when only the incoming side has a header there', () => {
        expect(bothOffered('a\nfin', 'b\nfin', '---\ntitle: T\n---\na\nfin')).toEqual([false]);
    });

    it('is offered in a document with no header', () => {
        expect(bothOffered('a', 'b', 'c')).toEqual([true]);
    });
});
