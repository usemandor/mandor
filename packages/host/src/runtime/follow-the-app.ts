import { app } from 'electron';

import type { Imports } from '../import/open-imports.js';
import type { Logger } from '../log/create-logger.js';
import type { CreatedWindow } from '../window/create-window.js';
import { focusWindow } from '../window/focus-window.js';
import { holdQuitForSession } from './hold-quit-for-session.js';
import { once } from './once.js';
import type { OneSession } from './one-session.js';

type RunDeps = {
    logger: Logger;
    /** What only the end of the run undoes: the protocol serves every window the run opens. */
    disposeRenderer: () => void;
    /** Ends the parked workers of scripts and refuses the chains that wait for one. */
    scripts: { close: () => void };
    update: { installOnQuit: () => void };
    imports: Pick<Imports, 'close'>;
};

/**
 * What the app does with its one window as the system asks: a second copy brings it forward,
 * the last window closing ends it (and the run, but on macOS), the dock icon opens one again,
 * and quitting ends both the window and the run.
 */
export function followTheApp(session: OneSession<CreatedWindow>, deps: RunDeps): void {
    app.on('second-instance', () => {
        const opened = session.current();

        if (opened !== null) {
            focusWindow(opened.window);
        }
    });
    app.on('window-all-closed', () => {
        session.close();
        quitUnlessMac();
    });
    // Only macOS sends it: a click on the dock icon of an app with no window asks for one.
    app.on('activate', () => {
        void session.open().catch((error: unknown) => {
            deps.logger.log('error', `the window could not open again: ${String(error)}`);
        });
    });
    app.on(
        'will-quit',
        once(() => {
            session.close();
            deps.scripts.close();
            deps.imports.close();
            deps.disposeRenderer();
        }),
    );
    holdQuitForSession(deps.update.installOnQuit);
}

/** macOS is the only platform where an app with no windows is still a running app. */
function quitUnlessMac(): void {
    if (process.platform === 'darwin') {
        return;
    }

    app.quit();
}
