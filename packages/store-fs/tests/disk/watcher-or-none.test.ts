import { watch } from 'node:fs';
import { tmpdir } from 'node:os';

import { describe, expect, it, vi } from 'vitest';

import { watcherOrNone } from '../../src/disk/watcher-or-none.js';

describe('a watch the system can refuse', () => {
    it('hands back the watcher it got', () => {
        const watcher = watch(tmpdir());

        expect(watcherOrNone(() => watcher, vi.fn())).toBe(watcher);
        watcher.close();
    });

    it('answers none and says why when the system refuses', () => {
        const refused = new Error('ENOSPC');
        const blind = vi.fn();
        const answer = watcherOrNone(() => {
            throw refused;
        }, blind);

        expect(answer).toBeNull();
        expect(blind).toHaveBeenCalledWith(refused);
    });
});
