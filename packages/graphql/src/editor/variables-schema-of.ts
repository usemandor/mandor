import { isInputType, typeFromAST, type GraphQLSchema, type VariableDefinitionNode } from 'graphql';

import { runningOperation } from '../request/running-operation.js';
import { inputSchemaOf, type Definitions, type VariableSchema } from './input-schema-of.js';

/** What one variable must be: its type when the schema knows it, anything when it does not. */
function propertyOf(
    definition: VariableDefinitionNode,
    schema: GraphQLSchema | null,
    definitions: Definitions,
): VariableSchema {
    const type = schema === null ? undefined : typeFromAST(schema, definition.type);

    return type !== undefined && isInputType(type) ? inputSchemaOf(type, definitions) : {};
}

function nameOf({ variable }: VariableDefinitionNode): string {
    return variable.name.value;
}

/** A non-null variable is owed unless the document gives it a value of its own. */
function isRequired({ defaultValue, type }: VariableDefinitionNode): boolean {
    return type.kind === 'NonNullType' && defaultValue === undefined;
}

/**
 * The JSON Schema the variables of the operation that runs must meet, as the text an editor
 * checks them against, or nothing when there is no operation with variables to read. The names
 * and which of them are owed come from the document alone; their types come from the schema when
 * there is one, and a type it does not know leaves its variable free. A variable the operation
 * does not declare is refused: the server would ignore it, or answer that it is unused.
 */
export function variablesSchemaOf(
    query: string,
    chosen: string | undefined,
    schema: GraphQLSchema | null,
): string | null {
    const operation = runningOperation(query, chosen);
    const declared = operation?.variableDefinitions ?? [];

    if (operation === undefined || declared.length === 0) {
        return null;
    }

    const definitions: Definitions = {};
    const properties = Object.fromEntries(
        declared.map((definition) => [
            nameOf(definition),
            propertyOf(definition, schema, definitions),
        ]),
    );

    return JSON.stringify({
        type: 'object',
        properties,
        required: declared.filter(isRequired).map(nameOf),
        additionalProperties: false,
        ...(Object.keys(definitions).length === 0 ? {} : { definitions }),
    });
}
