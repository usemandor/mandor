import { shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it } from 'vitest';

import { folderPartsOf } from '../src/lib/folder-resource.js';
import { revealCollection } from '../src/lib/reveal-collection.js';

describe('going to a collection of any workspace (revealCollection)', () => {
    beforeEach(() => {
        shellStore.setState(shellStore.getInitialState(), true);
    });

    it('brings its workspace on screen and asks the sidebar for its line', () => {
        const { panels, setPanels } = shellStore.getState();

        setPanels({ collapsedSections: [...(panels.collapsedSections ?? []), 'collections'] });
        revealCollection('shop', 'orders');

        const state = shellStore.getState();

        expect(state.activeWorkspaceId).toBe('shop');
        expect(state.panels.collapsedSections).not.toContain('collections');
        expect(folderPartsOf(state.revealing ?? '')).toEqual({
            workspaceId: 'shop',
            path: 'orders',
        });
    });

    it('only changes workspace for a document that is no collection', () => {
        revealCollection('shop', null);

        expect(shellStore.getState().activeWorkspaceId).toBe('shop');
        expect(shellStore.getState().revealing).toBeNull();
    });
});
