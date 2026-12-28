import type { FileChoices, NamedFile } from './file-choices.js';

function chosenName(files: FileChoices, { local }: NamedFile): string | undefined {
    return local === undefined ? undefined : files.chosen.get(local.id);
}

/** The words a field shows for its file: its name alone, never where it is. */
export function shownFileName(files: FileChoices, named: NamedFile): string {
    return chosenName(files, named) ?? named.value.split(/[\\/]/).at(-1) ?? '';
}

/** Whether the file a field names is not where it was. */
export function isFileAbsent(files: FileChoices, named: NamedFile): boolean {
    const name = chosenName(files, named);
    const key = name === undefined ? named.value : (named.local?.id ?? '');

    return files.absent.has(key);
}
