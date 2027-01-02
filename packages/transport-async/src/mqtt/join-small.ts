/** Up to here a copy costs less than another write. */
const TOGETHER_BYTES = 64 * 1024;

/**
 * The same bytes in fewer pieces: neighbours go together while they stay small. The last piece has
 * bytes unless none has, so whoever waits for it waits for all of them.
 */
export function joinSmall(chunks: readonly Buffer[]): Buffer[] {
    const parts: Buffer[] = [];
    let group: Buffer[] = [];
    let size = 0;

    for (const chunk of chunks.filter(({ length }) => length > 0)) {
        if (group.length > 0 && size + chunk.length > TOGETHER_BYTES) {
            parts.push(whole(group));
            group = [];
            size = 0;
        }

        group.push(chunk);
        size += chunk.length;
    }

    return [...parts, whole(group)];
}

/** One buffer of a group; a large one goes as it is, with no copy. */
function whole(group: readonly Buffer[]): Buffer {
    const [first] = group;

    return first !== undefined && group.length === 1 ? first : Buffer.concat(group);
}
