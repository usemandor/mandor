/** What a change did to one file, with the ids git gives its text before and after. */
export type ChangedFile = {
    path: string;
    status: 'added' | 'modified' | 'deleted';
    before: string | null;
    after: string | null;
    /** Of a model that came: the file it was, when renaming it changed its text too. */
    renamedFrom?: string | undefined;
};

/** One change of the history of a repo, as git keeps it. */
export type HistoryEntry = {
    id: string;
    parent: string | null;
    author: string;
    email: string;
    /** ISO 8601, with the offset of whoever made it. */
    at: string;
    message: string;
    files: ChangedFile[];
};
