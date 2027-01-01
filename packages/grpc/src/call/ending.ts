import type { StatusObject } from '@grpc/grpc-js';

import type { Contract } from '../contract/contract.js';
import type { WireRecord } from '../wire/wire-record.js';

/** The status a call is told to have ended with. */
export type FinalStatus = { code: number; message: string };

/** What is known of a call once the library gives its status. */
export type Ending = {
    status: StatusObject;
    record: WireRecord;
    contract: Contract;
    /** Host and port of the proxy the call went through. */
    proxy: string | undefined;
    /** The person cancelled. */
    cancelled: boolean;
    /** The time to connect ran out, in milliseconds. */
    timedOutAfter: number | undefined;
    /** When the call had to be over, and when its status came. */
    deadline: number | undefined;
    endedAt: number;
};
