import type { WindowZoomStep } from '@mandor/ipc';

/** Chromium draws each level a fifth larger than the one under it. */
const FACTOR_PER_LEVEL = 1.2;

/** From 58 % to 207 %: further out nothing reads, further in the panels stop fitting. */
const SMALLEST = -3;
const LARGEST = 4;

const STEPS: Record<WindowZoomStep, (level: number) => number> = {
    in: (level) => Math.min(LARGEST, level + 1),
    out: (level) => Math.max(SMALLEST, level - 1),
    reset: () => 0,
};

/** The level one press leads to, within the levels there are. */
export function zoomLevelAfter(level: number, step: WindowZoomStep): number {
    return STEPS[step](level);
}

/** How many times the size of the app the window is drawn at. */
export function zoomFactorOf(level: number): number {
    return FACTOR_PER_LEVEL ** level;
}

/** The level a file kept, or the size of the app when it holds anything else. */
export function keptZoomLevel(text: string | null): number {
    if (text === null) {
        return 0;
    }

    try {
        const kept: unknown = (JSON.parse(text) as { level?: unknown } | null)?.level;

        return isLevel(kept) ? kept : 0;
    } catch {
        return 0;
    }
}

function isLevel(value: unknown): value is number {
    return Number.isInteger(value) && Number(value) >= SMALLEST && Number(value) <= LARGEST;
}
