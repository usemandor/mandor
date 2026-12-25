import { createStore } from 'zustand';
import { describe, expect, it } from 'vitest';

import { composerActions } from '../../../src/renderer/composer/composer-actions.js';

type Draft = { dirty: boolean; text: string };

type DraftStore = ReturnType<typeof composerActions<Draft>>;

function storeOfDrafts() {
    return createStore<DraftStore>()((set) => composerActions<Draft>(set));
}

describe('what every composer store does the same way', () => {
    it('puts back a draft with its dirty flag, and drops it', () => {
        const store = storeOfDrafts();

        store.getState().restore('alpha', { dirty: true, text: 'a' });

        expect(store.getState().byConnection['alpha']).toEqual({ dirty: true, text: 'a' });

        store.getState().clear('alpha');

        expect(store.getState().byConnection['alpha']).toBeUndefined();
    });

    it('says a draft matches its file again, and ignores a connection with none', () => {
        const store = storeOfDrafts();
        const draft = { dirty: true, text: 'a' };

        store.getState().restore('alpha', draft);
        store.getState().markSaved('alpha', draft);
        store.getState().markSaved('beta', draft);

        expect(store.getState().byConnection).toEqual({ alpha: { dirty: false, text: 'a' } });
    });

    it('forgets every draft when reset', () => {
        const store = storeOfDrafts();

        store.getState().restore('alpha', { dirty: true, text: 'a' });
        store.getState().reset();

        expect(store.getState().byConnection).toEqual({});
    });
});
