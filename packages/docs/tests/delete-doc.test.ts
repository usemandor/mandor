import { failure, success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { docsStore } from '../src/docs-store.js';
import { deleteDoc } from '../src/lib/delete-doc.js';
import { scheduleDocWrite } from '../src/lib/pending-doc-write.js';

const README = 'mandor://local-apis/events/doc/readme.md';
const BOTH = [
    { name: 'readme.md', title: 'readme' },
    { name: 'guia.md', title: 'guia' },
];

beforeEach(() => {
    vi.restoreAllMocks();
    docsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    docsStore.getState().setDocs(BOTH);
    docsStore.getState().setText(README, '# Readme\n');
});

afterEach(() => {
    vi.useRealTimers();
    shellStore.getState().reset();
});

describe('deleting one doc', () => {
    it('asks disk for that file, lists the folder again and lets go of its text', async () => {
        const remove = vi.spyOn(bridge.doc, 'delete').mockResolvedValue(success({}));

        vi.spyOn(bridge.doc, 'list').mockResolvedValue(
            success([{ name: 'guia.md', title: 'guia' }]),
        );

        await deleteDoc('events', 'readme.md');

        expect(remove).toHaveBeenCalledWith({ workspaceId: 'events', name: 'readme.md' });
        expect(docsStore.getState().docs).toEqual([{ name: 'guia.md', title: 'guia' }]);
        expect(docsStore.getState().texts[README]).toBeUndefined();
    });

    it('says what disk refused and leaves the list as it was', async () => {
        vi.spyOn(bridge.doc, 'delete').mockResolvedValue(failure('fs-write', 'no'));

        await deleteDoc('events', 'readme.md');

        expect(docsStore.getState().error).toBe('fs-write');
        expect(docsStore.getState().docs).toEqual(BOTH);
    });
});

describe('deleting a doc with a write still waiting', () => {
    const AFTER_THE_PAUSE = 1_000;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(bridge.doc, 'list').mockResolvedValue(success([]));
    });

    /** A write creates the file it does not find: the deleted doc would be back. */
    it('writes nothing once the file is gone, not even what was typed on the way', async () => {
        const write = vi.spyOn(bridge.doc, 'write').mockResolvedValue(success({}));

        vi.spyOn(bridge.doc, 'delete').mockImplementation(() => {
            scheduleDocWrite(README, '# Later\n', vi.fn());

            return Promise.resolve(success({}));
        });
        scheduleDocWrite(README, '# Typed\n', vi.fn());

        await deleteDoc('events', 'readme.md');
        await vi.advanceTimersByTimeAsync(AFTER_THE_PAUSE);

        expect(write).not.toHaveBeenCalled();
    });

    it('writes what was typed when disk refuses the deletion', async () => {
        const write = vi.spyOn(bridge.doc, 'write').mockResolvedValue(success({}));

        vi.spyOn(bridge.doc, 'delete').mockResolvedValue(failure('fs-write', 'no'));
        scheduleDocWrite(README, '# Typed\n', vi.fn());

        await deleteDoc('events', 'readme.md');
        await vi.advanceTimersByTimeAsync(AFTER_THE_PAUSE);

        expect(write).toHaveBeenCalledExactlyOnceWith({
            workspaceId: 'events',
            name: 'readme.md',
            text: '# Typed\n',
        });
    });
});
