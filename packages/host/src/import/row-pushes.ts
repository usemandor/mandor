import type { ImportRow, ImportRowsChanged } from '@mandor/ipc';

/** How long changes are held, so many rows cross together and never one at a time. */
export const ROW_PUSH_EVERY_MS = 50;

export type RowPushes = {
    changed: (id: string) => void;
    gone: (id: string) => void;
    subscribe: (listener: (push: ImportRowsChanged) => void) => () => void;
};

/** Gathers which rows changed and which left, and tells them at most once per interval. */
export function createRowPushes(
    rowOf: (id: string) => ImportRow | undefined,
    everyMs: number = ROW_PUSH_EVERY_MS,
): RowPushes {
    const changed = new Set<string>();
    const gone = new Set<string>();
    const listeners = new Set<(push: ImportRowsChanged) => void>();
    let waiting = false;

    function push(): void {
        const rows = [...changed].flatMap((id) => rowOf(id) ?? []);
        const told = { rows, gone: [...gone] };

        waiting = false;
        changed.clear();
        gone.clear();

        for (const listener of listeners) {
            listener(told);
        }
    }

    function schedule(): void {
        if (!waiting) {
            waiting = true;
            setTimeout(push, everyMs);
        }
    }

    return {
        changed: (id) => {
            changed.add(id);
            schedule();
        },
        gone: (id) => {
            changed.delete(id);
            gone.add(id);
            schedule();
        },
        subscribe: (listener) => {
            listeners.add(listener);

            return () => {
                listeners.delete(listener);
            };
        },
    };
}
