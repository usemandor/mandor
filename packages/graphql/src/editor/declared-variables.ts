import { maskedTemplates } from '@mandor/validate';
import { print } from 'graphql';
import { findNodeAtLocation, parseTree, type Node } from 'jsonc-parser';

import { runningOperation } from '../request/running-operation.js';

/** One variable the operation declares, with what is written for it. */
export type DeclaredVariable = {
    /** The default the document gives it. */
    fallback: string | undefined;
    name: string;
    type: string;
    /** As the variables text writes it, templates included. */
    value: string | undefined;
};

/**
 * The variables of the operation that runs, in the order it declares them, each with the value the
 * variables text writes for it. A document with no operation to run declares none.
 */
export function declaredVariablesOf(
    query: string,
    chosen: string | undefined,
    variables: string,
): DeclaredVariable[] {
    // A template written bare is no JSON: masked, it keeps its place and the rest still reads.
    const written = parseTree(maskedTemplates(variables), [], { allowTrailingComma: true });
    const declared = runningOperation(query, chosen)?.variableDefinitions ?? [];

    return declared.map(({ defaultValue, type, variable }) => ({
        fallback: defaultValue === undefined ? undefined : print(defaultValue),
        name: variable.name.value,
        type: print(type),
        value: writtenOf(variables, written, variable.name.value),
    }));
}

function writtenOf(text: string, root: Node | undefined, name: string): string | undefined {
    if (root?.type !== 'object') {
        return undefined;
    }

    const node = findNodeAtLocation(root, [name]);

    return node === undefined ? undefined : text.slice(node.offset, node.offset + node.length);
}
