import { CHANNELS, type WindowZoomStep } from '@mandor/ipc';
import { atomicWrite, inTurn, readTextOrNull } from '@mandor/store-fs';

import { pushToWindow, type PushTarget } from '../ipc/push-to-window.js';
import type { Logger } from '../log/create-logger.js';
import { trafficLightPositionAt } from './window-chrome.js';
import { zoomStepOfKey, type ZoomKeyInput } from './zoom-keys.js';
import { keptZoomLevel, zoomFactorOf, zoomLevelAfter } from './zoom-level.js';

type KeyListener = (event: { preventDefault: () => void }, input: ZoomKeyInput) => void;

/** The slice of `webContents` the zoom acts on, named structurally so node can stand in. */
type ZoomedContents = PushTarget['webContents'] & {
    setZoomLevel: (level: number) => void;
    on(event: 'before-input-event', listener: KeyListener): void;
    on(event: 'dom-ready', listener: () => void): void;
    off(event: 'before-input-event', listener: KeyListener): void;
    off(event: 'dom-ready', listener: () => void): void;
};

export type ZoomedWindow = {
    isDestroyed: () => boolean;
    webContents: ZoomedContents;
    /** macOS draws its own buttons over the title row, which grows and shrinks with the zoom. */
    setWindowButtonPosition?: (position: { x: number; y: number }) => void;
};

/** Where the level is kept, and who hears that it could not be. */
type ZoomKeeping = { file: string; logger: Pick<Logger, 'log'> };

export type ZoomControl = {
    /** Reads what the last run left; asked before the first window, so it opens at that size. */
    load: (keeping: ZoomKeeping) => Promise<void>;
    factor: () => number;
    percent: () => number;
    step: (step: WindowZoomStep) => void;
    /** Zooms this window and hears its keys, until the returned function is called. */
    bind: (window: ZoomedWindow) => () => void;
};

/**
 * The zoom of the whole window, the same whether the keys or the menu ask for it. Main holds it
 * because main hears the keys before the page does, so they work with the focus in an editor, a
 * field or a dialog; and it is kept with the data of the app, so each app remembers its own.
 */
export function createWindowZoom(platform: NodeJS.Platform = process.platform): ZoomControl {
    let level = 0;
    let keeping: ZoomKeeping | undefined;
    let bound: ZoomedWindow | undefined;

    function percent(): number {
        return Math.round(zoomFactorOf(level) * 100);
    }

    function apply(window: ZoomedWindow): void {
        window.webContents.setZoomLevel(level);

        if (platform === 'darwin') {
            window.setWindowButtonPosition?.(trafficLightPositionAt(zoomFactorOf(level)));
        }
    }

    function step(asked: WindowZoomStep): void {
        level = zoomLevelAfter(level, asked);
        keep(keeping, level);

        if (bound === undefined) {
            return;
        }

        apply(bound);
        pushToWindow(bound, CHANNELS.windowZoomed, {
            percent: percent(),
            reset: asked === 'reset',
        });
    }

    return {
        load: async (given) => {
            keeping = given;
            level = keptZoomLevel(await readTextOrNull(given.file));
        },
        factor: () => zoomFactorOf(level),
        percent,
        step,
        bind: (window) => {
            const contents = window.webContents;
            const onReady = (): void => {
                apply(window);
            };

            const onKey: KeyListener = (event, input) => {
                const asked = zoomStepOfKey(input, platform);

                if (asked === undefined) {
                    return;
                }

                event.preventDefault();
                step(asked);
            };

            bound = window;
            apply(window);
            contents.on('dom-ready', onReady);
            contents.on('before-input-event', onKey);

            return () => {
                bound = undefined;
                contents.off('dom-ready', onReady);
                contents.off('before-input-event', onKey);
            };
        },
    };
}

function keep(keeping: ZoomKeeping | undefined, level: number): void {
    if (keeping === undefined) {
        return;
    }

    const { file, logger } = keeping;

    inTurn(file, () => atomicWrite(file, JSON.stringify({ level }))).catch((cause: unknown) => {
        logger.log('warn', `the zoom of the window was not kept: ${String(cause)}`);
    });
}
