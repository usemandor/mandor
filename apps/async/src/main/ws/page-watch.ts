import { cutOnReload } from '@mandor/host';

export type PageWatch = {
    /** The page a message came from: watched from its first one, and only once. */
    seen: (message: unknown) => void;
    stop: () => void;
};

/** Runs `cut` whenever the page that asked last reloads or dies. */
export function watchPages(cut: () => void): PageWatch {
    let current: { page: unknown; unwatch: () => void } | undefined;

    return {
        seen: (message) => {
            const page = (message as { sender?: unknown } | null | undefined)?.sender;

            if (current?.page === page) {
                return;
            }

            current?.unwatch();
            current = { page, unwatch: cutOnReload(message, cut) };
        },
        stop: () => {
            current?.unwatch();
            current = undefined;
        },
    };
}
