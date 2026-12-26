import { inTurn } from '@mandor/store-fs';
import { describe, expect, it, vi } from 'vitest';

import { relaunchApp } from '../../src/runtime/relaunch-app.js';
import { trackWrite } from '../../src/runtime/write-drain.js';

const electron = vi.hoisted(() => ({ exit: vi.fn(), relaunch: vi.fn() }));

vi.mock('electron', () => ({ app: electron }));

describe('relaunching the app', () => {
    it('waits for the writes in the air and then starts over', async () => {
        const order: string[] = [];
        let land: () => void = () => undefined;

        electron.relaunch.mockImplementation(() => {
            order.push('relaunch');
        });
        electron.exit.mockImplementation(() => {
            order.push('exit');
        });

        void trackWrite(
            new Promise<void>((resolve) => {
                land = () => {
                    order.push('landed');
                    resolve();
                };
            }),
        );

        const done = relaunchApp();

        expect(order).toEqual([]);

        land();
        await done;

        expect(order).toEqual(['landed', 'relaunch', 'exit']);
    });

    /** A merge cut half way by the restart would leave every later commit of the repo refused. */
    it('waits for the work that holds the turn of a repo', async () => {
        const order: string[] = [];
        let release = (): void => undefined;
        const held = inTurn('/relaunch-held', async () => {
            await new Promise<void>((resolve) => {
                release = resolve;
            });
            order.push('released');
        });

        electron.relaunch.mockImplementation(() => {
            order.push('relaunch');
        });
        electron.exit.mockImplementation(() => undefined);

        const done = relaunchApp();

        await new Promise((resolve) => {
            setImmediate(resolve);
        });
        release();
        await Promise.all([held, done]);

        expect(order).toEqual(['released', 'relaunch']);
    });

    /** A git or a disk that hangs would leave «restart» without effect for good. */
    it('starts over when what it waits for does not end in time', async () => {
        let release = (): void => undefined;
        const held = inTurn('/relaunch-hung', async () => {
            await new Promise<void>((resolve) => {
                release = resolve;
            });
        });

        electron.relaunch.mockClear();

        await relaunchApp(20);

        expect(electron.relaunch).toHaveBeenCalledOnce();

        release();
        await held;
    });
});
