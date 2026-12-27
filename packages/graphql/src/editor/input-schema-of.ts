import {
    coerceInputLiteral,
    getNamedType,
    getNullableType,
    isEnumType,
    isInputObjectType,
    isListType,
    isNonNullType,
    isRequiredInputField,
    isScalarType,
    type GraphQLInputField,
    type GraphQLInputObjectType,
    type GraphQLInputType,
    type GraphQLNullableType,
    type GraphQLScalarType,
} from 'graphql';

/** One node of the JSON Schema the editor checks the variables against. */
export type VariableSchema = Record<string, unknown>;

/** The input objects met on the way, each one written once under its name. */
export type Definitions = Record<string, VariableSchema>;

type NullableInput = Extract<GraphQLInputType, GraphQLNullableType>;

type ScalarShape = { names: string[]; bounds?: VariableSchema };

const SCALARS = new Map<string, ScalarShape>([
    ['Int', { names: ['integer'], bounds: { minimum: -2147483648, maximum: 2147483647 } }],
    ['Float', { names: ['number'] }],
    ['String', { names: ['string'] }],
    ['Boolean', { names: ['boolean'] }],
    // GraphQL reads an integer written for an ID as its string, so a server takes both.
    ['ID', { names: ['string', 'integer'] }],
]);

/** What a custom scalar takes is the server's to decide, so any JSON value may be one. */
const CUSTOM: ScalarShape = { names: ['string', 'number', 'boolean', 'object', 'array'] };

/** The text a hover reads: what the schema says of the place, its type and what the type is. */
function describedBy(type: GraphQLInputType, own?: string | null): string {
    const named = getNamedType(type);
    const lead = own ? `${own}\n\n` : '';
    const tail = isScalarType(named) || !named.description ? '' : `\n${named.description}`;

    return `${lead}${String(type)}${tail}`;
}

function scalarSchema(scalar: GraphQLScalarType, nullable: boolean): VariableSchema {
    const { names, bounds } = SCALARS.get(scalar.name) ?? CUSTOM;
    const held = nullable ? [...names, 'null'] : names;

    return { type: held.length === 1 ? held[0] : held, ...bounds };
}

/**
 * A server reads a value that is no list as the list of that one value, so what is not written as
 * an array has to be what one element may be. A null there is the list itself being null.
 */
function listSchema(
    element: GraphQLInputType,
    nullable: boolean,
    definitions: Definitions,
): VariableSchema {
    const type = nullable ? ['array', 'null'] : 'array';

    return {
        if: { type },
        then: { type, items: valueSchema(element, definitions) },
        else: shapeOf(getNullableType(element), false, definitions),
    };
}

function defaultOf({ default: held, type }: GraphQLInputField): VariableSchema {
    if (held === undefined) {
        return {};
    }

    return {
        default: held.literal === undefined ? held.value : coerceInputLiteral(held.literal, type),
    };
}

/** A field of a `@oneOf` input is the chosen one: written, it cannot be null. */
function fieldSchema(
    field: GraphQLInputField,
    chosen: boolean,
    definitions: Definitions,
): VariableSchema {
    const schema = chosen
        ? shapeOf(getNullableType(field.type), false, definitions)
        : valueSchema(field.type, definitions);

    return {
        ...schema,
        description: describedBy(field.type, field.description),
        ...defaultOf(field),
    };
}

function fieldsSchema(input: GraphQLInputObjectType, definitions: Definitions): VariableSchema {
    const fields = Object.values(input.getFields());
    const properties = Object.fromEntries(
        fields.map((field) => [field.name, fieldSchema(field, input.isOneOf, definitions)]),
    );

    if (input.isOneOf) {
        return { properties, minProperties: 1, maxProperties: 1 };
    }

    return { properties, required: fields.filter(isRequiredInputField).map(({ name }) => name) };
}

function define(input: GraphQLInputObjectType, definitions: Definitions): void {
    if (Object.hasOwn(definitions, input.name)) {
        return;
    }

    const definition: VariableSchema = {
        type: 'object',
        additionalProperties: false,
        description: describedBy(input),
    };

    // Written before its fields: an input may hold itself.
    definitions[input.name] = definition;
    Object.assign(definition, fieldsSchema(input, definitions));
}

function objectSchema(
    input: GraphQLInputObjectType,
    nullable: boolean,
    definitions: Definitions,
): VariableSchema {
    const reference = { $ref: `#/definitions/${input.name}` };

    define(input, definitions);

    return nullable ? { oneOf: [reference, { type: 'null' }] } : reference;
}

function shapeOf(type: NullableInput, nullable: boolean, definitions: Definitions): VariableSchema {
    if (isListType(type)) {
        return listSchema(type.ofType, nullable, definitions);
    }

    if (isEnumType(type)) {
        const names = type.getValues().map(({ name }) => name);

        return { enum: nullable ? [...names, null] : names };
    }

    if (isInputObjectType(type)) {
        return objectSchema(type, nullable, definitions);
    }

    return scalarSchema(type, nullable);
}

function valueSchema(type: GraphQLInputType, definitions: Definitions): VariableSchema {
    if (isNonNullType(type)) {
        return shapeOf(type.ofType, false, definitions);
    }

    return shapeOf(type, true, definitions);
}

/**
 * What a server takes for a value of an input type, by the input coercion of the specification.
 * The input objects it holds are written into `definitions`.
 */
export function inputSchemaOf(type: GraphQLInputType, definitions: Definitions): VariableSchema {
    return { ...valueSchema(type, definitions), description: describedBy(type) };
}
