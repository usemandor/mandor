/** Who put a file of the collection on disk from this window: a tab of the item, or a connection. */
type Writer = 'connection' | 'tab';

type Listener = (resource: string, writer: Writer) => void;

// Main does not announce what the window itself writes, so whoever writes an item says it here.
const LISTENERS = new Set<Listener>();

/** Says that the file of an item now holds what was just written. */
export function tellItemWritten(resource: string, writer: Writer): void {
    for (const listener of LISTENERS) {
        listener(resource, writer);
    }
}

/** Hears every write of an item made from this window; answers how to stop. */
export function onItemWritten(listener: Listener): () => void {
    LISTENERS.add(listener);

    return () => {
        LISTENERS.delete(listener);
    };
}
