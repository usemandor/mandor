import type { RequestBody, SendableItem, SendableKind, TextMemory } from '@mandor/schema';

/** What was typed and is on its way to the file: the draft, and what the disk last held. */
export type PendingRequest = { before: SendableItem | undefined; request: SendableItem };

/** What a kind of body shares its writing with: the text kinds are one text, the rest each its own. */
export type BodyFamily = 'binary' | 'form' | 'none' | 'text' | 'urlencoded';

export type RequestsSlice = {
    /**
     * What a request saved nowhere held in the kinds it left, by kind: it comes back if the
     * request returns to one. It lives in the window only; no file and no session hold it.
     */
    asides: Record<string, Partial<Record<SendableKind, SendableItem>>>;
    /** The same for the body of a request and the kinds of body it left, by family. */
    bodyAsides: Record<string, Partial<Record<BodyFamily, RequestBody>>>;
    /**
     * What the url bar remembers of the query it writes, by resource: the rows it left out, to
     * offer again when it spells them, and the pair being written. It lives in the window, as long
     * as the request is open.
     */
    barMemories: Record<string, TextMemory>;
    /** What the disk said, filed under the resource so two views of one item share one answer. */
    requests: Record<string, SendableItem>;
    /** Resources with a read in flight. A second view asks nothing and waits for the first. */
    reading: string[];
    /** The drafts a write is carrying: the strip reads them to say which sections are dirty. */
    pendings: Record<string, PendingRequest | undefined>;
};

export function initialRequestsSlice(): RequestsSlice {
    return { asides: {}, barMemories: {}, bodyAsides: {}, pendings: {}, reading: [], requests: {} };
}
