export type SchemaOptions = {
    /** Every key the value has is one it must have, in each object, however deep. */
    required?: boolean;
};

/** What the values met in one place of a document have in common. */
type Shape = {
    /** The types met, in the order they came. */
    types: Set<string>;
    /** A value nobody knows yet was met: nothing is promised of the place. */
    open: boolean;
    /** How many objects were met: a key all of them have is one the place must have. */
    objects: number;
    keys: Map<string, { met: number; shape: Shape }>;
    /** What the elements of every list met here have in common; none when all were empty. */
    items?: Shape;
};

const SCALAR_TYPES: Partial<Record<string, string>> = { boolean: 'boolean', number: 'number' };

/**
 * The JSON Schema a value meets, written from the value itself. Conservative and dumb on
 * purpose: it names types and shapes, and by default decides nothing about `required`,
 * `format` or `pattern` — a guess about what the server demands is a false error waiting to
 * happen, and the message a person is about to send is such a guess. A value nobody knows yet
 * (`Infinity`, how a bare template reads) is promised nothing: any value meets it. The items of
 * a list take the shape of every element: types in a list when they differ, the keys of all the
 * objects together.
 *
 * `required: true` is for the value of an answer already observed: the keys it came with are
 * what the API returned, and whoever reads the result edits it. In a list, only the keys every
 * object has.
 */
export function schemaFromValue(value: unknown, options: SchemaOptions = {}): string {
    const shape = emptyShape();

    addValue(shape, value);

    return JSON.stringify(schemaOf(shape, options.required === true), null, 2);
}

function emptyShape(): Shape {
    return { types: new Set(), open: false, objects: 0, keys: new Map() };
}

function scalarType(value: unknown): string {
    return value === null ? 'null' : (SCALAR_TYPES[typeof value] ?? 'string');
}

function addValue(shape: Shape, value: unknown): void {
    if (Array.isArray(value)) {
        addList(shape, value);

        return;
    }

    if (typeof value === 'object' && value !== null) {
        addObject(shape, value);

        return;
    }

    shape.open ||= value === Infinity;
    shape.types.add(scalarType(value));
}

function addList(shape: Shape, list: readonly unknown[]): void {
    shape.types.add('array');

    for (const each of list) {
        shape.items ??= emptyShape();
        addValue(shape.items, each);
    }
}

function addObject(shape: Shape, object: object): void {
    shape.types.add('object');
    shape.objects += 1;

    for (const [key, each] of Object.entries(object)) {
        const property = shape.keys.get(key) ?? { met: 0, shape: emptyShape() };

        property.met += 1;
        addValue(property.shape, each);
        shape.keys.set(key, property);
    }
}

function schemaOf(shape: Shape, required: boolean): Record<string, unknown> {
    const types = [...shape.types];

    if (shape.open) {
        return {};
    }

    return {
        type: types.length === 1 ? types[0] : types,
        ...propertiesOf(shape, required),
        ...(shape.items === undefined ? {} : { items: schemaOf(shape.items, required) }),
    };
}

function propertiesOf(shape: Shape, required: boolean): Record<string, unknown> {
    const keys = [...shape.keys];
    const owed = keys.filter(([, { met }]) => met === shape.objects).map(([key]) => key);

    if (keys.length === 0) {
        return {};
    }

    // Defined, not assigned: a key `__proto__` stays a key instead of becoming a prototype.
    const properties = Object.fromEntries(
        keys.map(([key, property]) => [key, schemaOf(property.shape, required)]),
    );

    return required && owed.length > 0 ? { properties, required: owed } : { properties };
}
