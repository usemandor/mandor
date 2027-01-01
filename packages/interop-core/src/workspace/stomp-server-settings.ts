import type { Connection, StompOptions } from '@mandor/schema';

import type { InteropServer } from '../ir/interop-document.js';

type Said = Pick<InteropServer, 'protocolVersion'>;

/** A negotiated version is said by saying none. */
const SAID: Record<NonNullable<StompOptions['version']>, Said> = {
    negotiate: {},
    '1.2': { protocolVersion: '1.2' },
    '1.1': { protocolVersion: '1.1' },
    '1.0': { protocolVersion: '1.0' },
};

/**
 * What a STOMP server of a document says of its connection in the words of the format: the version
 * of the protocol, when one is asked for. Its binding has no fields.
 */
export function stompServerOf({ stomp }: Pick<Connection, 'stomp'>): Said {
    return SAID[stomp?.version ?? 'negotiate'];
}
