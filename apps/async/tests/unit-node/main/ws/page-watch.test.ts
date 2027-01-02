import { EventEmitter } from 'node:events';

import { describe, expect, it, vi } from 'vitest';

import { watchPages } from '../../../../src/main/ws/page-watch.js';

describe('watching the page that asks', () => {
    it('cuts once for each reload, however much the page asked', () => {
        const sender = new EventEmitter();
        const cut = vi.fn();
        const pages = watchPages(cut);

        pages.seen({ sender });
        pages.seen({ sender });
        sender.emit('did-navigate');
        sender.emit('render-process-gone');

        expect(cut).toHaveBeenCalledTimes(2);
    });

    it('lets go of a page once another one asks', () => {
        const before = new EventEmitter();
        const after = new EventEmitter();
        const cut = vi.fn();
        const pages = watchPages(cut);

        pages.seen({ sender: before });
        pages.seen({ sender: after });
        before.emit('did-navigate');

        expect(cut).not.toHaveBeenCalled();
        expect(before.eventNames()).toEqual([]);
    });

    it('watches nothing once stopped', () => {
        const sender = new EventEmitter();
        const cut = vi.fn();
        const pages = watchPages(cut);

        pages.seen({ sender });
        pages.stop();
        sender.emit('did-navigate');

        expect(cut).not.toHaveBeenCalled();
    });
});
