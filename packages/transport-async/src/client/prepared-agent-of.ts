import { Agent as HttpAgent, type ClientRequest } from 'node:http';
import { Agent as HttpsAgent } from 'node:https';

import { loopbackLookup } from './loopback-lookup.js';

type AddRequest = (request: ClientRequest, options: unknown) => void;

/**
 * What a server may open with in headers, in every dial. Node admits 16 KB on its own, which a
 * handful of cookies already passes, and the socket then never opens.
 */
export const MAX_HEADER_BYTES = 256 * 1024;

/** The agent given (a proxy), or a fresh one for the scheme; either way it admits the headers. */
export function baseAgentOf(secure: boolean, agent: HttpAgent | undefined): HttpAgent {
    return preparedAgentOf(agent ?? directAgentOf(secure), admitHeaders);
}

/** An agent that reaches the server itself, so the names of this machine are its to resolve. */
function directAgentOf(secure: boolean): HttpAgent {
    const options = { lookup: loopbackLookup };

    return secure ? new HttpsAgent(options) : new HttpAgent(options);
}

/** The request carries the cap its answer is read with, set before its socket is given to it. */
function admitHeaders(request: ClientRequest): void {
    Reflect.set(request, 'maxHeaderSize', MAX_HEADER_BYTES);
}

/** The same agent, with each request readied before it goes out. Its sockets stay where they were. */
export function preparedAgentOf(
    agent: HttpAgent,
    prepare: (request: ClientRequest) => void,
): HttpAgent {
    const addRequest = (Reflect.get(agent, 'addRequest') as AddRequest).bind(agent);

    return Object.create(agent, {
        addRequest: {
            value: (request: ClientRequest, options: unknown) => {
                prepare(request);
                addRequest(request, options);
            },
        },
    }) as HttpAgent;
}
