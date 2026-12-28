import type { KeyValueLine } from '@mandor/env';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useExpectedLines } from '../../../../../src/renderer/features/requests/hooks/useExpectedLines.js';
import type { ExpectedRow } from '../../../../../src/renderer/features/requests/lib/expected-lines.js';

const ACCEPT: ExpectedRow = { name: 'accept', value: 'text/plain' };

function line(name: string, value = ''): KeyValueLine {
    return { disabled: false, id: name, name, value };
}

afterEach(() => {
    cleanup();
});

describe('the lines of what an example declares (useExpectedLines)', () => {
    it('starts from the rows of the example', () => {
        const { result } = renderHook(() => useExpectedLines([ACCEPT], vi.fn()));

        expect(result.current.lines.map(({ name, value }) => ({ name, value }))).toEqual([ACCEPT]);
    });

    it('writes the example from a line with a name', () => {
        const onWrite = vi.fn();
        const { result } = renderHook(() => useExpectedLines([], onWrite));

        act(() => {
            result.current.onLinesChange([line('accept', 'text/plain')]);
        });

        expect(onWrite).toHaveBeenCalledWith([ACCEPT]);
    });

    /** While a line is being typed it has no name yet: it stays on the table, out of the example. */
    it('keeps on the table a line with no name, and writes nothing for it', () => {
        const onWrite = vi.fn();
        const { result } = renderHook(() => useExpectedLines([], onWrite));

        act(() => {
            result.current.onLinesChange([line('', 'text/plain')]);
        });

        expect(result.current.lines).toHaveLength(1);
        expect(onWrite).not.toHaveBeenCalled();
    });

    it('follows the example when another hand moves it', () => {
        const { rerender, result } = renderHook(({ rows }) => useExpectedLines(rows, vi.fn()), {
            initialProps: { rows: [ACCEPT] },
        });

        rerender({ rows: [{ name: 'age', value: '60' }] });

        expect(result.current.lines.map(({ name }) => name)).toEqual(['age']);
    });

    it('keeps what a row says of itself while its name is emptied and typed anew', () => {
        const total = { description: 'How many', name: 'X-Total', schema: '{}', value: '3' };
        const onWrite = vi.fn();
        // The example takes what is written at once, as the window does.
        const { result } = renderHook(() => {
            const [rows, setRows] = useState<readonly ExpectedRow[]>([total]);

            return useExpectedLines(rows, (next) => {
                onWrite(next);
                setRows(next);
            });
        });

        act(() => {
            result.current.onLinesChange(result.current.lines.map((l) => ({ ...l, name: '' })));
        });
        expect(onWrite).toHaveBeenLastCalledWith([]);

        act(() => {
            result.current.onLinesChange(
                result.current.lines.map((l) => ({ ...l, name: 'X-Count' })),
            );
        });

        expect(onWrite).toHaveBeenLastCalledWith([{ ...total, name: 'X-Count' }]);
    });
});
