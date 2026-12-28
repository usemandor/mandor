import { afterEach, describe, expect, it } from 'vitest';

import { changesPageStore, takenKey } from '../../src/lib/changes-page-store.js';

afterEach(() => {
    changesPageStore.getState().reset();
});

describe('what is chosen on the changes page', () => {
    it('keeps the choices of one origin and starts anew on another', () => {
        const state = changesPageStore.getState();

        state.see('team');
        state.select('abc');
        state.see('team');
        expect(changesPageStore.getState().selected).toBe('abc');

        state.see('local');
        expect(changesPageStore.getState().selected).toBeNull();
    });

    it('drops the change on screen when what narrows the list changes', () => {
        const state = changesPageStore.getState();

        state.select('abc');
        state.selectFile(2);
        state.setShow('deleted');
        expect(changesPageStore.getState()).toMatchObject({ selected: null, file: 0 });

        state.select('abc');
        state.setQuery('users');
        state.setView('text');
        expect(changesPageStore.getState()).toMatchObject({ selected: null, view: 'text' });
    });

    it('marks what was taken back, once, until it is given back', () => {
        const state = changesPageStore.getState();

        state.take('abc', 1);
        state.take('abc', 1);
        state.take('abc');
        expect(changesPageStore.getState().taken).toEqual([takenKey('abc', 1), 'abc']);
        expect(changesPageStore.getState().selected).toBe('abc');

        state.giveBack('abc', 1);
        expect(changesPageStore.getState().taken).toEqual(['abc']);
    });

    it('counts every time the history moved', () => {
        changesPageStore.getState().moved();
        changesPageStore.getState().moved();

        expect(changesPageStore.getState().turn).toBe(2);
    });
});
