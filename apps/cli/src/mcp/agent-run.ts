import {
    type CollectionRun,
    type CollectionRunDeps,
    type LiveAnswer,
    type RequestAnswer,
    runCollection,
    type SendObserver,
    type TagFilter,
    type TokenStore,
} from '@mandor/runner';
import { z } from 'zod';

import { runDeps } from '../run/run-deps.js';
import { runEnvironment } from '../run/run-environment.js';
import { runValues } from '../run/run-values.js';
import { type HostHint, hostHint, TOOL_WORDS } from '../run/unresolved-host.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import type { NodePlace } from './node-place.js';
import type { TellRun } from './run-progress.js';

/** What an agent asks a run for: a place, what it resolves against and which requests go. */
export const RUN_INPUT = toolArguments({
    id: z.string().describe('The id of a collection, folder or request, as list_items gives it.'),
    environment: z
        .string()
        .optional()
        .describe('The environment, by its name or its id. Absent takes the default one.'),
    variables: z
        .record(z.string(), z.string())
        .optional()
        .describe(
            'Values for this send only, above the environment. A name the environment marks secret stays secret, and a destination these values move gets no secret and no token.',
        ),
    tags: z.array(z.string()).optional().describe('Runs only the requests with one of these tags.'),
    excludeTags: z.array(z.string()).optional().describe('Leaves out requests with these tags.'),
    bail: z.boolean().optional().describe('Stops at the first request that does not pass.'),
    strict: z
        .boolean()
        .optional()
        .describe(
            'Fails a request no test checked when it answers 400 or more, a gRPC status other than OK, or errors of GraphQL, and any request, with tests or not, whose answer differs from its example, in body or Content-Type (`contract`), could not be judged against its schema (`contract-unchecked`), has a status with no example, on a request with examples of its own and a schema in some response of it (`contract-undocumented`), or is a 2xx to a body its bodySchema refuses (`contract-sent-body`). Absent, only a failed test or an error fails a request.',
        ),
});

export type RunInput = z.infer<typeof RUN_INPUT>;

/**
 * What a tool keeps of each answer as the run goes, in order: the answer of a run of many
 * requests is let go as soon as it is told, or every body of the run would wait in memory.
 */
export type Keep = (answer: RequestAnswer) => void;

/** Who is told as a run goes: of each request, and of what each send really put on the wire. */
export type Watching = {
    tell?: TellRun | undefined;
    watch?: SendObserver | undefined;
    /** Hears the answer of events of one send. */
    live?: LiveAnswer | undefined;
};

/**
 * The server as its sends see it: beside what it was started with, the tokens of OAuth2 it holds
 * for as long as it serves, so the calls of one agent ask the endpoint once and not each time.
 */
export type ExecuteContext = McpContext & { tokens: TokenStore };

/** The deps of `mandor run`, but scripts run only if the person allowed them; else they are told. */
export function executeDeps(
    context: ExecuteContext,
    host: HostHint,
    keep: Keep,
    { tell, watch, live }: Watching = {},
): CollectionRunDeps {
    const allowed = context.allow.scripts;
    const deps = runDeps(context.io, {
        onEvent: (event) => {
            tell?.(event);

            if (event.kind === 'finished') {
                keep(event);
            }
        },
        interrupt: () => undefined,
        caPaths: [],
        host,
    });

    return {
        ...deps,
        afterSend: watch,
        live,
        oauth: { store: context.tokens },
        scripts: { ...deps.scripts, approvals: { isApproved: () => Promise.resolve(allowed) } },
    };
}

function tagsOf({ tags = [], excludeTags = [] }: RunInput): TagFilter | undefined {
    return tags.length === 0 && excludeTags.length === 0
        ? undefined
        : { include: tags, exclude: excludeTags };
}

/**
 * Sends what a place names, as `mandor run` does. The process environment is read only when the
 * person allowed it: without it a secret has no value, and `{{name}}` goes as written.
 */
export async function agentRun(
    context: ExecuteContext,
    { place, input, ...watching }: { place: NodePlace; input: RunInput } & Watching,
    keep: Keep,
    signal: AbortSignal,
): Promise<CollectionRun> {
    const { found, path } = place;
    const resolved = await runEnvironment(found, input.environment ?? null);
    const { chosen, environment } = resolved;
    const env = context.allow.secretsEnv ? context.io.env : {};
    const values = await runValues({ found, environment, vars: [], env, agent: input.variables });
    const result = await runCollection(
        executeDeps(context, hostHint(resolved, TOOL_WORDS), keep, watching),
        {
            root: found.repo.root,
            repo: found.repo.id,
            readSecret: values.readSecret,
            handed: values.handed,
            files: { advice: 'Ask the person to choose it in the app' },
        },
        {
            workspaceId: found.workspace.id,
            path,
            environmentId: chosen,
            variables: values.variables,
            tags: tagsOf(input),
            bail: input.bail,
            strict: input.strict,
            contract: true,
        },
        AbortSignal.any([context.io.signal, signal]),
    );

    if (!result.ok) {
        throw new Error(result.error.message);
    }

    return result.value;
}
