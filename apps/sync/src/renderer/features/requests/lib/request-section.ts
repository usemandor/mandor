import type { SendableItem, SendableKind, SendableOf } from '@mandor/schema';

/**
 * Which half of the request the user is reading. The strip keeps the order of the tools people
 * come from: the description, then what is sent, and the settings last. The schema stands
 * before the body: optional, but written first it is what keeps the body sound. The query comes
 * first to open: it is the smallest thing to fix when a send went wrong. The section is
 * remembered by the window, beside the resource, and not by this feature.
 */
export const DEFAULT_REQUEST_SECTION = 'params';

export const REQUEST_SECTIONS = [
    'doc',
    'params',
    'auth',
    'headers',
    'schema',
    'body',
    'scripts',
    'settings',
] as const;

/**
 * The halves of a GraphQL request, in the order of the tools people come from: the operation
 * first, where the work is, and opened first; the schema it is checked against beside the
 * headers that reach the server. No method and no body: it always leaves as a POST of the
 * operation.
 */
export const GRAPHQL_REQUEST_SECTIONS = [
    'doc',
    'query',
    'params',
    'auth',
    'headers',
    'schema',
    'scripts',
    'settings',
] as const;

/**
 * The halves of a gRPC request: the message first, where the work is; then the metadata and the
 * auth that travel with it. No params, no method and no body: the method is chosen in the bar.
 */
export const GRPC_REQUEST_SECTIONS = [
    'doc',
    'auth',
    'headers',
    'message',
    'scripts',
    'settings',
] as const;

export type RequestSection =
    | (typeof GRAPHQL_REQUEST_SECTIONS)[number]
    | (typeof GRPC_REQUEST_SECTIONS)[number]
    | (typeof REQUEST_SECTIONS)[number];

/** The sections of one kind of request, the one opened first, and when each has something to say. */
type KindSections<K extends SendableKind> = {
    all: readonly RequestSection[];
    first: RequestSection;
    shown: Partial<Record<RequestSection, (item: SendableOf<K>) => boolean>>;
};

/**
 * When a section has something to say; one not named always has. The scripts are always there,
 * to be written. The schema of an HTTP request is the shape a json body promises, so it stands
 * beside a json body, and beside any body once a schema is written, so changing the kind never
 * hides what was written. The schema of a GraphQL request is where it is chosen: always there.
 */
const KIND_SECTIONS: { [K in SendableKind]: KindSections<K> } = {
    graphql: { all: GRAPHQL_REQUEST_SECTIONS, first: 'query', shown: {} },
    grpc: { all: GRPC_REQUEST_SECTIONS, first: 'message', shown: {} },
    request: {
        all: REQUEST_SECTIONS,
        first: DEFAULT_REQUEST_SECTION,
        shown: {
            schema: (item) => item.body.type === 'json' || (item.bodySchema ?? '').trim() !== '',
        },
    },
};

function sectionsOfKind<K extends SendableKind>(item: SendableOf<K>): RequestSection[] {
    const { all, shown } = KIND_SECTIONS[item.kind];

    return all.filter((section) => shown[section]?.(item) ?? true);
}

/** The sections a request has something to say in, in the order of the strip. */
export function sectionsOf(item: SendableItem): RequestSection[] {
    return sectionsOfKind(item);
}

/** The section a request of its kind opens on when the window remembers none. */
export function defaultSectionOf(item: SendableItem): RequestSection {
    return KIND_SECTIONS[item.kind].first;
}

/** A section that became part of another one: whoever remembers it lands on that one. */
const MOVED: Readonly<Record<string, RequestSection>> = { path: 'params' };

/** The section to draw: the one the window remembers, or the default of its kind when it is gone. */
export function openSectionOf(remembered: string, item: SendableItem): RequestSection {
    const wanted = MOVED[remembered] ?? remembered;

    return sectionsOf(item).find((section) => section === wanted) ?? defaultSectionOf(item);
}
