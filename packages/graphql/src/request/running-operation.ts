import { Kind, parse, type DefinitionNode, type OperationDefinitionNode } from 'graphql';

import { summaryOf } from '../document/operations-of.js';
import { chosenOf, sentNameOf } from './operation-to-run.js';

function isOperation(definition: DefinitionNode): definition is OperationDefinitionNode {
    return definition.kind === Kind.OPERATION_DEFINITION;
}

/**
 * The operation a send of the document runs, chosen by the same rule as its name: the chosen one,
 * the only one, or the first named of several. A document that does not parse has none.
 */
export function runningOperation(
    query: string,
    chosen: string | undefined,
): OperationDefinitionNode | undefined {
    try {
        const nodes = parse(query).definitions.filter(isOperation);
        const operations = nodes.map(summaryOf);
        const running = chosenOf(operations, sentNameOf(operations, chosen ?? ''));

        return running === undefined ? undefined : nodes[operations.indexOf(running)];
    } catch {
        // The query editor already marks where the document breaks; its variables wait for it.
        return undefined;
    }
}
