import { success } from '@mandor/ipc';
import type { DocNode } from '@mandor/schema';
import { bridge, shellStore } from '@mandor/shell';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { docsStore } from '../src/docs-store.js';
import { loadDocs } from '../src/lib/load-docs.js';

import { docNode } from './support/doc-tree.js';

afterEach(() => {
    vi.restoreAllMocks();
    docsStore.getState().reset();
    shellStore.getState().reset();
});

describe('loadDocs', () => {
    it('keeps on screen the docs of the workspace asked for last, whichever answers last', async () => {
        const answers = new Map<string, (docs: DocNode[]) => void>();

        vi.spyOn(bridge.doc, 'list').mockImplementation(
            ({ workspaceId }) =>
                new Promise((resolve) => {
                    answers.set(workspaceId, (docs) => {
                        resolve(success(docs));
                    });
                }),
        );

        const left = loadDocs('left');
        const opened = loadDocs('opened');

        answers.get('opened')?.([docNode('opened.md', 'Opened')]);
        await opened;
        answers.get('left')?.([docNode('left.md', 'Left')]);
        await left;

        expect(docsStore.getState().docs).toEqual([
            { name: 'opened.md', title: 'Opened', folder: [] },
        ]);
    });

    /** A write of the workspace left behind lists its docs again, last of all. */
    it('leaves the open workspace alone when another is read again after it', async () => {
        vi.spyOn(bridge.doc, 'list').mockImplementation(({ workspaceId }) =>
            Promise.resolve(success([docNode(`${workspaceId}.md`, workspaceId)])),
        );
        shellStore.setState({ activeWorkspaceId: 'opened' });

        const opened = loadDocs('opened');
        const left = loadDocs('left');

        await Promise.all([opened, left]);

        expect(docsStore.getState().docs).toEqual([
            { name: 'opened.md', title: 'opened', folder: [] },
        ]);
    });
});
