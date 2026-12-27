import { app } from 'electron';

import { settleInTime } from './hold-quit-for-session.js';

/**
 * Starts the app over without losing what was in the air: the writes land first and the edits
 * that waited for their calm are committed, the same road a quit takes, with the same limit on the
 * wait. After a fault of main the state may be broken, and this is the way out the person is
 * offered: a git or a disk that hangs must not leave it without effect.
 */
export async function relaunchApp(waitMs?: number): Promise<void> {
    await settleInTime(waitMs);

    app.relaunch();
    app.exit();
}
