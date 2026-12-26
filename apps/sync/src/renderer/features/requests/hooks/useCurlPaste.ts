import { REQUEST_ITEM_KIND, type SendableItem, type SendableOf } from '@mandor/schema';
import { fireAndForget, useKeepTab } from '@mandor/shell';
import { useRememberedRef, type PasteAround } from '@mandor/ui';
import { useCallback } from 'react';

import { applyCurl } from '../lib/apply-curl.js';
import { looksLikeCurl } from '../lib/looks-like-curl.js';
import { editRequest } from '../lib/pending-request-write.js';
import { splitBarUrl } from '../lib/split-bar-url.js';
import { withPathRows } from '../lib/with-path-rows.js';
import { requestsStore } from '../requests-store.js';
import { useCurlReader } from './useCurlReader.js';

type HttpRequest = SendableOf<'request'>;

/** What a paste replaced, and the request exactly as it left it: what a step back needs. */
type Pasted = { before: HttpRequest; left: string; resource: string };

type CurlPaste = {
    /** Sees a paste into the url; `true` means it was a curl command and the field keeps out. */
    paste: (text: string, around: PasteAround) => boolean;
    /** Gives back the request the last paste replaced, while nothing else was changed in it. */
    undo: () => boolean;
};

/**
 * Takes a curl command pasted into the url and fills the request with it. Anything else is left
 * to the field. A command that cannot be read goes into the url as the text it is, so nothing
 * pasted is lost. Either way one step back, asked right after, returns the whole request.
 */
export function useCurlPaste(resource: string): CurlPaste {
    const keep = useKeepTab();
    const { read, tell } = useCurlReader();
    const pastedRef = useRememberedRef<Pasted | null>('curl-paste', null);

    /** Puts in the request what the paste makes of it, remembering what was there. */
    const replace = useCallback(
        (next: (current: HttpRequest) => SendableItem) => {
            const before = requestsStore.getState().requests[resource];

            if (!isHttp(before)) {
                return;
            }

            const filled = next(before);

            keep();
            editRequest(resource, filled);
            pastedRef.current = { before, left: JSON.stringify(filled), resource };
        },
        [keep, pastedRef, resource],
    );

    const paste = useCallback(
        (text: string, { head, tail }: PasteAround) => {
            // A curl command says how an HTTP request goes out: a GraphQL one takes it as text.
            if (!looksLikeCurl(text) || !isHttp(requestsStore.getState().requests[resource])) {
                return false;
            }

            fireAndForget(
                read(text).then((reading) => {
                    if ('refused' in reading) {
                        const line = `${head}${inOneLine(text)}${tail}`;

                        replace((current) => withUrl(resource, current, line));

                        return;
                    }

                    replace((current) => {
                        tell(current.name, reading.parsed);

                        return applyCurl(current, reading.parsed.request);
                    });
                }),
            );

            return true;
        },
        [read, replace, resource, tell],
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

/** An item of HTTP: the only kind a curl command describes. */
function isHttp(item: SendableItem | undefined): item is HttpRequest {
    return item?.kind === REQUEST_ITEM_KIND;
}

/** The text as the line of the url holds it: its breaks become spaces. */
function inOneLine(text: string): string {
    return text.trim().replaceAll(/\s*[\r\n]+\s*/g, ' ');
}

/** The request with that line written in its url, the way typing it there would leave it. */
function withUrl(resource: string, current: HttpRequest, line: string): HttpRequest {
    const changes = splitBarUrl(resource, line, current.query);

    return { ...current, ...withPathRows(current, changes) };
}
