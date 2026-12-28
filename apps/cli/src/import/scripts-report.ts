import { broughtScriptsOf, type ImportPlan, scriptsBrought } from '@mandor/interop-core';
import { foreignUsesOf, translateScript } from '@mandor/script';

/** The scripts another app's document brought, and what of them is not written in `mandor.`. */
export type ScriptsReport = {
    brought: number;
    /** Whether `--convert-scripts` was asked. */
    converted: boolean;
    /** Each entry whose scripts still name another app's API, and what they name. */
    foreign: { name: string; uses: string[] }[];
};

const UNREAD = 'does not parse';

function usesOf(source: string, converted: boolean): string[] {
    // A script that does not parse was not converted, and has no use to name.
    if (converted && !translateScript(source).parsed) {
        return [UNREAD];
    }

    return foreignUsesOf(source).map(({ from, to }) => source.slice(from, to));
}

/** Nothing when the plan writes no script of another app. */
export function scriptsReport(
    entries: ImportPlan['entries'],
    converted: boolean,
): ScriptsReport | undefined {
    const brought = scriptsBrought(entries);
    const foreign = entries.flatMap((entry) => {
        const uses = broughtScriptsOf(entry).flatMap((source) => usesOf(source, converted));

        return uses.length === 0 ? [] : [{ name: entry.name, uses: [...new Set(uses)] }];
    });

    return brought === 0 ? undefined : { brought, converted, foreign };
}
