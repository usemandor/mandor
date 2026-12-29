/** How far a channel may move before its pixel counts as another one. */
export const CHANNEL_MARGIN = 8;

/** How many of those a picture may have and still be the same one: a hairline of antialiasing. */
export const PIXEL_MARGIN = 20;

/**
 * How many pixels differ between two RGBA buffers of one size. The function travels to the page
 * as text, so it takes everything it needs.
 */
export function differingPixels(one, other, margin) {
    let count = 0;

    for (let at = 0; at < one.length; at += 4) {
        const moved = Math.max(
            Math.abs(one[at] - other[at]),
            Math.abs(one[at + 1] - other[at + 1]),
            Math.abs(one[at + 2] - other[at + 2]),
            Math.abs(one[at + 3] - other[at + 3]),
        );

        count += moved > margin ? 1 : 0;
    }

    return count;
}
