import { tabOfTest } from '@mandor/ui/testing/view-memory';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { KeyValueLine } from '../src/components/key-value/key-value-line.js';
import { useKeyValueBulk } from '../src/components/key-value/useKeyValueBulk.js';

const START: KeyValueLine = { disabled: false, id: '0', name: 'start', value: '1' };
const WORDED: readonly KeyValueLine[] = [
    START,
    { description: 'Fin del rango', disabled: true, id: '1', name: 'end', value: '2' },
];

/** The bulk text of a table, open, and the lines the owner holds as a prop it can change. */
function openBulk(lines: readonly KeyValueLine[]) {
    const written: (readonly KeyValueLine[])[] = [];
    const { rerender, result } = renderHook(
        ({ shown }: { shown: readonly KeyValueLine[] }) =>
            useKeyValueBulk(shown, 'Params', (next) => {
                written.push(next);
            }),
        { initialProps: { shown: lines } },
    );

    act(() => {
        result.current.toggleBulk();
    });

    return { rerender, result, written };
}

describe('the bulk text while the rows change behind it', () => {
    it('says the rows again when another view changed them', () => {
        const { rerender, result } = openBulk(WORDED);

        rerender({
            shown: [START, { disabled: false, id: '7', name: 'page', value: '3' }],
        });

        expect(result.current.bulkDraft).toBe('start:1\npage:3');
    });

    it('keeps the text as it was typed when the rows come back as it wrote them', () => {
        const { rerender, result, written } = openBulk(WORDED);

        act(() => {
            result.current.changeBulk('start:1\n\nextra');
        });
        rerender({ shown: written[0] ?? [] });

        expect(result.current.bulkDraft).toBe('start:1\n\nextra');
    });

    it('keeps the text while the owner draws the same rows again', () => {
        const { rerender, result } = openBulk(WORDED);

        act(() => {
            result.current.changeBulk('start:1\n//end:2\n');
        });
        rerender({ shown: WORDED.map((line) => ({ ...line })) });

        expect(result.current.bulkDraft).toBe('start:1\n//end:2\n');
    });

    it('forgets the rows it let go when the rows change behind it, so none comes back from before', () => {
        const { rerender, result, written } = openBulk(WORDED);
        const page: KeyValueLine = { disabled: false, id: '7', name: 'page', value: '3' };

        act(() => {
            result.current.changeBulk('start:1');
        });
        rerender({ shown: [START, page] });
        act(() => {
            result.current.changeBulk('start:1\npage:3\n//end:2');
        });

        expect(written[1]).toEqual([
            START,
            page,
            { disabled: true, id: '8', name: 'end', value: '2' },
        ]);
    });

    it('brings back the rows it let go when the rows only come back as it wrote them', () => {
        const { rerender, result, written } = openBulk(WORDED);

        act(() => {
            result.current.changeBulk('start:1');
        });
        rerender({ shown: written[0] ?? [] });
        act(() => {
            result.current.changeBulk('start:1\n//end:2');
        });

        expect(written[1]).toEqual(WORDED);
    });

    it('does not say the rows while the text is closed, and says them anew when it opens', () => {
        const { rerender, result } = openBulk(WORDED);

        act(() => {
            result.current.toggleBulk();
        });
        rerender({ shown: [{ disabled: false, id: '9', name: 'only', value: 'x' }] });

        expect(result.current.bulkDraft).toBe('start:1\n//end:2');

        act(() => {
            result.current.toggleBulk();
        });

        expect(result.current.bulkDraft).toBe('only:x');
    });
});

describe('the bulk text of a table in a tab that another one covered', () => {
    it('is still open with what was half written in it', () => {
        const tab = tabOfTest();
        const open = () =>
            renderHook(() => useKeyValueBulk(WORDED, 'Params', () => undefined), {
                wrapper: tab.Tab,
            });
        const first = open();

        act(() => {
            first.result.current.toggleBulk();
        });
        act(() => {
            first.result.current.changeBulk('start:1\n\nextra');
        });
        tab.away(first.unmount);

        const { result } = open();

        expect([result.current.bulk, result.current.bulkDraft]).toEqual([true, 'start:1\n\nextra']);
    });
});
