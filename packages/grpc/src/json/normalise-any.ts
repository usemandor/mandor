import { Type } from 'protobufjs';

import { MessageError } from './message-error.js';
import { requireObject } from './require-object.js';
import { isSpecialJson } from './well-known.js';

type Normalise = (type: Type, value: unknown, path: readonly string[]) => unknown;

/** Checks an `Any`: the library drops its members without a word when `@type` is missing. */
export function normaliseAny(
    any: Type,
    value: unknown,
    path: readonly string[],
    normalise: Normalise,
): unknown {
    const object = requireObject(value, path);

    if (Object.keys(object).length === 0) {
        return {};
    }

    const url = object['@type'];

    if (typeof url !== 'string' || url === '') {
        throw new MessageError(path, 'needs "@type" to say which message it holds');
    }

    const inner = any.root.lookup(url.slice(url.lastIndexOf('/') + 1));

    if (!(inner instanceof Type)) {
        const reason = `the contract has no message "${url}"`;

        throw new MessageError([...path, '.@type'], reason);
    }

    const members = Object.entries(object).filter(([key]) => key !== '@type');

    if (!isSpecialJson(inner.fullName)) {
        const rest = normalise(inner, Object.fromEntries(members), path);

        return { '@type': url, ...(rest as object) };
    }

    const extra = members.find(([key]) => key !== 'value');

    if (extra !== undefined) {
        throw new MessageError([...path, `.${extra[0]}`], 'only "@type" and "value" go here');
    }

    return { '@type': url, value: normalise(inner, object['value'], [...path, '.value']) };
}
