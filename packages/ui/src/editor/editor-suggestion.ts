/** One entry of the list that opens while somebody writes: what it says and what it writes. */
export type EditorSuggestion = {
    detail?: string | undefined;
    documentation?: string | undefined;
    /** What the list is narrowed by while typing, when it is more than the label. */
    filterText?: string | undefined;
    /**
     * The offset the text it writes starts at, on the line of the caret: what stands between it
     * and the caret is replaced. With none, the word at the caret is.
     */
    from?: number | undefined;
    /** What it writes; for a snippet, with its places to fill (`${1:name}`, `$0`). */
    insertText: string;
    kind:
        | 'argument'
        | 'directive'
        | 'enum'
        | 'field'
        | 'fragment'
        | 'keyword'
        | 'other'
        | 'snippet'
        | 'type'
        | 'variable';
    label: string;
    /** Said at the far end of its row: where it comes from. */
    note?: string | undefined;
    /** Where it sorts among all that is offered there, when not by its label. */
    sortText?: string | undefined;
    /** Said after the label, in its row: what it is. */
    summary?: string | undefined;
    /** The offset what it replaces ends at, on the line of the caret; with none, the caret. */
    to?: number | undefined;
};

/** What a caller suggests at a place of a text: the offset is the caret, counted in characters. */
export type SuggestionsOf = (text: string, offset: number) => readonly EditorSuggestion[];

/**
 * What a caller proposes to write after the caret, shown greyed until Tab takes it; nothing
 * where it has nothing to propose.
 */
export type GhostTextOf = (text: string, offset: number) => string | undefined;
