import {
    cutResponseOf,
    headersOnWire,
    sendReasonOf,
    sendRequest,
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
}).toEqualTypeOf<SyncTransport>();
