import type { ItemOrigin } from '@mandor/schema';

import type { InteropSharedResponse } from '../ir/interop-document.js';
import { fingerprintOf } from '../plan/fingerprint-of.js';
import type { ImportResource } from './import-resource.js';

/** What of a shared response its file keeps, whoever brings it. */
type Said = Partial<Omit<InteropSharedResponse, 'name'>>;

const SAID_KEYS = [
    'status',
    'contentType',
    'body',
    'description',
    'responseDescription',
    'headers',
    'cookies',
    'schema',
] as const;

function isSaid(value: unknown): boolean {
    return value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0);
}

/** What a shared response says, as its file keeps it: one with no status answers 200. */
export function responseSaidOf(response: Said | Record<string, unknown>): Record<string, unknown> {
    const held: Record<string, unknown> = response;
    const status = isSaid(held['status']) ? held['status'] : '200';
    const answer: Record<string, unknown> = { ...held, status };

    return Object.fromEntries(
        SAID_KEYS.filter((key) => isSaid(answer[key])).map((key) => [key, answer[key]]),
    );
}

/** The hash an import claims a shared response with: a rename or a move leaves it as it was. */
export function responseFingerprint(response: Said | Record<string, unknown>): string {
    return fingerprintOf(responseSaidOf(response));
}

/** A shared response as the resource an import brings: filed by its name, hashed by what it says. */
export function responseResourceOf(
    response: InteropSharedResponse & { folder?: readonly string[] | undefined },
    from: Pick<ItemOrigin, 'kind' | 'sourceId'>,
): ImportResource {
    const { name, folder } = response;

    return {
        place: 'response',
        itemKind: null,
        route: name,
        name,
        fields: { ...responseSaidOf(response), ...(folder !== undefined && { folder }) },
        origin: { ...from, key: name, fingerprint: responseFingerprint(response) },
        degradations: [],
    };
}
