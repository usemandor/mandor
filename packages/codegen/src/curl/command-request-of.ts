import type { CommandParse } from '@mandor/schema';

import { grpcurlRequestOf } from '../grpcurl/grpcurl-request-of.js';
import { CurlParseError } from './curl-parse-error.js';
import { curlRequestOf, invalidOf } from './curl-request-of.js';
import { pastedCommand } from './pasted-command.js';

const RUNS_GRPCURL = /^grpcurl/i;

/**
 * The request a pasted command describes, a curl or a grpcurl, and what it said that the request
 * could not keep. Never throws: a command that cannot be read is a result that says why.
 */
export function commandRequestOf(text: string): CommandParse {
    if (!RUNS_GRPCURL.test(pastedCommand(text))) {
        return curlRequestOf(text);
    }

    try {
        return grpcurlRequestOf(text);
    } catch (error) {
        if (!(error instanceof CurlParseError)) {
            throw error;
        }

        return invalidOf(error);
    }
}
