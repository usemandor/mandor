/** A stretch of a document that names something kept outside it, quotes included. */
export type EditorReference = {
    from: number;
    to: number;
    name: string;
    /** Written greyed after it: never part of the text, so never copied with it. */
    note?: string | undefined;
    /** What is wrong with what it names, said over it as the editor says its own errors. */
    error?: string | undefined;
    /** Nothing answers to the name: it opens nothing and lends nothing. */
    missing?: boolean | undefined;
};

/** The names a document writes of things kept elsewhere, and how one of them is opened. */
export type EditorReferences = {
    referencesOf: (text: string) => readonly EditorReference[];
    /** A name was pressed; `aside` asks for it beside what is being read. */
    onOpen: (name: string, aside: boolean) => void;
};
