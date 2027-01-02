import {
    connectionUrlSchema,
    urlMatchesTransport,
    type ConnectionTransport,
    type ItemOriginKind,
} from '@mandor/schema';

import { connectionClaimFingerprint } from '../resource/connection-claim-fingerprint.js';
import { degradation, type Degradation, type DegradationCode } from '../resource/degradation.js';
import type { ImportResource } from '../resource/import-resource.js';

/** Who the connection comes from and the id it takes on disk. */
export type ConnectionSource = { kind: ItemOriginKind; sourceId: string; route: string };

/** What a connection writes, the parts every transport has said by name. */
export type SocketFields = Record<string, unknown> & {
    name: string;
    url: string;
    transport: ConnectionTransport;
};

/** A url Mandor could not dial says so, because writing it would be refused. */
function urlProblems({ transport, url }: SocketFields, undialable: DegradationCode): Degradation[] {
    const dialable =
        connectionUrlSchema.safeParse(url).success && urlMatchesTransport(transport, url);

    return dialable ? [] : [degradation(undialable, { url })];
}

/** The connection of these fields as an import brings it, with what it could not carry whole. */
export function socketConnectionResource(
    fields: SocketFields,
    where: ConnectionSource,
    {
        degradations,
        undialable,
    }: { degradations: readonly Degradation[]; undialable: DegradationCode },
): ImportResource {
    return {
        place: 'connection',
        itemKind: null,
        route: where.route,
        name: fields.name,
        fields,
        origin: {
            kind: where.kind,
            sourceId: where.sourceId,
            fingerprint: connectionClaimFingerprint(fields.name, fields),
        },
        degradations: [...degradations, ...urlProblems(fields, undialable)],
    };
}
