import { status as Status } from '@grpc/grpc-js';

import { whyNotOpened } from '../wire/inflate-frame.js';

import type { Ending, FinalStatus } from './ending.js';

type Rule = (ending: Ending) => FinalStatus | undefined;

/** First match wins. */
const RULES: readonly Rule[] = [unopened];

/**
 * What arrived and is not gRPC. The library ends such a call with no code.
 */
export function wireFaultOf(ending: Ending): FinalStatus | undefined {
    return RULES.map((rule) => rule(ending)).find((fault) => fault !== undefined);
}

/** A message the library cannot open ends the call with no code at all. */
function unopened({ status, record }: Ending): FinalStatus | undefined {
    if (Number.isInteger(status.code)) {
        return undefined;
    }

    const message = `A message could not be opened: ${whyNotOpened(record.encoding)}`;

    return { code: Status.INTERNAL, message };
}
