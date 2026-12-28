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
import { snippetRequestOf } from './snippet-request-of.js';

/** A snippet sends nothing, so no error of it is the transport's. */
function notSent(): undefined {
    return undefined;
}

async function written(
    place: EnvironmentPlace,
    input: CodegenSnippetRequest,
    set: Pick<ScriptVariables, 'values'>,
): Promise<Result<CodegenSnippet>> {
    const http = { ...input, request: httpSendOf(input.request) };
    const resolved = await resolvedRequestOf(place, http, {
        signal: new AbortController().signal,
        tokens: 'placeholder',
        guard: await questionGuard(set, place, http),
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

/**
 * The code of a request as a send of it would put it, sending nothing: the one rule for auth,
 * variables and secrets that the dialog of the app and `mandor curl` share. No token is asked
 * for, and a value marked secret never comes out.
 */
export async function codeOfRequest(
    place: EnvironmentPlace,
    input: CodegenSnippetRequest,
    set: Pick<ScriptVariables, 'values'>,
): Promise<Result<CodegenSnippet>> {
    try {
        return await written(place, input, set);
    } catch (error) {
        // The same refusals a send gives for the same request, from the same function.
        return failureOfSend(error, notSent, { writes: false });
    }
}
