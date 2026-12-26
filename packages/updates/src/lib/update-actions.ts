import type { ErrorCode } from '@mandor/ipc';
import { bridge, fireAndForget } from '@mandor/shell';

/**
 * What the person can ask of the updates. Main answers a download and an install through the
 * state it pushes, so a call that fails shows up there and nothing here waits for it.
 */
export function downloadUpdate(): void {
    fireAndForget(bridge.update.download());
}

export function installUpdate(): void {
    fireAndForget(bridge.update.install());
}

/** Nothing is pushed about the page: a system that cannot open it is told to who asked. */
export async function openUpdatePage(tell: (code: ErrorCode) => void): Promise<void> {
    const result = await bridge.update.openPage();

    if (!result.ok) {
        tell(result.error.code);
    }
}
