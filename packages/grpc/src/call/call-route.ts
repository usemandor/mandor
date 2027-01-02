import type { ClientDuplexStream } from '@grpc/grpc-js';

import type { Patience } from '../channel/explain-reset.js';
import type { StreamRequest } from '../network/grpc-link.js';
import type { DialRecord } from '../wire/dial-record.js';
import type { WireRecord } from '../wire/wire-record.js';

import type { CallEnd } from './call-report.js';

/** The way of one call to its server: a connection of its own, or a place on an open channel. */
export type CallRoute = {
    dial: DialRecord;
    /** Host and port of the proxy it goes through. */
    proxy: string | undefined;
    maxReceiveBytes: number;
    /** Time to get a connection; zero when there is one already. */
    connectTimeoutMs: number;
    /** Runs `go` once the call may go out, at once if it can; true when it has to wait. */
    enter: (go: () => void) => boolean;
    open: (record: WireRecord, request: StreamRequest) => ClientDuplexStream<Buffer, Buffer>;
    /** Looks further into an end that does not say why there was no connection. */
    explain: (end: CallEnd, patience: Patience) => Promise<CallEnd>;
    /** The call is over and needs its way no more. */
    leave: (record: WireRecord) => void;
    /** Cuts whatever connection is this call's alone. */
    cut: () => void;
};
