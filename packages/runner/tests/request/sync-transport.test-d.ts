import {
    assertUsableTls,
    cutResponseOf,
    headersOnWire,
    sendReasonOf,
    sendRequest,
    tlsOptionsOf,
    withCookieHeader,
} from '@mandor/transport-sync';
import { expectTypeOf } from 'vitest';

import type { SyncTransport } from '../../src/request/sync-transport.js';

/** The transport Request hands runner is the one transport-sync exports, nothing narrower. */
expectTypeOf({
    sendRequest,
    withCookieHeader,
    headersOnWire,
    sendReasonOf,
    cutResponseOf,
    assertUsableTls,
    tlsOptionsOf,
}).toEqualTypeOf<SyncTransport>();
