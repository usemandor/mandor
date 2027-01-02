/** The part of the sender of a message that says its page went: a reload, or a renderer that died. */
type Page = {
    on: (event: string, listener: () => void) => void;
    off: (event: string, listener: () => void) => void;
};

const GONE = ['did-navigate', 'render-process-gone'] as const;

/**
 * Cuts what only the page that asked for it could stop, such as an answer that never ends, once
 * that page is gone. Gives back how to stop watching.
 */
export function cutOnReload(message: unknown, cut: () => void): () => void {
    const page = (message as { sender?: Page } | null | undefined)?.sender;

    for (const event of GONE) {
        page?.on(event, cut);
    }

    return () => {
        for (const event of GONE) {
            page?.off(event, cut);
        }
    };
}
