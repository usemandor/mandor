import {
    hasOwnScripts,
    type SendableBase,
    type SendableItem,
    type SendableKind,
    type SendableOf,
} from '@mandor/schema';

import { shownPathRows } from './path-rows.js';
import type { RequestSection } from './request-section.js';

type SectionMarks = { broken?: boolean; filled?: boolean };

/** What a check found of a section: something wrong, or part of it set against nothing. */
export type SectionVerdict = 'broken' | 'unproven';

export function verdictOf(broken: boolean, proven = true): SectionVerdict | undefined {
    if (broken) {
        return 'broken';
    }

    return proven ? undefined : 'unproven';
}

/** The lines a send would carry: a disabled row is kept on disk and is not counted. */
function enabledIn(lines: readonly { enabled: boolean }[]): number {
    return lines.filter((line) => line.enabled).length;
}

/** An auth of its own: one that inherits says nothing here, it is the folder's to show. */
function hasOwnAuth(request: SendableBase): boolean {
    const { auth } = request;

    return auth !== undefined && !('inherit' in auth) && auth.type !== 'none';
}

type Fills<T> = Partial<Record<RequestSection, (request: T) => boolean>>;

/** Whether the section holds something to say. A quiet green dot, and nothing more. */
const FILLED: Fills<SendableBase> = {
    auth: hasOwnAuth,
    doc: (request) => (request.description ?? '').trim() !== '',
    headers: (request) => enabledIn(request.headers) > 0,
    params: (request) =>
        enabledIn(request.query) > 0 || shownPathRows(request.url, request.pathParams).length > 0,
    scripts: (request) => hasOwnScripts(request.scripts),
};

/**
 * What only one kind holds: the body of HTTP and the schema of its body; the schema a GraphQL
 * request reads from the workspace instead of asking its server. The operation has no dot: it is
 * the request itself.
 */
const KIND_FILLED: { [K in SendableKind]: Fills<SendableOf<K>> } = {
    graphql: { schema: (request) => request.schema !== undefined },
    grpc: { message: (request) => request.grpc.message.trim() !== '' },
    request: {
        body: (request) => request.body.type !== 'none',
        schema: (request) => (request.bodySchema ?? '').trim() !== '',
    },
};

function kindFill<K extends SendableKind>(
    request: SendableOf<K>,
    section: RequestSection,
): ((request: SendableOf<K>) => boolean) | undefined {
    const fills: Fills<SendableOf<K>> = KIND_FILLED[request.kind];

    return fills[section] ?? FILLED[section];
}

/**
 * The sections whose dot answers to a verdict: the schema to the body that breaks it, the scripts
 * to the last send, where one of them stopped. What is wrong outweighs the green.
 */
const JUDGED: ReadonlySet<RequestSection> = new Set(['schema', 'scripts']);

/**
 * What a section tells from the strip without being opened: that it holds something, as a
 * quiet green dot. Whether what was typed is on the file yet is the tab of the request's to
 * say — the draft is of the whole item, and never of one section. Settings say nothing about
 * content: they always have a value. The schema says, besides, whether the body
 * breaks it, and the scripts whether one of them stopped: then the dot is the broken one. A
 * schema the body could not be wholly set against has no dot at all.
 */
export function marksOf(
    request: SendableItem,
    section: RequestSection,
    verdict?: SectionVerdict,
): SectionMarks {
    const holds = kindFill(request, section);

    if (holds === undefined) {
        return {};
    }

    if (!JUDGED.has(section)) {
        return { filled: holds(request) };
    }

    return { broken: verdict === 'broken', filled: holds(request) && verdict === undefined };
}
