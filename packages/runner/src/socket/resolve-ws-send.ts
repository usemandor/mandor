import type { EnvironmentPlace } from '../environment/environment-scope.js';
import type { WsSendRequest } from '@mandor/ipc';
import { binaryBytesOf, type BinaryEncoding, itemParentOf } from '@mandor/schema';
import {
    compileSchema,
    loadSchemaChecker,
    type NamedSchemas,
    validateValue,
} from '@mandor/validate';
import { resolveText, type VariableScope } from '@mandor/vars';

import { calledModels } from '../named-model/called-models.js';
import { judgedSchema } from '../named-model/judged-schema.js';
import {
    causesOf,
    reachedCause,
    type WithheldCause,
    type WithheldCauses,
} from '../request/withheld-causes.js';
import { PayloadUnreadableError } from './payload-unreadable-error.js';
import type { SecretsOff } from './handshake-causes.js';
import type { SocketSendRequest } from './socket-requests.js';
import { socketDeliveryOf } from './socket-delivery.js';
import { type SetByScripts, socketScope } from './socket-scope.js';

/** What a frame takes of the socket it rides: the environment it opened with, and its secrets. */
export type SentThrough = {
    environmentId: string | null;
    secretsOff: SecretsOff;
    /** Why it lives with them off, when whoever opened it knows. */
    offCause?: WithheldCause | undefined;
};

/** The secret names a socket with its secrets off left as `{{name}}`; absent when none. */
export type Withheld = { withheld?: string[]; withheldCauses?: WithheldCauses };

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
): Promise<SocketSendRequest & Withheld> {
    const { scope, resolve, withheld } = await frameScope(place, input, socket, scriptValues);
    const message = resolve(input.template);
    const data = wireOf(message, input.binary);
    // Only a payload that says its own text can be read against the schema of its item.
    const written = (input.binary ?? 'text') === 'text';

    // The mark of the frame is the checker's answer, so the frame waits for it the first time.
    await loadSchemaChecker();

    const models = await calledModels(place.root, input.workspaceId, [input.schema]);

    return {
        connectionId: input.connectionId,
        data,
        origin: input.origin ?? undefined,
        ...addressedOf(input, resolve),
        expectAck: awaitedOf(input),
        ...(input.asJson === true ? { json: true } : {}),
        ...(written ? schemaMarkOf(input.schema, message, models) : {}),
        ...withheldIn(withheld, heldBy(place, scope, socket)),
    };
}

/** What a frame resolves in, and what resolving leaves as written. */
export async function frameScope(
    place: EnvironmentPlace,
    { itemPath, workspaceId }: Pick<WsSendRequest, 'itemPath' | 'workspaceId'>,
    { environmentId, secretsOff }: SentThrough,
    scriptValues?: SetByScripts,
): Promise<{ scope: VariableScope; resolve: Resolve; withheld: Set<string> }> {
    const at = { workspaceId, environmentId, parentPath: itemParentOf(itemPath) };
    const scope = await socketScope(place, at, scriptValues);
    const withheld = new Set<string>();

    return { scope, resolve: resolverOf(scope, secretsOff, withheld), withheld };
}

/**
 * Where a frame goes. A publish names its topic with a template, and says how to deliver it; the
 * event of another transport travels as written.
 */
function addressedOf(
    { delivery, event, literalEvent }: WsSendRequest,
    resolve: Resolve,
): Pick<SocketSendRequest, 'delivery' | 'event'> {
    if (delivery === undefined) {
        return { event };
    }

    return {
        event: event === undefined || literalEvent === true ? event : resolve(event),
        delivery: socketDeliveryOf(delivery, resolve),
    };
}

/** How long a broker is waited for when the caller named no wait. */
const CONFIRMATION_WAIT_MS = 30_000;

/**
 * The wait for an answer. A publish above QoS 0 is always waited for: the broker confirms it, and
 * what it says of the message is only known by waiting.
 */
function awaitedOf({ delivery, expectAck }: WsSendRequest): SocketSendRequest['expectAck'] {
    const confirmed = (delivery?.qos ?? 0) > 0;

    return expectAck ?? (confirmed ? { timeoutMs: CONFIRMATION_WAIT_MS } : undefined);
}

/** Why a frame of this socket left a name as written. */
export function heldBy(
    place: EnvironmentPlace,
    scope: VariableScope,
    { offCause: off }: SentThrough,
): (name: string) => WithheldCause {
    if (off !== undefined) {
        return () => off;
    }

    return reachedCause({ scope, asked: Object.keys(place.asked ?? {}) });
}

/**
 * How text resolves for a socket: with its secrets as it lives with them. The names it leaves as
 * written go to `withheld`.
 */
export function resolverOf(
    scope: VariableScope,
    secretsOff: SecretsOff,
    withheld: Set<string>,
): Resolve {
    const options = secretsOff === null ? {} : ({ secrets: 'off' } as const);

    return (text) => {
        const resolved = resolveText(text, scope, options);

        for (const name of resolved.withheld ?? []) {
            withheld.add(name);
        }

        return resolved.text;
    };
}

/** The names a socket left as written, as its request says them: no key when there is none. */
export function withheldIn(
    names: ReadonlySet<string>,
    causeOf: (name: string) => WithheldCause,
): Withheld {
    if (names.size === 0) {
        return {};
    }

    return { withheld: [...names], withheldCauses: causesOf([...names], causeOf) };
}

/** The text of the frame, or the bytes it says when the message is binary. */
function wireOf(message: string, binary: BinaryEncoding | undefined): string | Uint8Array {
    if (binary === undefined) {
        return message;
    }

    const bytes = binaryBytesOf(message, binary);

    if (bytes === null) {
        throw new PayloadUnreadableError(binary);
    }

    return bytes;
}

/** What the frame carries of its schema: that it broke it, or that nothing checked it. */
type SchemaMark = { schemaUnmet?: true; schemaUnchecked?: true };

/**
 * The frame as it truly leaves —every value resolved, secrets included— against the schema its
 * item promised. A body that cannot be read as JSON, and a schema that cannot be read as one,
 * mark nothing: the renderer already said its part while the payload was typed. A frame the
 * checker could not judge says so, instead of passing for one that meets its schema.
 */
function schemaMarkOf(schema: string | undefined, text: string, models: NamedSchemas): SchemaMark {
    if (schema === undefined || schema.trim() === '') {
        return {};
    }

    let value: unknown;

    try {
        value = JSON.parse(text);
    } catch {
        return {};
    }

    const judged = judgedSchema(schema, models);
    const compiled = compileSchema(judged.text);

    if (!compiled.ok) {
        return {};
    }

    const issues = validateValue(compiled.schema, value);

    if (issues !== null && issues.length > 0) {
        return { schemaUnmet: true };
    }

    return issues === null || judged.skipped !== undefined ? { schemaUnchecked: true } : {};
}
