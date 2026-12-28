import { translatorIn } from '@mandor/shell/testing/tab-kind';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    docPreviewTitle,
    docTabTitle,
    isDocListed,
    releaseDoc,
    subscribeDocTitles,
} from '../src/doc-tab-kinds.js';
import { docsStore } from '../src/docs-store.js';

import { docNode } from './support/doc-tree.js';

const README = 'mandor://local-apis/events/doc/k3m9x2q7a4bd.md';

afterEach(() => {
    docsStore.getState().reset();
});

describe('what the shell asks of the tabs of a doc', () => {
    it('holds the doc of a tab only while the list has it', () => {
        expect(isDocListed(README)).toBe(false);

        docsStore.getState().setTree([docNode('k3m9x2q7a4bd.md', 'Léeme')]);

        expect(isDocListed(README)).toBe(true);
    });

    it('names the tab after the title of the doc, and the preview after the same title', () => {
        docsStore.getState().setTree([docNode('k3m9x2q7a4bd.md', 'Léeme')]);

        expect(docTabTitle(README)).toBe('Léeme');
        expect(docPreviewTitle(README, translatorIn())).toContain('Léeme');
        expect(docPreviewTitle(README, translatorIn())).not.toBe('Léeme');
    });

    /** The last segment of the resource is a file, and no file is drawn: the strip says it is untitled. */
    it('names nothing until the list of the workspace has landed', () => {
        expect(docTabTitle(README)).toBeNull();
        expect(docPreviewTitle(README, translatorIn())).toBeNull();
    });

    it('goes back to naming nothing when the workspace changes', () => {
        docsStore.getState().setTree([docNode('k3m9x2q7a4bd.md', 'Léeme')]);
        docsStore.getState().forgetDocs();

        expect(docTabTitle(README)).toBeNull();
    });

    /** The last segment of the resource is a file, and no file is drawn. */
    it('calls nameless a doc the list that landed does not hold', () => {
        docsStore.getState().setTree([]);

        expect(docTabTitle(README)).toBe('');
        expect(docPreviewTitle(README, translatorIn())).not.toContain('k3m9x2q7a4bd');
    });

    it('tells the tabs to ask again when the list changes, and stops when they stop listening', () => {
        const changed = vi.fn();
        const stop = subscribeDocTitles(changed);

        docsStore.getState().setTree([docNode('k3m9x2q7a4bd.md', 'Léeme')]);
        stop();
        docsStore.getState().setTree([]);

        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('lets go of the text on the way out', () => {
        docsStore.getState().setText(README, '# Readme\n');

        releaseDoc('doc-1', README);

        expect(docsStore.getState().texts).toEqual({});
    });
});
