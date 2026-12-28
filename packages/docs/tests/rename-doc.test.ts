import { failure, success, type Empty, type Result } from '@mandor/ipc';
import { bridge, selectTabs, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { docsStore } from '../src/docs-store.js';
import { openDoc } from '../src/lib/open-doc.js';
import { renameDocLine } from '../src/lib/rename-doc.js';

import { docNode } from './support/doc-tree.js';

const FILE = 'k3m9x2q7a4bd.md';

/** Renames the doc as its row does: with the line the tree draws for it. */
function renameDoc(title: string): Promise<void> {
    const node = docsStore.getState().nodes[0] ?? docNode(FILE, 'readme');

    return renameDocLine('events', node, title);
}

/** The one doc of the workspace, as the store lists it. */
function listed(title: string) {
    return [{ name: FILE, title, folder: [] }];
}

const README = 'mandor://local-apis/events/doc/k3m9x2q7a4bd.md';

function openResources(): string[] {
    return selectTabs(shellStore.getState()).map((tab) => tab.resource);
}

beforeEach(() => {
    vi.restoreAllMocks();
    docsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    docsStore.getState().setTree([docNode(FILE, 'readme')]);
    openDoc('events', 'k3m9x2q7a4bd.md');
});

afterEach(() => {
    shellStore.getState().reset();
});

describe('renaming one doc', () => {
    it('sends the title for that file, lists again and leaves the open tab where it is', async () => {
        const rename = vi.spyOn(bridge.doc, 'rename').mockResolvedValue(success({}));

        vi.spyOn(bridge.doc, 'list').mockResolvedValue(success([docNode(FILE, 'guia')]));

        await renameDoc('guia');

        expect(rename).toHaveBeenCalledWith({
            workspaceId: 'events',
            name: 'k3m9x2q7a4bd.md',
            title: 'guia',
        });
        expect(docsStore.getState().docs).toEqual(listed('guia'));
        expect(openResources()).toEqual([README]);
    });

    /** Nothing changes on a refusal: the title is still the one it was, and so is the tab. */
    it('says what disk refused and leaves the list and the tab as they were', async () => {
        vi.spyOn(bridge.doc, 'rename').mockResolvedValue(failure('fs-write', 'no'));
        vi.spyOn(bridge.doc, 'list').mockResolvedValue(success([docNode(FILE, 'readme')]));

        await renameDoc('notas');

        expect(docsStore.getState().error).toBe('fs-write');
        expect(docsStore.getState().docs).toEqual(listed('readme'));
        expect(openResources()).toEqual([README]);
    });

    it('shows the new title before main answers, and gives it back copyable if refused', async () => {
        const { promise, resolve } = Promise.withResolvers<Result<Empty>>();

        vi.spyOn(bridge.doc, 'rename').mockReturnValue(promise);
        vi.spyOn(bridge.doc, 'list').mockResolvedValue(success([docNode(FILE, 'readme')]));

        const renamed = renameDoc('notas');

        expect(docsStore.getState().docs).toEqual(listed('notas'));

        resolve(failure('fs-write', 'no'));
        await renamed;

        expect(docsStore.getState().docs).toEqual(listed('readme'));
        expect(docsStore.getState().errorDetail).toBe('notas');
    });

    it('asks nothing of disk when the title did not change', async () => {
        const rename = vi.spyOn(bridge.doc, 'rename');

        await renameDoc('readme');

        expect(rename).not.toHaveBeenCalled();
    });
});
