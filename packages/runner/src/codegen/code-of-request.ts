import { snippetOf, type SnippetRequest } from '@mandor/codegen';
import { type CodegenSnippet, type CodegenSnippetRequest, type Result, success } from '@mandor/ipc';
import { httpSendOf } from '@mandor/schema';

import type { EnvironmentPlace } from '../environment/environment-scope.js';
import { failureOfSend } from '../request/failure-of-send.js';
import { questionGuard } from '../request/question-guard.js';
import { resolvedRequestOf } from '../request/resolve-request.js';
import type { ScriptVariables } from '../script/script-variables.js';
import { redactMessage } from '../secret/redact-message.js';
import { chosenNamesOf } from './chosen-names.js';
import { hiddenStandIns, leftUnfilled, standingIn, type Stand } from './short-secret-stand-ins.js';
import { snippetRequestOf } from './snippet-request-of.js';

/** A snippet sends nothing, so no error of it is the transport's. */
function notSent(): undefined {
    return undefined;
}

async function written(
    place: EnvironmentPlace,
    input: CodegenSnippetRequest,
    set: Pick<ScriptVariables, 'values'>,
    stand: Stand,
): Promise<Result<CodegenSnippet>> {
    const http = { ...input, request: httpSendOf(input.request) };
    const resolved = await resolvedRequestOf(place, http, {
        signal: new AbortController().signal,
        tokens: 'placeholder',
        guard: standingIn(await questionGuard(set, place, http), stand),
    });

    if (!resolved.ok) {
        return resolved;
    }

    const names = await chosenNamesOf(place.root, input, resolved.value);
    const { request, ...leftOut } = snippetRequestOf(resolved.value, names);
    // Before writing: a writer may encode the url, and a secret already encoded no longer matches.
    // Only what was marked secret is hidden; a value written by hand leaves as it was written.
    const safe = redactMessage(request) as SnippetRequest;

    return success({ code: snippetOf(safe, input.target, resolved.value.settings), ...leftOut });
}

/** One writing of the code, what it throws answered as its refusal. */
async function attempted(
    place: EnvironmentPlace,
    input: CodegenSnippetRequest,
    set: Pick<ScriptVariables, 'values'>,
    stand: Stand,
): Promise<Result<CodegenSnippet>> {
    try {
        return await written(place, input, set, stand);
    } catch (error) {
        return failureOfSend(error, notSent, { writes: false });
    }
}

/**
 * The code that sends a request, resolved as a send would resolve it, with what scripts set
 * before. No token is asked for, and a value marked secret never comes out, however short. Where
 * what stands for a short one does not fit, as in a part of an IP address, it stays `{{name}}`.
 */
export async function codeOfRequest(
    place: EnvironmentPlace,
    input: CodegenSnippetRequest,
    set: Pick<ScriptVariables, 'values'>,
): Promise<Result<CodegenSnippet>> {
    const { stand, hide } = hiddenStandIns();
    const stoodIn = await attempted(place, input, set, stand);

    if (!stoodIn.ok) {
        return attempted(place, input, set, leftUnfilled);
    }

    return success({ ...stoodIn.value, code: hide(stoodIn.value.code) });
}
