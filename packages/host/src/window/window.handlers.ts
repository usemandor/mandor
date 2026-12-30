import {
    appRelaunchRequestSchema,
    CHANNELS,
    failure,
    success,
    windowCloseRequestSchema,
    windowMinimizeRequestSchema,
    windowPopupMenuRequestSchema,
    windowReadyRequestSchema,
    windowTextCommandRequestSchema,
    windowToggleMaximizeRequestSchema,
    windowZoomRequestSchema,
    type Empty,
    type Result,
    type TextCommand,
    type WindowZoom,
} from '@mandor/ipc';

import type { AppMenuHolder } from '../menu/app-menu-holder.js';
import { popupAppMenu } from '../menu/popup-app-menu.js';
import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { pushToWindow, type PushTarget } from '../ipc/push-to-window.js';
import type { ZoomControl } from './window-zoom.js';

/**
 * The slice of a `BrowserWindow` a handler acts on, named structurally so a plain node test can
 * stand in for it. The window is resolved from the message itself, so the payload stays empty:
 * a renderer that could name a window would own a window it did not open.
 */
export type WindowTarget = {
    close: () => void;
    isMaximized: () => boolean;
    maximize: () => void;
    minimize: () => void;
    unmaximize: () => void;
    /** What edits the text in focus, clipboard included: the page itself may only write it. */
    webContents: Record<TextCommand, () => void>;
};

/** What the handlers act through; `W` is the window they resolve, and the menu opens under. */
export type WindowHandlerDeps<W extends WindowTarget> = {
    /** The window the app opened, which is where the maximized push goes. */
    window: PushTarget;
    /** Resolves the window that sent the message. It never reads one from the payload. */
    windowOf: (event: unknown) => W | undefined;
    /** Subscribes the maximized announcements of the window. The listeners die with it. */
    watchMaximized: (notify: (maximized: boolean) => void) => void;
    /** The options menu, read at popup time: it may have been rebuilt in another language. */
    holder: Pick<AppMenuHolder<W>, 'current'>;
    /** Starts the app over once what was being written has landed; it does not come back. */
    relaunch: () => Promise<void>;
    /** The window drew what it restored: the start, or a reload, is over. */
    onReady: () => void;
    /** The zoom of the whole window, which also scales the corners the renderer measures. */
    zoom: Pick<ZoomControl, 'factor' | 'percent' | 'step'>;
};

/**
 * The channels through which the renderer moves its own window, and the push that tells it
 * which icon the maximize button draws.
 */
export function registerWindowHandlers<W extends WindowTarget>(
    ipc: HandlerIpc,
    deps: WindowHandlerDeps<W>,
): () => void {
    ipc.handle(CHANNELS.windowMinimize, (event, raw) =>
        Promise.resolve(
            act(deps.windowOf(event), windowMinimizeRequestSchema, raw, (target) => {
                target.minimize();
            }),
        ),
    );
    ipc.handle(CHANNELS.windowToggleMaximize, (event, raw) =>
        Promise.resolve(
            act(deps.windowOf(event), windowToggleMaximizeRequestSchema, raw, (target) => {
                toggle(target);
            }),
        ),
    );
    ipc.handle(CHANNELS.windowClose, (event, raw) =>
        Promise.resolve(
            act(deps.windowOf(event), windowCloseRequestSchema, raw, (target) => {
                target.close();
            }),
        ),
    );
    ipc.handle(CHANNELS.windowPopupMenu, (event, raw) => {
        const request = windowPopupMenuRequestSchema.safeParse(raw);

        if (!request.success) {
            return Promise.resolve(failure('bad-request', request.error.message));
        }

        const target = deps.windowOf(event);

        if (target === undefined) {
            return Promise.resolve(failure('unknown', 'the window that sent the message is gone'));
        }

        const factor = deps.zoom.factor();

        popupAppMenu(
            deps.holder.current(),
            target,
            request.data.x * factor,
            request.data.y * factor,
        );

        return Promise.resolve(success({}));
    });

    ipc.handle(CHANNELS.windowTextCommand, (event, raw) => {
        const request = windowTextCommandRequestSchema.safeParse(raw);

        if (!request.success) {
            return Promise.resolve(failure('bad-request', request.error.message));
        }

        const target = deps.windowOf(event);

        if (target === undefined) {
            return Promise.resolve(failure('unknown', 'the window that sent the message is gone'));
        }

        target.webContents[request.data.command]();

        return Promise.resolve(success({}));
    });

    ipc.handle(CHANNELS.appRelaunch, (_event, raw) => {
        if (!appRelaunchRequestSchema.safeParse(raw ?? {}).success) {
            return Promise.resolve(
                failure('bad-request', 'the window channels take an empty request'),
            );
        }

        void deps.relaunch();

        return Promise.resolve(success({}));
    });

    ipc.handle(CHANNELS.windowReady, (_event, raw) => {
        if (!windowReadyRequestSchema.safeParse(raw ?? {}).success) {
            return Promise.resolve(
                failure('bad-request', 'the window channels take an empty request'),
            );
        }

        deps.onReady();

        return Promise.resolve(success({}));
    });

    ipc.handle(CHANNELS.windowZoom, (_event, raw) => Promise.resolve(answerZoom(deps.zoom, raw)));

    deps.watchMaximized((maximized) => {
        pushToWindow(deps.window, CHANNELS.windowMaximized, { maximized });
    });

    return () => {
        ipc.removeHandler(CHANNELS.windowMinimize);
        ipc.removeHandler(CHANNELS.windowToggleMaximize);
        ipc.removeHandler(CHANNELS.windowClose);
        ipc.removeHandler(CHANNELS.windowPopupMenu);
        ipc.removeHandler(CHANNELS.windowTextCommand);
        ipc.removeHandler(CHANNELS.appRelaunch);
        ipc.removeHandler(CHANNELS.windowReady);
        ipc.removeHandler(CHANNELS.windowZoom);
    };
}

/** Takes the step, if one was asked, and says where the window stands after it. */
function answerZoom(zoom: WindowHandlerDeps<never>['zoom'], raw: unknown): Result<WindowZoom> {
    const request = windowZoomRequestSchema.safeParse(raw ?? {});

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    if (request.data.step !== undefined) {
        zoom.step(request.data.step);
    }

    return success({ percent: zoom.percent() });
}

/** One direction or the other, decided by the window itself at the moment of the click. */
function toggle(target: WindowTarget): void {
    if (target.isMaximized()) {
        target.unmaximize();

        return;
    }

    target.maximize();
}

/**
 * Validates the empty request, resolves the window and acts. The bridge sends these channels
 * with no payload at all, and an absent payload is the empty object the schema expects — the
 * same courtesy every other channel without arguments receives. The answers carry nothing:
 * only the refusal ever has anything to say, and none of these actions can fail half done.
 */
function act(
    target: WindowTarget | undefined,
    schema: { safeParse: (raw: unknown) => { success: boolean } },
    raw: unknown,
    perform: (target: WindowTarget) => void,
): Result<Empty> {
    if (!schema.safeParse(raw ?? {}).success) {
        return failure('bad-request', 'the window channels take an empty request');
    }

    if (target === undefined) {
        return failure('unknown', 'the window that sent the message is gone');
    }

    perform(target);

    return success({});
}
