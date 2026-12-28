import type { ErrorCode } from '@mandor/ipc';

import { bridge } from '../bridge.js';
import { fireAndForget } from '../fire-and-forget.js';
import { createAheadQueue } from '../writes/ahead-queue.js';
import { writeAhead, type AheadList } from '../writes/write-ahead.js';
import { pinsStore, pinsWith, setPins, type PinChange } from './pins-store.js';

const queue = createAheadQueue();

/** Pins or unpins in the same gesture; the disk follows, and what it refuses goes back. */
export function writePin(change: PinChange, refused: (code: ErrorCode) => void): void {
    const list: AheadList<PinChange> = {
        queue,
        painted: () => pinsStore.getState().pending,
        paint: (changes) => {
            setPins({ pending: [...pinsStore.getState().pending, ...changes] });
        },
        drop: (changes) => {
            setPins({
                pending: pinsStore.getState().pending.filter((each) => !changes.includes(each)),
            });
        },
        buildsOn: () => false,
        refused,
        // Nothing to read again: what main took is kept as it was asked.
        read: () => Promise.resolve(),
    };

    fireAndForget(
        writeAhead(list, [
            {
                change,
                write: () => bridge.pins.set(change),
                written: () => {
                    keep(change);
                },
            },
        ]),
    );
}

/** Another workspace may be open by now: its pins are not this one's. */
function keep(change: PinChange): void {
    const { workspaceId, read } = pinsStore.getState();

    if (workspaceId === change.workspaceId) {
        setPins({ read: pinsWith(read, change) });
    }
}
