/** A whole number from 0 up to, not including, `size`, drawn from the runtime's crypto. */
export function randomBelow(size: number): number {
    const buffer = new Uint32Array(1);

    globalThis.crypto.getRandomValues(buffer);
    const drawn = new DataView(buffer.buffer).getUint32(0);

    return Math.floor((drawn / 2 ** 32) * size);
}

/** One entry of a list, each as likely as the next; an empty list is a mistake of the caller. */
export function pickOne<T>(list: readonly T[]): T {
    const picked = list[randomBelow(list.length)];

    if (picked === undefined) {
        throw new RangeError('there is nothing to pick from');
    }

    return picked;
}

/** A pattern with every `#` turned into a random digit, as a phone range is written. */
export function randomDigits(pattern: string): string {
    return pattern.replaceAll('#', () => String(randomBelow(10)));
}
