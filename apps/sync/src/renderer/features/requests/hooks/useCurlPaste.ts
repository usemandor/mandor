import { useMessages } from '@mandor/i18n';
import {
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    REQUEST_ITEM_KIND,
    type SendableItem,
    type SendableKind,
} from '@mandor/schema';
import { fireAndForget, shellStore, useKeepTab } from '@mandor/shell';
import { useRememberedRef, type PasteAround } from '@mandor/ui';
import { useCallback } from 'react';

import { commandFillOf, type CommandFill, type ReadCommand } from '../lib/command-fill.js';
import { looksLikeCommand, looksLikeGrpcurl } from '../lib/looks-like-curl.js';
import { REQUEST_KIND_WORD } from '../lib/loose-resource.js';
import { openLooseRequest } from '../lib/open-loose-request.js';
import { editRequest } from '../lib/pending-request-write.js';
import { splitBarUrl } from '../lib/split-bar-url.js';
import { withPathRows } from '../lib/with-path-rows.js';
import { requestsStore } from '../requests-store.js';
import { useCurlReader } from './useCurlReader.js';

/** The pastes each kind of request reads as a command; any other is text of its url. */
const READS: Record<SendableKind, (text: string) => boolean> = {
    // A gRPC call is another kind of request: it opens beside the one of HTTP.
    [REQUEST_ITEM_KIND]: looksLikeCommand,
    [GRPC_REQUEST_ITEM_KIND]: looksLikeGrpcurl,
    [GRAPHQL_REQUEST_ITEM_KIND]: () => false,
};

/** What a paste replaced, and the request exactly as it left it: what a step back needs. */
type Pasted = { before: SendableItem; left: string; resource: string };

type CurlPaste = {
    /** Sees a paste into the url; `true` means it was a command and the field keeps out. */
    paste: (text: string, around: PasteAround) => boolean;
    /** Gives back the request the last paste replaced, while nothing else was changed in it. */
    undo: () => boolean;
};

/**
 * Takes a curl or grpcurl command pasted into the url and fills the request with it; one of
 * another kind of request opens as its own, saved nowhere. Anything else is left to the field.
 * A command that cannot be read goes into the url as the text it is, so nothing pasted is lost.
 * Either way one step back, asked right after, returns the whole request.
 */
export function useCurlPaste(resource: string): CurlPaste {
    const keep = useKeepTab();
    const { read, tell } = useCurlReader();
    const labels = useMessages('requests');
    const pastedRef = useRememberedRef<Pasted | null>('curl-paste', null);

    /** Puts in the request what the paste makes of it, remembering what was there. */
    const replace = useCallback(
        (next: (current: SendableItem) => SendableItem) => {
            const before = requestsStore.getState().requests[resource];

            if (before === undefined) {
                return;
            }

            const filled = next(before);

            keep();
            editRequest(resource, filled);
            pastedRef.current = { before, left: JSON.stringify(filled), resource };
        },
        [keep, pastedRef, resource],
    );

    /** The command in the request it came to, or in one of its own when it is another kind. */
    const place = useCallback(
        (reading: ReadCommand, fill: CommandFill) => {
            function filled(current: SendableItem): SendableItem {
                tell(current.name, reading);

                return fill.apply(current);
            }

            if (requestsStore.getState().requests[resource]?.kind === fill.kind) {
                replace(filled);

                return;
            }

            const word = labels(REQUEST_KIND_WORD[fill.kind]);

            openLooseRequest(shellStore.getState().activeGroupId, fill.kind, word, filled);
        },
        [labels, replace, resource, tell],
    );

    const paste = useCallback(
        (text: string, { head, tail }: PasteAround) => {
            const kind = requestsStore.getState().requests[resource]?.kind;

            if (kind === undefined || !READS[kind](text)) {
                return false;
            }

            fireAndForget(
                read(text).then((reading) => {
                    if ('refused' in reading) {
                        const line = `${head}${inOneLine(text)}${tail}`;

                        replace((current) => withUrl(resource, current, line));

                        return;
                    }

                    place(reading.parsed, commandFillOf(reading.parsed));
                }),
            );

            return true;
        },
        [place, read, replace, resource],
    );

    const undo = useCallback(() => {
        const last = pastedRef.current;
        const current = requestsStore.getState().requests[resource];

        if (last?.resource !== resource || JSON.stringify(current) !== last.left) {
            return false;
        }

        pastedRef.current = null;
        editRequest(resource, last.before);

        return true;
    }, [pastedRef, resource]);

    return { paste, undo };
}

/** The text as the line of the url holds it: its breaks become spaces. */
function inOneLine(text: string): string {
    return text.trim().replaceAll(/\s*[\r\n]+\s*/g, ' ');
}

/** The request with that line written in its url, the way typing it there would leave it. */
function withUrl(resource: string, current: SendableItem, line: string): SendableItem {
    const changes = splitBarUrl(resource, line, current.query);

    return { ...current, ...withPathRows(current, changes) };
}
