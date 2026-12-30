import { blobNames, nameKey } from './blob-names.js';
import { changeUnits } from './change-units.js';
import { sidesOf } from './change-title.js';
import type { HistoryEntry } from './history-entry.js';
import { ownEmail } from './own-email.js';
import { isSetupFile } from './subject-kind.js';

/** Which changes of the history a list is asked for. */
export type ChangeShow = 'all' | 'deleted' | 'mine';

export type ChangeFilter = { show: ChangeShow; query: string };

type Keeps = (entry: HistoryEntry) => boolean;

/** Lower case and no accents, so `catalogo` finds `Catálogo`. */
function folded(text: string): string {
    return text
        .normalize('NFD')
        .replaceAll(/\p{Diacritic}/gu, '')
        .toLowerCase();
}

const SHOWN: Record<ChangeShow, (root: string) => Promise<Keeps>> = {
    all: () => Promise.resolve(() => true),
    deleted: () =>
        Promise.resolve((entry) =>
            changeUnits(entry.files).some((unit) => unit.mark === 'deleted'),
        ),
    mine: async (root) => {
        const email = await ownEmail(root);

        return (entry) => entry.email === email;
    },
};

/** The changes whose author or the name of something they touched holds the words asked for. */
async function matching(
    root: string,
    entries: readonly HistoryEntry[],
    query: string,
): Promise<HistoryEntry[]> {
    const wanted = folded(query);
    const sided = entries.map((entry) => ({ entry, files: entry.files.flatMap(sidesOf) }));
    const names = await blobNames(
        root,
        sided.flatMap(({ files }) => files),
    );
    const holds = (text: string): boolean => folded(text).includes(wanted);

    return sided
        .filter(
            ({ entry, files }) =>
                holds(entry.author) ||
                files.some((file) => holds(names.get(nameKey(file.path, file.blob)) ?? '')),
        )
        .map(({ entry }) => entry);
}

/** Whether a change holds something of a person, and not only what set the origin up. */
function isTold(entry: HistoryEntry): boolean {
    return entry.files.some((file) => !isSetupFile(file.path));
}

/** Whether a list asks for some of the changes and not for all of them. */
export function isNarrowed({ show, query }: ChangeFilter): boolean {
    return show !== 'all' || query.trim() !== '';
}

/** What picks the changes of a list out of those read. */
export function keptBy(
    root: string,
    { show, query }: ChangeFilter,
): (entries: readonly HistoryEntry[]) => Promise<HistoryEntry[]> {
    const words = query.trim();

    return async (entries) => {
        const keeps = await SHOWN[show](root);
        const shown = entries.filter((entry) => isTold(entry) && keeps(entry));

        return words === '' ? shown : matching(root, shown, words);
    };
}
