import { EventEmitter } from 'node:events';

import { describe, expect, it, vi } from 'vitest';

import { cutOnReload } from '../../../../src/main/request/cut-on-reload.js';

describe('cutting what a page left behind', () => {
    it.each(['did-navigate', 'render-process-gone'])('cuts on %s', (gone) => {
        const sender = new EventEmitter();
        const cut = vi.fn();

        cutOnReload({ sender }, cut);
        sender.emit(gone);

        expect(cut).toHaveBeenCalledOnce();
    });

    it('stops watching once let go', () => {
        const sender = new EventEmitter();
        const cut = vi.fn();

        cutOnReload({ sender }, cut)();
        sender.emit('did-navigate');

        expect(cut).not.toHaveBeenCalled();
        expect(sender.eventNames()).toEqual([]);
    });

    it('watches nothing of a message with no sender', () => {
        const cut = vi.fn();

        cutOnReload(undefined, cut)();

        expect(cut).not.toHaveBeenCalled();
    });
});
