import type { LocalFile } from '@mandor/schema';

/**
 * The file a field names: the one chosen on this computer for its id, or the path an older
 * workspace wrote in `value`.
 */
export type NamedFile = { local?: LocalFile | undefined; value: string };

/** What a field needs to choose files, handed over by whoever knows where they come from. */
export type FileChoices = {
    /** The ids and paths named whose file is not where it was. */
    absent: ReadonlySet<string>;
    /** The name of the file chosen on this computer, by the id of its field. */
    chosen: ReadonlyMap<string, string>;
    /** Takes out the file chosen for a field. */
    forget: (id: string) => void;
    /**
     * Asks for files of this computer, the first one for the field `id`; each answered by the
     * field it is chosen for. None chosen is an empty list.
     */
    pick: (multiple: boolean, id?: string) => Promise<readonly LocalFile[]>;
};
