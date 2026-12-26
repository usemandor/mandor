import {
    isScalarType,
    isSpecifiedScalarType,
    Kind,
    type GraphQLSchema,
    type OperationDefinitionNode,
    type VariableDefinitionNode,
} from 'graphql';
import {
    collectVariables,
    getVariablesJSONSchema,
    type JSONSchema6,
} from 'graphql-language-service';

import { runningOperation } from '../request/running-operation.js';

/** What a custom scalar takes is the server's to decide, so any JSON value may be one. */
const ANY_VALUE: JSONSchema6 = { type: ['string', 'number', 'boolean', 'object', 'array'] };

/** GraphQL reads an integer written for an ID as its string, so a server takes both. */
const ID_VALUE: JSONSchema6 = { type: ['string', 'integer'] };

/** The scalars the schema reads more widely than the language service does by default. */
function scalarSchemasOf(schema: GraphQLSchema): Record<string, JSONSchema6> {
    const custom = Object.values(schema.getTypeMap()).filter(
        (type) => isScalarType(type) && !isSpecifiedScalarType(type),
    );

    return { ID: ID_VALUE, ...Object.fromEntries(custom.map(({ name }) => [name, ANY_VALUE])) };
}

/** What the schema says of the types the operation declares; nothing while there is no schema. */
function typesOf(operation: OperationDefinitionNode, schema: GraphQLSchema | null): JSONSchema6 {
    if (schema === null) {
        return {};
    }

    const types = collectVariables(schema, { kind: Kind.DOCUMENT, definitions: [operation] });

    return getVariablesJSONSchema(types, { scalarSchemas: scalarSchemasOf(schema) });
}

/** What one variable must be: its type when the schema knows it, anything when it does not. */
function propertyOf(types: JSONSchema6, name: string): JSONSchema6 | boolean {
    const { properties } = types;
    const known =
        properties !== undefined && Object.hasOwn(properties, name) ? properties[name] : undefined;

    return known ?? {};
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

    const types = typesOf(operation, schema);

    return JSON.stringify({
        type: 'object',
        properties: Object.fromEntries(
            declared.map((definition) => [
                nameOf(definition),
                propertyOf(types, nameOf(definition)),
            ]),
        ),
        required: declared.filter(isRequired).map(nameOf),
        additionalProperties: false,
        ...(types.definitions === undefined ? {} : { definitions: types.definitions }),
    });
}
