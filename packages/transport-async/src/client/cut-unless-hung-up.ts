/**
 * How long a line stays whole after the goodbye, so the other end reads it and hangs up itself. A
 * server that reads a goodbye and the close of the line in one go can miss the first.
 */
export const HEARD_MS = 250;

type Hanging = { once: (event: 'close', listener: () => void) => unknown };

/** Cuts the line that was just told goodbye, unless the other end hangs up first. */
export function cutUnlessHungUp(line: Hanging, cut: () => void): void {
    const timer = setTimeout(cut, HEARD_MS);

    line.once('close', () => {
        clearTimeout(timer);
    });
}
