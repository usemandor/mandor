import { failure, success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { docResource } from '../src/lib/doc-resource.js';
import { docsStore } from '../src/docs-store.js';
import { loadDocText } from '../src/lib/load-doc-text.js';
import { cancelDocWrite, scheduleDocWrite } from '../src/lib/pending-doc-write.js';

const NOTAS = docResource('local', 'events', 'notas.md');

beforeEach(() => {
    vi.restoreAllMocks();
    docsStore.getState().reset();
    shellStore.getState().reset();
});

afterEach(() => {
    cancelDocWrite(NOTAS);
});

describe('bringing the text of a doc into the window', () => {
    it('keeps what the file holds', async () => {
        vi.spyOn(bridge.doc, 'read').mockResolvedValue(success('# Notas'));

        await loadDocText(NOTAS);

        expect(docsStore.getState().texts[NOTAS]).toBe('# Notas');
    });

    /** A note closed and opened again before the pause is over still has its write waiting. */
    it('writes what waits before it reads, so the file holds what was typed', async () => {
        let disk = 'viejo';

        vi.spyOn(bridge.doc, 'write').mockImplementation(({ text }) => {
            disk = text;

            return Promise.resolve(success({}));
        });
        vi.spyOn(bridge.doc, 'read').mockImplementation(() => Promise.resolve(success(disk)));
        scheduleDocWrite(NOTAS, 'viejo y nuevo', () => undefined);
        docsStore.getState().forgetText(NOTAS);

        await loadDocText(NOTAS);

        expect(docsStore.getState().texts[NOTAS]).toBe('viejo y nuevo');
    });

    it('shows what was typed, not the file, when disk refuses it', async () => {
        const read = vi.spyOn(bridge.doc, 'read').mockResolvedValue(success('viejo'));
        const refused = vi.fn();

        vi.spyOn(bridge.doc, 'write').mockResolvedValueOnce(failure('fs-write', 'ENOSPC'));
        scheduleDocWrite(NOTAS, 'tecleado', refused);
        docsStore.getState().forgetText(NOTAS);

        await loadDocText(NOTAS);

        expect(docsStore.getState().texts[NOTAS]).toBe('tecleado');
        expect(refused).toHaveBeenCalledWith('fs-write');
        expect(read).not.toHaveBeenCalled();
    });

    /** The tab of a deleted doc stays, struck through: there is no file left to ask for. */
    it('reads nothing and says nothing for a doc that was deleted', async () => {
        const read = vi.spyOn(bridge.doc, 'read').mockResolvedValue(failure('fs-read', 'ENOENT'));
        const shell = shellStore.getState();

        shell.openTab(shell.activeGroupId, { id: 'doc-1', kind: 'doc', resource: NOTAS });
        shell.removeResource(NOTAS);

        await loadDocText(NOTAS);

        expect(read).not.toHaveBeenCalled();
        expect(docsStore.getState().error).toBeNull();
    });

    /** A tab that waits for a text that will never come would stay blank without a word. */
    it('says why the file could not be read, and reads it again when asked again', async () => {
        const read = vi
            .spyOn(bridge.doc, 'read')
            .mockResolvedValueOnce(failure('fs-read', 'EACCES'))
            .mockResolvedValueOnce(success('# Notas'));

        await loadDocText(NOTAS);

        expect(docsStore.getState().error).toBe('fs-read');
        expect(docsStore.getState().texts[NOTAS]).toBeUndefined();

        await loadDocText(NOTAS);

        expect(read).toHaveBeenCalledTimes(2);
        expect(docsStore.getState().texts[NOTAS]).toBe('# Notas');
    });
});
