import { parse, type AnyNode, type Program } from 'acorn';
import { full } from 'acorn-walk';

import { apiRootsIn } from '../../../src/dialects/crypto/api-roots.js';
import { cryptoScript, type CryptoScript } from '../../../src/dialects/crypto/crypto-script.js';

export function programOf(source: string): Program {
    return parse(source, { allowAwaitOutsideFunction: true, ecmaVersion: 'latest' });
}

/** A script as the converters read it, with the secrets named, and the tree it was read from. */
export function scriptOf(
    source: string,
    secrets: readonly string[] = [],
): { program: Program; script: CryptoScript } {
    const program = programOf(source);
    const { roots } = apiRootsIn(program, source);

    return { program, script: cryptoScript(program, source, new Set(secrets), roots) };
}

/** The nodes of a script whose text is `text`. */
function nodesOf(script: CryptoScript, program: Program, text: string): AnyNode[] {
    const nodes: AnyNode[] = [];

    full(program, (node) => {
        const read = script.source.slice(node.start, node.end) === text;
        // The statement and the program around an expression read the same text as it does.
        const around = node.type === 'ExpressionStatement' || node.type === 'Program';

        if (read && !around) {
            nodes.push(node);
        }
    });

    return nodes;
}

/** A script and the last node of it written as `text`. */
export function nodeIn(
    source: string,
    text: string,
    secrets: readonly string[] = [],
): { script: CryptoScript; node: AnyNode } {
    const { program, script } = scriptOf(source, secrets);
    const node = nodesOf(script, program, text).at(-1);

    if (node === undefined) {
        throw new Error(`no node reads ${text}`);
    }

    return { node, script };
}
