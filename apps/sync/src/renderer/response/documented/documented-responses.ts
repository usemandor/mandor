import type { ResponseExample } from '@mandor/schema';
import type { EditorLanguage } from '@mandor/ui';

/** One response a request may get, ready to be listed and read. */
export type DocumentedRow = {
    /** The body laid out as its language is read. */
    body: string;
    example: ResponseExample;
    key: string;
    language: EditorLanguage;
    /** The model the shape of the response calls, when it calls one. */
    model: string | undefined;
    /** The request set this one aside: it stays listed and does not count. */
    off: boolean;
    /** The colour of the family of its status. */
    tone: string;
};

/** The responses one level above the request hands down. */
export type DocumentedGroup = {
    key: string;
    name: string;
    /** Where the level is edited; null for the workspace, which has no tab. */
    path: string | null;
    rows: readonly DocumentedRow[];
};

/** The answer that came set against the inherited response in sight. */
export type DocumentedComparison = {
    expected: string;
    language: EditorLanguage;
    received: string;
    /** Nothing differs: there is nothing to take. */
    same: boolean;
    status: number;
    statusText: string;
    /** The body that came was not read, so nothing is said of it. */
    unread: boolean;
};

/** An answer that came for the inherited response in sight. */
export type DocumentedAnswer = {
    /** Sets one against the other. It reads both texts whole: only who draws them asks. */
    compare: () => DocumentedComparison;
    /** Takes what came, in a response of the request's own. */
    onAccept: () => void;
};

/**
 * What a request says of the responses it may get: its own, those it takes from above, and what
 * a person does with them.
 */
export type DocumentedResponses = {
    groups: readonly DocumentedGroup[];
    /** Who owns the text of the preview. */
    modelKey: string;
    onOpenLevel: (path: string) => void;
    onOpenOwn: (key: string) => void;
    onSelect: (key: string) => void;
    onSetAside: (status: string, off: boolean) => void;
    onWriteOwn: (example: ResponseExample) => void;
    own: readonly DocumentedRow[];
    /** The inherited response in sight, with the name of the level it comes from. */
    shown:
        { against?: DocumentedAnswer | undefined; level: string; row: DocumentedRow } | undefined;
};
