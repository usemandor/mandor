import { templatedUrlOf } from '@mandor/interop-core';

/**
 * The address of a channel as a document says it: a variable of the environment is a parameter of
 * the channel, in single braces and declared with it — a document with one undeclared is refused.
 */
export function writtenAddress(held: string): Record<string, unknown> {
    const { url: address, variables } = templatedUrlOf(held, []);
    const names = Object.keys(variables);

    return names.length === 0
        ? { address }
        : { address, parameters: Object.fromEntries(names.map((name) => [name, {}])) };
}
