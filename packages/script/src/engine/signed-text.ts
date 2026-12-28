/**
 * What a signature reads. A text is filled as a send fills it, by the same resolver over the same
 * levels, so what is signed is what goes out. Bytes the script made keep theirs, but for the
 * `{{name}}` of a secret. Both end as one string of bytes (latin1: a character for each byte). It
 * lives in the worker, outside QuickJS: nothing here is ever handed back to the script.
 */

import { isEscaped } from '@mandor/schema';
import { computeDynamicValues, isDynamicName, resolveText, type VariableScope } from '@mandor/vars';

// An escaped `\{{name}}` stays as written. No `\s`: in a string of bytes it takes half a letter.
const PLACEHOLDER = /\{\{([^ \t\r\n{}]+)\}\}/g;

export function bytesOfText(text: string): string {
    return Buffer.from(text, 'utf8').toString('latin1');
}

function textOfBytes(bytes: string): string {
    return Buffer.from(bytes, 'latin1').toString('utf8');
}

export type SigningText = {
    /** The levels of the send, strongest first; the built-in variables close them. */
    scope: VariableScope;
    /** The names no value of which may show: marked secret, or withheld from the script. */
    secretNames: ReadonlySet<string>;
    /** Whether main gave the secrets: without them none has a value here, whatever it has there. */
    given: boolean;
};

/** What main gave, if it did, and the names the snapshot withholds, ready to fill. */
export function signingText(
    levels: VariableScope | undefined,
    withheld: readonly string[],
): SigningText {
    const given = levels ?? [];
    const scope: VariableScope = [...given, { name: 'dynamic', values: computeDynamicValues() }];
    const marked = given.flatMap((level) => level.secret ?? []);

    return { scope, secretNames: new Set([...withheld, ...marked]), given: levels !== undefined };
}

/** `signing` with what the script itself set on top: main has the variables from before it ran. */
export function withSet(signing: SigningText, set: Readonly<Record<string, string>>): SigningText {
    return { ...signing, scope: [{ name: 'script', values: set }, ...signing.scope] };
}

/** `dynamic` names the built-in variables a send makes anew, so what was signed will not match. */
export type Filled = { bytes: string; secret: boolean; dynamic: string[] };

function noValue(name: string, { given }: SigningText): Error {
    return new Error(
        given
            ? `mandor.crypto: the secret "${name}" has no value to sign with`
            : `mandor.crypto: this script was given no secrets: write mandor.crypto in it to sign with "${name}"`,
    );
}

/** A text with its `{{name}}` filled. A secret with no value throws: no signature is made of a name. */
export function fillText(template: string, signing: SigningText): Filled {
    const { text, used, missing } = resolveText(template, signing.scope);
    const unsigned = missing.find(({ name }) => signing.secretNames.has(name));

    if (unsigned !== undefined) {
        throw noValue(unsigned.name, signing);
    }

    return {
        bytes: bytesOfText(text),
        secret: used.some((one) => one.secret || signing.secretNames.has(one.name)),
        dynamic: used.filter((one) => one.level === 'dynamic').map((one) => one.name),
    };
}

/** The value of a secret as bytes; one that resolves to its own name has none. */
function secretBytes(name: string, signing: SigningText): string {
    const placeholder = `{{${name}}}`;
    const { bytes } = fillText(placeholder, signing);

    if (bytes === bytesOfText(placeholder)) {
        throw noValue(name, signing);
    }

    return bytes;
}

/** `bytes` with each `{{name}}` of a secret replaced by its value, and nothing else. */
export function fillSecrets(bytes: string, signing: SigningText): Filled {
    let secret = false;
    const dynamic: string[] = [];
    const filled = bytes.replace(PLACEHOLDER, (raw, captured: string, at: number) => {
        const name = textOfBytes(captured);

        if (isEscaped(bytes, at)) {
            return raw;
        }

        if (isDynamicName(name)) {
            dynamic.push(name);
        }

        if (!signing.secretNames.has(name)) {
            return raw;
        }

        secret = true;

        return secretBytes(name, signing);
    });

    return { bytes: filled, secret, dynamic };
}

/** The name a key still writes as `{{name}}`, if any: it would sign with the text. */
export function unfilledName(bytes: string): string | undefined {
    for (const { 1: name, index } of bytes.matchAll(PLACEHOLDER)) {
        if (!isEscaped(bytes, index) && name !== undefined) {
            return textOfBytes(name);
        }
    }

    return undefined;
}
