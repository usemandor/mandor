import { success, type ImportRow, type ImportRowsChanged, type Result } from '@mandor/ipc';
import { windowBridge } from '@mandor/ipc/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    askImportRows,
    connectImportRows,
    importRowsStore,
} from '../../src/import/import-rows-store.js';
import { importRow } from '../support/import-rows.js';

/** Main, with the answer to the question for the whole list held until the test lets it out. */
function standInMain(): {
    push: (change: Partial<ImportRowsChanged>) => void;
    answer: (rows: ImportRow[]) => Promise<void>;
    unsubscribe: ReturnType<typeof vi.fn>;
} {
    let listener: (change: ImportRowsChanged) => void = () => undefined;
    let reply: (result: Result<{ rows: ImportRow[] }>) => void = () => undefined;
    const unsubscribe = vi.fn();
    const asked = new Promise<Result<{ rows: ImportRow[] }>>((resolve) => {
        reply = resolve;
    });

    vi.spyOn(windowBridge().import, 'onRowsChanged').mockImplementation((heard) => {
        listener = heard;

        return unsubscribe;
    });
    vi.spyOn(windowBridge().import, 'rows').mockReturnValue(asked);

    return {
        push: ({ rows = [], gone = [] }) => {
            listener({ rows, gone });
        },
        answer: async (rows) => {
            reply(success({ rows }));
            await asked;
        },
        unsubscribe,
    };
}

function listed(): string[] {
    const { ids, byId } = importRowsStore.getState();

    return ids.map((id) => byId[id]?.name ?? '?');
}

const connected: (() => void)[] = [];

function connect(): () => void {
    const disconnect = connectImportRows();

    connected.push(disconnect);

    return disconnect;
}

afterEach(() => {
    for (const disconnect of connected.splice(0)) {
        disconnect();
    }
});

describe('marking a group of documents', () => {
    it('takes them all in when any is out, and all out when all are in', () => {
        importRowsStore.getState().check(['a'], false);
        importRowsStore.getState().toggle(['a', 'b']);

        expect(importRowsStore.getState().unchecked.size).toBe(0);

        importRowsStore.getState().toggle(['a', 'b']);

        expect([...importRowsStore.getState().unchecked]).toEqual(['a', 'b']);
    });
});

describe('the documents of the window', () => {
    beforeEach(() => {
        importRowsStore.setState(importRowsStore.getInitialState(), true);
    });

    it('are what main holds when the window loads again', async () => {
        const main = standInMain();

        connect();
        await main.answer([importRow('a'), importRow('b', { state: 'running' })]);

        expect(listed()).toEqual(['a', 'b']);
        expect(importRowsStore.getState().byId['b']?.state).toBe('running');
    });

    it('keep the order of main when a change arrives before the whole list', async () => {
        const main = standInMain();

        connect();
        main.push({ rows: [importRow('b', { name: 'b read' }), importRow('c')] });
        await main.answer([importRow('a'), importRow('b')]);

        expect(listed()).toEqual(['a', 'b read', 'c']);
    });

    it('do not bring back what left while the whole list was on its way', async () => {
        const main = standInMain();

        connect();
        main.push({ gone: ['a'] });
        await main.answer([importRow('a'), importRow('b')]);

        expect(listed()).toEqual(['b']);
    });

    it('drop, on listening again, what main no longer holds', async () => {
        importRowsStore.getState().apply({ rows: [importRow('old')], gone: [] });

        const main = standInMain();

        connect();
        await main.answer([importRow('new')]);

        expect(listed()).toEqual(['new']);
    });

    it('hold, once asked for, what main has not told yet', async () => {
        const main = standInMain();

        connect();
        await main.answer([importRow('a')]);
        vi.mocked(windowBridge().import.rows).mockResolvedValue(
            success({ rows: [importRow('a'), importRow('b', { state: 'reading' })] }),
        );
        const asking = askImportRows();

        main.push({ rows: [importRow('a', { state: 'waiting' })] });
        await asking;

        expect(listed()).toEqual(['a', 'b']);
        expect(importRowsStore.getState().byId['a']?.state).toBe('waiting');
    });

    it('change in place, are added at the end and leave', () => {
        const { apply } = importRowsStore.getState();

        apply({ rows: [importRow('a'), importRow('b')], gone: [] });
        apply({ rows: [importRow('c'), importRow('a', { name: 'renamed' })], gone: ['b'] });

        expect(listed()).toEqual(['renamed', 'c']);
    });

    it('keep the check and the way of those that stay, and forget those of the rest', () => {
        const store = importRowsStore.getState();

        store.apply({ rows: [importRow('a'), importRow('b')], gone: [] });
        store.check(['a', 'b'], false);
        store.setWay('a', 'copy');
        store.setWay('b', 'replace');
        store.apply({ rows: [importRow('a', { state: 'waiting' })], gone: ['b'] });

        expect([...importRowsStore.getState().unchecked]).toEqual(['a']);
        expect(importRowsStore.getState().ways).toEqual({ a: 'copy' });

        importRowsStore.getState().check(['a'], true);

        expect(importRowsStore.getState().unchecked.size).toBe(0);
    });

    it('stop being heard when the last listener lets go', () => {
        const main = standInMain();
        const first = connect();
        const second = connect();

        first();
        first();

        expect(main.unsubscribe).not.toHaveBeenCalled();

        second();

        expect(main.unsubscribe).toHaveBeenCalledOnce();
        expect(windowBridge().import.onRowsChanged).toHaveBeenCalledOnce();
    });
});
