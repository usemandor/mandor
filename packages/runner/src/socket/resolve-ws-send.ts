import type { EnvironmentPlace } from '../environment/environment-scope.js';
import type { WsSendRequest } from '@mandor/ipc';
import { itemParentOf } from '@mandor/schema';
import { compileSchema, loadSchemaChecker, validateValue } from '@mandor/validate';
import { resolveText, type VariableScope } from '@mandor/vars';

import type { SecretsOff } from './resolve-ws-open.js';
import type { SocketSendRequest } from './socket-requests.js';
import { type SetByScripts, socketScope } from './socket-scope.js';

/** What a frame takes of the socket it rides: the environment it opened with, and its secrets. */
export type SentThrough = { environmentId: string | null; secretsOff: SecretsOff };

/** A socket that lives with its secrets off resolves every frame with them off. */
type Resolve = (text: string) => string;

/**
 * The frame the port puts on the wire, built here and only here. The renderer hands over the
 * template and where it belongs, never resolved text: a value of the environment is a string
 * in this process and in no other, which is what keeps a secret out of the window.
 *
 * A name nobody defined stays as `{{name}}` in the frame. The interface warned about it before
 * asking for this, and sending something incomplete on purpose is a legitimate test.
 *
 * A socket a script pointed elsewhere, or a Socket.IO a script shaped that may poll, lives with
 * its secrets off: every frame of it leaves `{{name}}` literal.
 */
export async function resolveWsSend(
    place: EnvironmentPlace,
    input: WsSendRequest,
    socket: SentThrough,
    scriptValues?: SetByScripts,
): Promise<SocketSendRequest> {
    const at = {
        workspaceId: input.workspaceId,
        environmentId: socket.environmentId,
        parentPath: itemParentOf(input.itemPath),
    };
    const resolve = resolverOf(await socketScope(place, at, scriptValues), socket.secretsOff);
    const message = resolve(input.template);

    // The mark of the frame is the checker's answer, so the frame waits for it the first time.
    await loadSchemaChecker();

    return {
        connectionId: input.connectionId,
        data: message,
        origin: input.origin ?? undefined,
        event: input.event,
        expectAck: input.expectAck,
        ...(input.asJson === true ? { json: true } : {}),
        ...(schemaUnmetOf(input.schema, message) ? { schemaUnmet: true } : {}),
    };
}

/** How text resolves for a socket: with its secrets as it lives with them. */
export function resolverOf(scope: VariableScope, secretsOff: SecretsOff): Resolve {
    const options = secretsOff === null ? {} : ({ secrets: 'off' } as const);

    return (text) => resolveText(text, scope, options).text;
}

/**
 * Whether the frame as it truly leaves —every value resolved, secrets included— breaks the
 * schema its item promised. A body that cannot be read as JSON, and a schema that cannot be
 * read as one, mark nothing: the renderer already said its part while the payload was typed.
 */
function schemaUnmetOf(schema: string | undefined, text: string): boolean {
    if (schema === undefined || schema.trim() === '') {
        return false;
    }

    let value: unknown;

    try {
        value = JSON.parse(text);
    } catch {
        return false;
    }

    const compiled = compileSchema(schema);

    if (!compiled.ok) {
        return false;
    }

    return validateValue(compiled.schema, value).length > 0;
}
