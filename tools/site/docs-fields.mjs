import { escapeHtml } from './page-source.mjs';

/* The fields a tool takes, read from the JSON Schema its server hands an agent. */

/** The shapes a value may take: those of a union, however deep, or the one it has. */
function variants(shape) {
    const union = shape.anyOf ?? shape.oneOf;

    return union === undefined ? [shape] : union.flatMap(variants);
}

/** What the values of a list or of a map are, when the shape says: `items: {}` says nothing. */
function held(shape) {
    const [item] = [shape.items].flat();

    if (item !== undefined && Object.keys(item).length > 0) {
        return item;
    }

    const extra = shape.additionalProperties;

    return typeof extra === 'object' && shape.properties === undefined ? extra : null;
}

/** The objects a value may be, through lists and maps: their fields are told after it. */
function objectsIn(shape) {
    return variants(shape).flatMap((each) => {
        const inside = held(each);

        if (inside !== null) {
            return objectsIn(inside);
        }

        return each.properties === undefined ? [] : [each];
    });
}

/**
 * Every field of an input, those of an object in it after it, by `object.field`. A field two
 * shapes of a union share is told once.
 */
export function fieldsOf(schema, parent = null) {
    const { properties = {}, required = [] } = schema;

    return Object.entries(properties).flatMap(([name, shape]) => {
        const path = parent === null ? name : `${parent}.${name}`;
        const field = { path, name, parent, shape, required: required.includes(name) };
        const under = objectsIn(shape).flatMap((each) => fieldsOf(each, path));

        return [field, ...new Map(under.map((each) => [each.path, each])).values()];
    });
}

function code(value) {
    return `<code>${escapeHtml(JSON.stringify(value))}</code>`;
}

function namedType(shape, words) {
    const inside = held(shape);

    if (inside !== null) {
        const form = shape.items === undefined ? words.mapOf : words.listOf;

        return form.replace('{x}', typeOf(inside, words));
    }

    return [shape.type ?? 'any']
        .flat()
        .map((type) => words.types[type])
        .join(words.or);
}

function oneType(shape, words) {
    if (shape.const !== undefined) {
        return code(shape.const);
    }

    return shape.enum === undefined ? namedType(shape, words) : shape.enum.map(code).join(words.or);
}

/** The type of a value in the words of the page. */
export function typeOf(shape, words) {
    return [...new Set(variants(shape).map((each) => oneType(each, words)))].join(words.or);
}

/** A bound a person would type: the one a number has for being a number says nothing. */
function said(value) {
    return value === undefined || Math.abs(value) >= Number.MAX_SAFE_INTEGER ? null : value;
}

/** The least a value may be, a number that has to be positive included. */
function leastOf(shape) {
    const positive = shape.type === 'integer' && shape.exclusiveMinimum === 0;

    return said(shape.minimum ?? (positive ? 1 : undefined));
}

/** The range and the size a value is held to, in the words of the page; empty when none. */
export function boundsOf(shape, words) {
    const found = variants(shape).flatMap((each) => {
        const min = leastOf(each);
        const max = said(each.maximum);
        const range = [
            [min !== null && max !== null, words.between],
            [min !== null, words.atLeast],
            [max !== null, words.atMost],
        ].find(([applies]) => applies);
        const items = said(each.maxItems);

        return [
            ...(range ? [range[1].replace('{min}', min).replace('{max}', max)] : []),
            ...(items === null ? [] : [words.items.replace('{n}', items)]),
        ];
    });

    return found.join(', ');
}
