import { fireAndForget } from '@mandor/shell';
import { useEffect, useState } from 'react';

import { fixedWidthFamilies } from '../lib/fixed-width-families.js';
import { readSystemFamilies } from '../lib/read-system-families.js';

/** The fonts of the machine, and which of them have a fixed width when that was asked. */
export type SystemFonts = {
    families: readonly string[];
    fixed: ReadonlySet<string>;
    /** Whether widths are still being measured, so the rest cannot be told apart yet. */
    measuring: boolean;
};

const NONE: ReadonlySet<string> = new Set();

/**
 * The installed fonts, asked for while the caller is mounted and dropped with it: a list of
 * hundreds of names has no reason to stay in memory between two looks at it. The names come
 * first; the ones of fixed width follow as they are measured.
 */
export function useSystemFonts(fixedFirst: boolean): SystemFonts | undefined {
    const [fonts, setFonts] = useState<SystemFonts | undefined>(undefined);

    useEffect(() => {
        let gone = false;

        async function load(): Promise<void> {
            const families = await readSystemFamilies();

            function show(fixed: ReadonlySet<string>, measuring: boolean): boolean {
                if (!gone) {
                    setFonts({ families, fixed, measuring });
                }

                return !gone;
            }

            if (!show(NONE, fixedFirst) || !fixedFirst) {
                return;
            }

            show(await fixedWidthFamilies(families, (found) => show(found, true)), false);
        }

        fireAndForget(load());

        return () => {
            gone = true;
        };
    }, [fixedFirst]);

    return fonts;
}
