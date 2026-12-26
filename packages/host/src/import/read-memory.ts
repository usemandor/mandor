/** How much source the reads kept in main may come from, together. */
export const READ_MEMORY_BYTES = 64 * 1024 * 1024;

export type ReadMemory<Value> = {
    keep: (id: string, value: Value, bytes: number) => void;
    take: (id: string) => Value | undefined;
    drop: (id: string) => void;
};

/**
 * What was read, kept while it fits, weighed by the bytes of its source. Past the limit the one
 * used longest ago is forgotten: whoever needs it reads it again.
 */
export function createReadMemory<Value>(limit: number = READ_MEMORY_BYTES): ReadMemory<Value> {
    const kept = new Map<string, { value: Value; bytes: number }>();
    let held = 0;

    function drop(id: string): void {
        held -= kept.get(id)?.bytes ?? 0;
        kept.delete(id);
    }

    return {
        keep: (id, value, bytes) => {
            drop(id);
            kept.set(id, { value, bytes });
            held += bytes;

            for (const oldest of kept.keys()) {
                if (held <= limit) {
                    return;
                }

                drop(oldest);
            }
        },
        take: (id) => {
            const found = kept.get(id);

            // Put back at the end, so what is in use outlives what is not.
            if (found !== undefined) {
                kept.delete(id);
                kept.set(id, found);
            }

            return found?.value;
        },
        drop,
    };
}
