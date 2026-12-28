import { failure, success, type Empty, type Result } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { docsStore } from '../src/docs-store.js';
import { deleteDocLines } from '../src/lib/delete-doc.js';
import { scheduleDocWrite } from '../src/lib/pending-doc-write.js';

import { docNode } from './support/doc-tree.js';

/** What the store says the workspace lists, by file. */
function listed(): string[] {
    return docsStore.getState().docs.map((doc) => doc.name);
}

const README = 'mandor://local-apis/events/doc/readme.md';
const README_LINE = docNode('readme.md', 'readme');
const GUIDE_LINE = docNode('guia.md', 'guia');
const BOTH = [README_LINE, GUIDE_LINE];

beforeEach(() => {
    vi.restoreAllMocks();
    docsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    docsStore.getState().setTree(BOTH);
    docsStore.getState().setText(README, '# Readme\n');
});

afterEach(() => {
    vi.useRealTimers();
    shellStore.getState().reset();
});

/** Reaches `close-doc-tabs`: the tabs of a doc go with it. */
describe('deleting one doc', () => {
    it('asks disk for that file, lists the folder again and lets go of its text', async () => {
        const remove = vi.spyOn(bridge.doc, 'delete').mockResolvedValue(success({}));

        vi.spyOn(bridge.doc, 'list').mockResolvedValue(success([GUIDE_LINE]));

        await deleteDocLines('events', [README_LINE]);

        expect(remove).toHaveBeenCalledWith({ workspaceId: 'events', name: 'readme.md' });
        expect(listed()).toEqual(['guia.md']);
        expect(docsStore.getState().texts[README]).toBeUndefined();
    });

    it('says what disk refused and leaves the list as it was', async () => {
        vi.spyOn(bridge.doc, 'delete').mockResolvedValue(failure('fs-write', 'no'));
        vi.spyOn(bridge.doc, 'list').mockResolvedValue(success(BOTH));

        await deleteDocLines('events', [README_LINE]);

        expect(docsStore.getState().error).toBe('fs-write');
        expect(listed()).toEqual(['readme.md', 'guia.md']);
    });

    it('takes the row off the list before main answers', async () => {
        const { promise, resolve } = Promise.withResolvers<Result<Empty>>();

        vi.spyOn(bridge.doc, 'delete').mockReturnValue(promise);
        vi.spyOn(bridge.doc, 'list').mockResolvedValue(success([GUIDE_LINE]));

        const deleted = deleteDocLines('events', [README_LINE]);

        expect(listed()).toEqual(['guia.md']);

        resolve(success({}));
        await deleted;

        expect(listed()).toEqual(['guia.md']);
    });
});

describe('deleting a doc with a write still waiting', () => {
    const AFTER_THE_PAUSE = 1_000;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(bridge.doc, 'list').mockResolvedValue(success(BOTH));
    });

    /** A write creates the file it does not find: the deleted doc would be back. */
    it('writes nothing once the file is gone, not even what was typed on the way', async () => {
        const write = vi.spyOn(bridge.doc, 'write').mockResolvedValue(success({}));

        vi.spyOn(bridge.doc, 'delete').mockImplementation(() => {
            scheduleDocWrite(README, '# Later\n', vi.fn());

            return Promise.resolve(success({}));
        });
        scheduleDocWrite(README, '# Typed\n', vi.fn());

        await deleteDocLines('events', [README_LINE]);
        await vi.advanceTimersByTimeAsync(AFTER_THE_PAUSE);

        expect(write).not.toHaveBeenCalled();
    });

    it('writes what was typed when disk refuses the deletion', async () => {
        const write = vi.spyOn(bridge.doc, 'write').mockResolvedValue(success({}));

        vi.spyOn(bridge.doc, 'delete').mockResolvedValue(failure('fs-write', 'no'));
        scheduleDocWrite(README, '# Typed\n', vi.fn());

        await deleteDocLines('events', [README_LINE]);
        await vi.advanceTimersByTimeAsync(AFTER_THE_PAUSE);

        expect(write).toHaveBeenCalledExactlyOnceWith({
            workspaceId: 'events',
            name: 'readme.md',
            text: '# Typed\n',
        });
    });
});
