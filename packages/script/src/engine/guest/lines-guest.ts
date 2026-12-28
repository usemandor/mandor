/**
 * A list of lines by name, as headers and query are: `get` gives the first, `has` asks, matching
 * names in any case when `ignoreCase`. `forEach` and `for of` walk every line, and `toObject`,
 * which is what `console.log` and `JSON.stringify` show, gathers them by name, in lower case when
 * `ignoreCase`. With a `field` the list can also `set` and `delete`, each
 * one an effect of `kind` that carries the name as the list keeps it (in lowercase for headers),
 * and the reads that follow see it. A field the
 * event does not let the script write only says so (`canWrite`). Needs `I`, `show`, `putEffect`
 * and `canWrite`.
 */
export const LINES_GUEST = String.raw`
// The lines as an object of their names; a name that repeats holds the list of its values.
function objectOfLines(items, key) {
    const values = I.create(null);
    const names = [];

    for (let index = 0; index < items.length; index += 1) {
        const name = key(items[index].name);

        if (values[name] === undefined) {
            values[name] = [];
            I.push(names, name);
        }

        I.push(values[name], items[index].value);
    }

    return objectOfValues(names, values);
}

function objectOfValues(names, values) {
    const object = {};

    for (let index = 0; index < names.length; index += 1) {
        const held = values[names[index]];
        const value = held.length === 1 ? held[0] : held;

        I.define(object, names[index], { configurable: true, enumerable: true, writable: true, value });
    }

    return object;
}

// Each line once, as [name, value], with the name as the list keeps it.
function walkerOf(items) {
    let at = 0;
    const walker = {
        next() {
            if (at >= items.length) {
                return { done: true, value: undefined };
            }

            const line = items[at];

            at += 1;

            return { done: false, value: [line.name, line.value] };
        },
    };

    walker[I.iterator] = () => walker;

    return walker;
}

function newLines(source, options) {
    const { field, kind, ignoreCase } = options;
    let items = [];
    const key = (name) => (ignoreCase ? I.toLower(I.toText(name)) : I.toText(name));
    const find = (name) => {
        for (let index = 0; index < items.length; index += 1) {
            if (key(items[index].name) === key(name)) {
                return items[index];
            }
        }

        return undefined;
    };
    const without = (name) => {
        const kept = [];

        for (let index = 0; index < items.length; index += 1) {
            if (key(items[index].name) !== key(name)) {
                I.push(kept, items[index]);
            }
        }

        return kept;
    };

    for (let index = 0; index < source.length; index += 1) {
        I.push(items, { name: source[index].name, value: source[index].value });
    }

    const api = {
        get(name) {
            const found = find(name);

            return found === undefined ? undefined : found.value;
        },
        has(name) { return find(name) !== undefined; },
        forEach(body) {
            const walked = items;

            for (let index = 0; index < walked.length; index += 1) {
                body(walked[index].value, walked[index].name);
            }
        },
        toObject() { return objectOfLines(items, key); },
        [I.iterator]() { return walkerOf(items); },
    };

    if (field !== undefined) {
        api.set = (name, value) => {
            if (canWrite(field)) {
                const text = show(value);

                items = without(name);
                I.push(items, { name: I.toText(name), value: text });
                putEffect({ kind, name: key(name), op: 'set', value: text });
            }
        };
        api.delete = (name) => {
            if (canWrite(field)) {
                items = without(name);
                putEffect({ kind, name: key(name), op: 'delete' });
            }
        };
    }

    // What JSON.stringify and the console write; no name of the API, so no key of it.
    I.define(api, 'toJSON', { value: () => objectOfLines(items, key) });

    return api;
}
`;
