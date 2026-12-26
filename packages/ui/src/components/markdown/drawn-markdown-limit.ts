/** The most text drawn as markdown until the settings say otherwise, in characters. */
const SHIPPED_LENGTH = 256 * 1024;

const state = { current: SHIPPED_LENGTH };

const listeners = new Set<() => void>();

/** How much text is drawn as markdown now. */
export function drawnMarkdownLimit(): number {
    return state.current;
}

/** Holds every doc of the window to another size, the ones already open included. */
export function setDrawnMarkdownLimit(length: number): void {
    if (length === state.current) {
        return;
    }

    state.current = length;
    listeners.forEach((listener) => {
        listener();
    });
}

/** Tells each change of the size, and hands back the way to stop listening. */
export function watchDrawnMarkdownLimit(listener: () => void): () => void {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}
