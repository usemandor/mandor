import { z } from 'zod';

import type { SendableKind } from './sendable-item.js';

/** The languages a request of HTTP can be copied as, in the order the dialog lists them. */
const HTTP_TARGETS = [
    'curl',
    'curl-cmd',
    'js-fetch',
    'node-axios',
    'python-requests',
    'go-native',
    'java-okhttp',
    'csharp-httpclient',
    'php-curl',
    'powershell-webrequest',
] as const;

/** Every language a request can be copied as. */
export const SNIPPET_TARGETS = [...HTTP_TARGETS, 'grpcurl'] as const;
export type SnippetTarget = (typeof SNIPPET_TARGETS)[number];

export const snippetTargetSchema = z.enum(SNIPPET_TARGETS);

type Targets = readonly [SnippetTarget, ...SnippetTarget[]];

/** What writes each kind of request: a gRPC call is no request of HTTP, and the reverse. */
const TARGETS_OF_KIND: Record<SendableKind, Targets> = {
    request: HTTP_TARGETS,
    graphql: HTTP_TARGETS,
    grpc: ['grpcurl'],
};

/** The languages a request of that kind can be copied as; the first is the one offered. */
export function snippetTargetsOf(kind: SendableKind): Targets {
    return TARGETS_OF_KIND[kind];
}
