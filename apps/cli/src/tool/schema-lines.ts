import { z } from 'zod';

/** The parts of a JSON Schema a person needs to write what a tool takes. */
type Shape = {
    type?: string | string[] | undefined;
    const?: unknown;
    enum?: unknown[] | undefined;
    anyOf?: Shape[] | undefined;
    oneOf?: Shape[] | undefined;
    properties?: Record<string, Shape> | undefined;
    required?: string[] | undefined;
    /** A tuple has one shape for each of its places, and `items: false` to take no more. */
    prefixItems?: Shape[] | undefined;
    items?: Shape | Shape[] | boolean | undefined;
    additionalProperties?: Shape | boolean | undefined;
    description?: string | undefined;
    default?: unknown;
};

const SHAPE: z.ZodType<Shape> = z.lazy(() =>
    z.object({
        type: z.union([z.string(), z.array(z.string())]).optional(),
        const: z.unknown().optional(),
        enum: z.array(z.unknown()).optional(),
        anyOf: z.array(SHAPE).optional(),
        oneOf: z.array(SHAPE).optional(),
        properties: z.record(z.string(), SHAPE).optional(),
        required: z.array(z.string()).optional(),
        prefixItems: z.array(SHAPE).optional(),
        items: z.union([SHAPE, z.array(SHAPE), z.boolean()]).optional(),
        additionalProperties: z.union([SHAPE, z.boolean()]).optional(),
        description: z.string().optional(),
        default: z.unknown().optional(),
    }),
);

const STEP = '    ';

/** The shapes a value may take: those of a union, however deep, or the one it has. */
function variants(shape: Shape): Shape[] {
    const union = shape.anyOf ?? shape.oneOf;

    return union === undefined ? [shape] : union.flatMap(variants);
}

/** What the values of a list or of a map are, when the shape says: `items: {}` says nothing. */
function held(shape: Shape): Shape | null {
    const { items, additionalProperties } = shape;
    const [item] = [items].flat();

    if (typeof item === 'object' && Object.keys(item).length > 0) {
        return item;
    }

    return typeof additionalProperties === 'object' && shape.properties === undefined
        ? additionalProperties
        : null;
}

function namedType(shape: Shape): string {
    const inside = held(shape);

    if (shape.prefixItems !== undefined) {
        return `[${shape.prefixItems.map(typeOf).join(', ')}]`;
    }

    if (inside !== null) {
        return `${shape.items === undefined ? 'map' : 'list'} of ${typeOf(inside)}`;
    }

    return [shape.type ?? 'any'].flat().join(' | ');
}

function oneType(shape: Shape): string {
    if (shape.const !== undefined) {
        return JSON.stringify(shape.const);
    }

    if (shape.enum !== undefined) {
        return shape.enum.map((each) => JSON.stringify(each)).join(' | ');
    }

    return namedType(shape);
}

function typeOf(shape: Shape): string {
    return [...new Set(variants(shape).map(oneType))].join(' | ');
}

/** The objects a value may be, through lists and maps: their fields are told under it. */
function objectsIn(shape: Shape): Shape[] {
    return variants(shape).flatMap((each) => {
        const inside = held(each);

        if (inside !== null) {
            return objectsIn(inside);
        }

        return each.properties === undefined ? [] : [each];
    });
}

function toldDefault(value: unknown): string {
    return value === undefined ? '' : `, default ${JSON.stringify(value)}`;
}

function fieldLines(name: string, shape: Shape, required: boolean, indent: string): string[] {
    const need = required ? ', required' : '';
    const head = `${indent}${name}  ${typeOf(shape)}${need}${toldDefault(shape.default)}`;
    const about = shape.description === undefined ? [] : [`${indent}${STEP}${shape.description}`];

    return [head, ...about, ...fieldsUnder(shape, `${indent}${STEP}`)];
}

function objectLines({ properties = {}, required = [] }: Shape, indent: string): string[] {
    return Object.entries(properties).flatMap(([name, shape]) =>
        fieldLines(name, shape, required.includes(name), indent),
    );
}

/** The fields under a value: of its one object, or of each of those it may be, told apart. */
function fieldsUnder(shape: Shape, indent: string): string[] {
    const [first, ...others] = objectsIn(shape);

    if (first === undefined) {
        return [];
    }

    if (others.length === 0) {
        return objectLines(first, indent);
    }

    return [
        `${indent}one of:`,
        ...objectLines(first, indent),
        ...others.flatMap((other) => [`${indent}or:`, ...objectLines(other, indent)]),
    ];
}

/**
 * The fields of the input of a tool, one a line with its type, its description under it and the
 * fields it holds under that. Nothing for a tool that takes none.
 */
export function schemaLines(schema: unknown): string[] {
    return objectLines(SHAPE.parse(schema), '');
}
