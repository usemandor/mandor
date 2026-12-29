import { quotedFamily } from '@mandor/ui';

import { isSymbolFamily } from './symbol-family.js';

/** How long the measuring holds the window before it gives it a turn. */
const BUDGET_MS = 12;

/** Tells how wide a text stands in a family. */
export type MeasureText = (family: string, text: string) => number;

/** A measure on a canvas nothing shows, or none where the window cannot draw. */
function canvasMeasure(): MeasureText | undefined {
    const context = document.createElement('canvas').getContext('2d');

    if (context === null) {
        return undefined;
    }

    return (family, text) => {
        context.font = `32px ${quotedFamily(family)}, serif`;

        return context.measureText(text).width;
    };
}

/** A font of fixed width spends on an `i` what it spends on a `W`. */
function isFixed(family: string, measure: MeasureText): boolean {
    return !isSymbolFamily(family) && measure(family, 'iiii') === measure(family, 'WWWW');
}

type Tools = {
    measure?: MeasureText | undefined;
    now?: (() => number) | undefined;
};

/**
 * The families of fixed width among those given, in their order. Measuring loads each font, so
 * the window gets a turn every few milliseconds; at each one `heard` is told what was found so
 * far, and answering `false` ends the measuring where it is.
 */
export async function fixedWidthFamilies(
    families: readonly string[],
    heard: (found: ReadonlySet<string>) => boolean,
    { measure = canvasMeasure(), now = () => performance.now() }: Tools = {},
): Promise<ReadonlySet<string>> {
    const fixed = new Set<string>();

    if (measure === undefined) {
        return fixed;
    }

    let since = now();

    for (const family of families) {
        if (isFixed(family, measure)) {
            fixed.add(family);
        }

        if (now() - since < BUDGET_MS) {
            continue;
        }

        if (!heard(new Set(fixed))) {
            break;
        }

        // timing-policy: a turn for the window to paint and answer between slices.
        await new Promise((resume) => setTimeout(resume, 0));
        since = now();
    }

    return fixed;
}
