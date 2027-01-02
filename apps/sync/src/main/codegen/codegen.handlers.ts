import { commandRequestOf } from '@mandor/codegen';
import { activeRepo, type HandlerIpc } from '@mandor/host';
import {
    CHANNELS,
    codegenFromCurlRequestSchema,
    codegenSnippetRequestSchema,
    failure,
    success,
    type CodegenSnippet,
    type Result,
} from '@mandor/ipc';
import { codeOfRequest, type ReadSecretValue, type ScriptVariables } from '@mandor/runner';
import type { CommandParse } from '@mandor/schema';

export type CodegenHandlerDeps = {
    readSecret: ReadSecretValue;
    /** What scripts set: the code of a request says what a send of it would. */
    scriptVariables: Pick<ScriptVariables, 'values'>;
};

function fromCurl(raw: unknown): Result<CommandParse> {
    const input = codegenFromCurlRequestSchema.safeParse(raw);

    return input.success
        ? success(commandRequestOf(input.data.text))
        : failure('bad-request', input.error.message);
}

async function snippet(deps: CodegenHandlerDeps, raw: unknown): Promise<Result<CodegenSnippet>> {
    const input = codegenSnippetRequestSchema.safeParse(raw);

    if (!input.success) {
        return failure('bad-request', input.error.message);
    }

    const repo = activeRepo();

    if (!repo.ok) {
        return repo;
    }

    const place = { root: repo.value.root, repo: repo.value.id, readSecret: deps.readSecret };

    return codeOfRequest(place, input.data, deps.scriptVariables);
}

/**
 * The two channels of the code of a request: a curl or grpcurl command read into a request, and a request
 * written as code in the language the user picks. Neither sends anything or writes to disk; the
 * snippet leaves redacted, and the wrapping of the channel redacts what leaves once more.
 */
export function registerCodegenHandlers(ipc: HandlerIpc, deps: CodegenHandlerDeps): () => void {
    ipc.handle(CHANNELS.codegenFromCurl, (_event, raw) => Promise.resolve(fromCurl(raw)));
    ipc.handle(CHANNELS.codegenSnippet, (_event, raw) => snippet(deps, raw));

    return () => {
        ipc.removeHandler(CHANNELS.codegenFromCurl);
        ipc.removeHandler(CHANNELS.codegenSnippet);
    };
}
