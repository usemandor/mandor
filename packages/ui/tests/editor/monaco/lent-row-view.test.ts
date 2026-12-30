import { describe, expect, it, vi } from 'vitest';

import '../../../src/editor/monaco/monaco-setup.js';
import type { LentRow } from '../../../src/editor/lent-rows.js';
import { paintRows, type RowSetting } from '../../../src/editor/monaco/lent-row-view.js';
import { fakeLent, lentCalls } from '../../support/lent-fake.js';

function settingOf(changes: Partial<RowSetting> = {}): RowSetting {
    const { labels } = fakeLent();

    return { column: 8, labels, lineHeight: 18, onMore: vi.fn(), onOpen: vi.fn(), ...changes };
}

function codeRow(text: string, lent = true): LentRow {
    return {
        guides: [2],
        indent: 4,
        kind: 'code',
        lent,
        links: lentCalls(text),
        text,
        toggle: null,
    };
}

function paintOne(row: LentRow, setting = settingOf()): HTMLElement {
    const [node] = paintRows([row], setting);

    if (node === undefined) {
        throw new Error('nothing painted');
    }

    return node;
}

describe('a painted row', () => {
    it('writes its line at its column, with a thin line per text it stands in', () => {
        const row = paintOne(codeRow('"type": "object",'));

        expect(row.textContent).toBe('"type": "object",');
        expect(row.style.paddingLeft).toBe('32px');
        expect(row.querySelectorAll('.mandor-lent-guide')).toHaveLength(1);
    });

    it('tones down what is lent and not what the document says of its call', () => {
        const lent = paintOne(codeRow('"a": 1'));
        const own = paintOne(codeRow('"$ref": "Money"', false));

        expect(lent.querySelector('.mandor-lent-toned')).not.toBeNull();
        expect(own.querySelector('.mandor-lent-toned')).toBeNull();
    });

    it('makes the name of a call a link, with its note drawn and not written', () => {
        const onOpen = vi.fn();
        const row = paintOne(codeRow('"$ref": "Money"'), settingOf({ onOpen }));
        const name = row.querySelector<HTMLElement>('.mandor-reference');

        name?.click();

        expect(name?.textContent).toBe('Money');
        expect(onOpen).toHaveBeenCalledWith('Money', false);
        expect(row.querySelector('.mandor-reference-note')?.getAttribute('data-note')).toBe('shop');
        expect(row.textContent).toBe('"$ref": "Money"');
    });

    it('marks a name nothing is kept under, and opens nothing for it', () => {
        const onOpen = vi.fn();
        const row = paintOne(codeRow('"$ref": "Gone"'), settingOf({ onOpen }));

        row.querySelector<HTMLElement>('.mandor-reference-broken')?.click();

        expect(row.querySelector('.mandor-reference-broken')?.getAttribute('title')).toBe(
            'No Gone',
        );
        expect(onOpen).not.toHaveBeenCalled();
    });

    it('asks for the rest of a long text from a button the keyboard does not stop at', () => {
        const onMore = vi.fn();
        const more: LentRow = { count: 8, guides: [], indent: 0, key: 'a:Long', kind: 'more' };
        const button = paintOne(more, settingOf({ onMore })).querySelector('button');

        button?.click();

        expect(button?.textContent).toBe('Show 8 more');
        expect(button?.tabIndex).toBe(-1);
        expect(onMore).toHaveBeenCalledWith('a:Long');
    });

    it('keeps its height when it says nothing', () => {
        const row = paintOne({ guides: [], indent: 0, kind: 'blank' });

        expect(row.textContent).toBe('');
        expect(row.style.minHeight).toBe('18px');
    });
});
