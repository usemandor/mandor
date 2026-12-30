import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CHANNELS } from '@mandor/ipc';
import { turnOver } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createWindowZoom, type ZoomedWindow } from '../../src/window/window-zoom.js';

let dir: string;
let file: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-zoom-'));
    file = join(dir, 'window-zoom.json');
});

afterEach(async () => {
    await rm(dir, { force: true, maxRetries: 10, recursive: true });
});

/** A window that keeps what was done to it and plays back what Chromium would tell it. */
function spyWindow() {
    const listeners = new Map<string, (...given: never[]) => void>();
    const levels: number[] = [];
    const sent: unknown[] = [];
    const moved: unknown[] = [];
    const window: ZoomedWindow = {
        isDestroyed: () => false,
        webContents: {
            send: (channel, message) => sent.push([channel, message]),
            setZoomLevel: (level) => levels.push(level),
            on: (event: string, listener: (...given: never[]) => void) => {
                listeners.set(event, listener);
            },
            off: (event: string) => {
                listeners.delete(event);
            },
        },
        setWindowButtonPosition: (position) => moved.push(position),
    };
    const press = (key: string) => {
        const preventDefault = vi.fn();
        const input = {
            type: 'keyDown',
            key,
            code: '',
            control: true,
            meta: false,
            alt: false,
            shift: false,
        };

        listeners.get('before-input-event')?.({ preventDefault } as never, input as never);

        return preventDefault;
    };

    return { window, listeners, levels, sent, moved, press };
}

const logger = { log: vi.fn() };

describe('the zoom of the window', () => {
    it('zooms on its keys, takes them from the page and tells the window', async () => {
        const spy = spyWindow();
        const zoom = createWindowZoom('win32');

        await zoom.load({ file, logger });
        zoom.bind(spy.window);

        const taken = spy.press('+');
        const passed = spy.press('s');

        expect(taken).toHaveBeenCalledOnce();
        expect(passed).not.toHaveBeenCalled();
        expect(spy.levels).toEqual([0, 1]);
        expect(spy.sent).toEqual([[CHANNELS.windowZoomed, { percent: 120, reset: false }]]);

        spy.press('0');

        expect(spy.sent.at(-1)).toEqual([CHANNELS.windowZoomed, { percent: 100, reset: true }]);
        expect(spy.moved).toEqual([]);
    });

    it('keeps the level for the next run, and opens each page at it', async () => {
        const zoom = createWindowZoom('win32');

        await zoom.load({ file, logger });
        zoom.step('out');
        await turnOver(file);

        expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ level: -1 });

        const next = createWindowZoom('win32');
        const spy = spyWindow();

        await next.load({ file, logger });
        next.bind(spy.window);
        spy.listeners.get('dom-ready')?.();

        expect(next.percent()).toBe(83);
        expect(next.factor()).toBeCloseTo(1 / 1.2);
        expect(spy.levels).toEqual([-1, -1]);
    });

    it('moves the traffic lights of macOS with the title row', async () => {
        const spy = spyWindow();
        const zoom = createWindowZoom('darwin');

        await zoom.load({ file, logger });
        zoom.bind(spy.window);
        zoom.step('in');

        expect(spy.moved).toEqual([
            { x: 12, y: 11 },
            { x: 12, y: 15 },
        ]);
    });

    it('lets go of the window it was bound to', async () => {
        const spy = spyWindow();
        const zoom = createWindowZoom('win32');

        await zoom.load({ file, logger });
        zoom.bind(spy.window)();
        zoom.step('in');

        expect(spy.listeners.size).toBe(0);
        expect(spy.sent).toEqual([]);
        expect(zoom.percent()).toBe(120);
    });

    it('says in the log that the level could not be kept, and zooms all the same', async () => {
        const zoom = createWindowZoom('win32');
        const warned = vi.fn();

        await zoom.load({ file: join(dir, 'kept.json'), logger: { log: warned } });
        // A folder where the file should be: the write has nowhere to land.
        await mkdir(join(dir, 'kept.json', 'in-the-way'), { recursive: true });
        zoom.step('in');

        await vi.waitFor(() => {
            expect(warned).toHaveBeenCalledWith('warn', expect.stringContaining('zoom'));
        });
        expect(zoom.percent()).toBe(120);
    });
});
