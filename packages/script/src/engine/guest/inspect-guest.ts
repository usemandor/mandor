/**
 * How a value reads in the message of an assertion: the `inspect` of chai 4 (its `loupe`), cut at
 * the same forty characters, and the `objDisplay` that names a long value by its kind. The same
 * message as in Postman, without the library. A cycle reads as `[Circular]`. Needs `I`, `listHas`,
 * `typeOf`, `INSPECT_LIST_GUEST` and `INSPECT_LEAF_GUEST`.
 */
export const INSPECT_GUEST = String.raw`
function quotedKey(key) {
    if (I.exec(/^[a-zA-Z_][a-zA-Z_0-9]*$/, key) !== null) {
        return key;
    }

    const inner = I.slice(I.stringify(key), 1, -1);

    return "'" + I.join(I.split(I.join(I.split(inner, "'"), "\\'"), '\\"'), '"') + "'";
}

function propertyText(entry, options) {
    options.truncate -= 2;

    const key = typeof entry[0] === 'string' ? quotedKey(entry[0]) : '[' + inspectText(entry[0], options) + ']';

    options.truncate -= key.length;

    return key + ': ' + inspectText(entry[1], options);
}

function entriesOf(value, keys) {
    const entries = [];

    for (let index = 0; index < keys.length; index += 1) {
        I.push(entries, [keys[index], value[keys[index]]]);
    }

    return entries;
}

function arrayText(array, options) {
    const extra = entriesOf(array, I.keys(array));
    const named = [];

    for (let index = array.length; index < extra.length; index += 1) {
        I.push(named, extra[index]);
    }

    if (array.length === 0 && named.length === 0) {
        return '[]';
    }

    options.truncate -= 4;

    const items = listText(array, options, inspectText);

    options.truncate -= items.length;

    const rest = named.length > 0 ? listText(named, options, propertyText) : '';

    return '[ ' + items + (rest ? ', ' + rest : '') + ' ]';
}

function objectText(value, options) {
    const names = I.getOwnPropertyNames(value);
    const symbols = I.getOwnPropertySymbols(value);

    if (names.length === 0 && symbols.length === 0) {
        return '{}';
    }

    options.truncate -= 4;

    const named = listText(entriesOf(value, names), options, propertyText);
    const symbolic = listText(entriesOf(value, symbols), options, propertyText);

    return '{ ' + named + (named && symbolic ? ', ' : '') + symbolic + ' }';
}

function classText(value, options) {
    const tagged = I.toStringTag in value ? value[I.toStringTag] : '';
    const name = tagged || value.constructor?.name || '<Anonymous Class>';

    options.truncate -= name.length;

    return name + objectText(value, options);
}

function structureText(value, options) {
    const prototype = I.getPrototypeOf(value);
    const bare = prototype === I.objectPrototype || prototype === null;
    const named = !bare && 'constructor' in value && value.constructor !== I.toObject;

    return named ? classText(value, options) : objectText(value, options);
}

function mapEntryText(entry, options) {
    options.truncate -= 4;

    const key = inspectText(entry[0], options);

    options.truncate -= key.length;

    return key + ' => ' + inspectText(entry[1], options);
}

function itemsOf(set) {
    const items = [];

    I.setForEach(set, (item) => { I.push(items, item); });

    return items;
}

function mapPairs(map) {
    const pairs = [];

    I.mapForEach(map, (value, key) => { I.push(pairs, [key, value]); });

    return pairs;
}

function setText(set, options) {
    if (set.size === 0) {
        return 'Set{}';
    }

    options.truncate -= 7;

    return 'Set{ ' + listText(itemsOf(set), options, inspectText) + ' }';
}

// A map of one entry reads empty, as in chai 4.
function mapText(map, options) {
    if (map.size <= 1) {
        return 'Map{}';
    }

    options.truncate -= 7;

    return 'Map{ ' + listText(mapPairs(map), options, mapEntryText) + ' }';
}

const ERROR_KEYS = ['stack', 'line', 'column', 'name', 'message', 'fileName', 'lineNumber', 'columnNumber', 'number', 'description'];

function ownKeysOf(error) {
    const names = I.getOwnPropertyNames(error);
    const own = typeof error.message === 'string' ? [] : ['message'];

    for (let index = 0; index < names.length; index += 1) {
        if (!listHas(ERROR_KEYS, names[index])) {
            I.push(own, names[index]);
        }
    }

    return own;
}

function errorText(error, options) {
    const keys = ownKeysOf(error);
    const name = error.name;

    options.truncate -= name.length;

    const said = typeof error.message === 'string' ? trimmed(error.message, options.truncate) : '';
    const message = said ? ': ' + said : '';

    options.truncate -= message.length + 5;

    const rest = listText(entriesOf(error, keys), options, propertyText);

    return name + message + (rest ? ' { ' + rest + ' }' : '');
}


const symbolText = (symbol) => (symbol.description ? 'Symbol(' + symbol.description + ')' : 'Symbol()');
const opaque = (word) => () => word;

// What each kind of value reads as; an object of none of these reads by its keys.
const SHOWN_BY_KIND = {
    undefined: opaque('undefined'), null: opaque('null'), boolean: I.toText, Boolean: I.toText,
    number: numberText, Number: numberText, bigint: bigintText, BigInt: bigintText,
    string: stringText, String: stringText, function: functionText, symbol: symbolText,
    Symbol: symbolText, Array: arrayText, Date: dateText, Map: mapText, Set: setText,
    RegExp: regexpText, Error: errorText, Promise: opaque('Promise{' + CUT + '}'),
    WeakMap: opaque('WeakMap{' + CUT + '}'), WeakSet: opaque('WeakSet{' + CUT + '}'),
};

function kindOf(value) {
    if (value === null) {
        return 'null';
    }

    return typeof value === 'object' ? I.slice(I.tag(value), 8, -1) : typeof value;
}

// The values above, held by the one being read: meeting one again is a cycle.
const INSIDE = [];

function inspectText(value, from) {
    const options = { truncate: from === undefined ? INSPECT_LIMIT : from.truncate };
    const kind = kindOf(value);

    if (value === null || typeof value !== 'object') {
        return SHOWN_BY_KIND[kind](value, options);
    }

    if (holdsSecretBytes(value)) {
        return HIDDEN;
    }

    if (listHas(INSIDE, value)) {
        return '[Circular]';
    }

    I.push(INSIDE, value);

    try {
        return (I.hasOwn(SHOWN_BY_KIND, kind) ? SHOWN_BY_KIND[kind] : structureText)(value, options);
    } finally {
        I.pop(INSIDE);
    }
}

// A long array, object or function goes by its kind, as in the messages of chai.
const SHORTENED = {
    Function: (value) => (value.name ? '[Function: ' + value.name + ']' : '[Function]'),
    Array: (value) => '[ Array(' + value.length + ') ]',
    Object: (value) => {
        const keys = I.keys(value);
        const named = keys.length > 2 ? keys[0] + ', ' + keys[1] + ', ...' : I.join(keys, ', ');

        return '{ Object (' + named + ') }';
    },
};

function displayOf(value) {
    const text = inspectText(value);
    const tag = I.slice(I.tag(value), 8, -1);

    return text.length >= INSPECT_LIMIT && I.hasOwn(SHORTENED, tag) ? SHORTENED[tag](value) : text;
}
`;
