import type { TextCommand } from '@mandor/ipc';

import { bridge } from '../bridge.js';
import { fireAndForget } from '../fire-and-forget.js';

/** Main runs a command over what holds the focus, unless the window selects all of it itself. */
export function runTextCommand(command: TextCommand, selectAll: (() => void) | undefined): void {
    if (command === 'selectAll' && selectAll !== undefined) {
        selectAll();

        return;
    }

    fireAndForget(bridge.window.textCommand({ command }));
}
