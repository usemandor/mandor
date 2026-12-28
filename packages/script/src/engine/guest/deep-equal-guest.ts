/**
 * The comparison of `eql` and of every `deep` word, as the `deep-eql` of chai 4 makes it: `NaN`
 * equals `NaN` and `-0` is apart from `0`; two objects of one type compare by their content,
 * inherited keys included; a function, a promise or a weak collection equals only itself. A pair
 * already met counts as equal, so a cycle ends. Needs `I` and `listHas`.
 */
export const DEEP_EQUAL_GUEST = String.raw`
function sameValue(a, b) {
    return a === b ? a !== 0 || 1 / a === 1 / b : a !== a && b !== b;
}

// The type of a value as chai names it, in lower case: 'null', 'array', 'function', 'object'...
function typeOf(value) {
    if (value === null) {
        return 'null';
    }

    return typeof value === 'object' ? I.toLower(I.slice(I.tag(value), 8, -1)) : typeof value;
}

function sameItems(a, b, met) {
    if (a.length !== b.length) {
        return false;
    }

    for (let index = 0; index < a.length; index += 1) {
        if (!deepEqual(a[index], b[index], met)) {
            return false;
        }
    }

    return true;
}

function sameAt(a, b, keys, met) {
    for (let index = 0; index < keys.length; index += 1) {
        if (!deepEqual(a[keys[index]], b[keys[index]], met)) {
            return false;
        }
    }

    return true;
}

// The entries of a Map or a Set, in the order their text sorts them: the order held says nothing.
function sortedEntries(collection, forEach) {
    const entries = [];

    forEach(collection, (value, key) => { I.push(entries, [key, value]); });
    I.sort(entries);

    return entries;
}

function sameEntries(a, b, met) {
    if (a.size !== b.size) {
        return false;
    }

    const forEach = typeOf(a) === 'map' ? I.mapForEach : I.setForEach;

    return sameItems(sortedEntries(a, forEach), sortedEntries(b, forEach), met);
}

function enumerableKeys(value) {
    const keys = [];

    for (const key in value) {
        I.push(keys, key);
    }

    const symbols = I.getOwnPropertySymbols(value);

    for (let index = 0; index < symbols.length; index += 1) {
        if (I.isEnumerable(value, symbols[index])) {
            I.push(keys, symbols[index]);
        }
    }

    return keys;
}

function namesOf(keys) {
    const names = [];

    for (let index = 0; index < keys.length; index += 1) {
        I.push(names, I.toText(keys[index]));
    }

    I.sort(names);

    return names;
}

// What an object that iterates gives, the last empty step included, as chai reads it.
function iterated(value) {
    const entries = [];

    if (typeof value[I.iterator] !== 'function') {
        return entries;
    }

    const steps = value[I.iterator]();
    let step = steps.next();

    I.push(entries, step.value);

    while (step.done === false) {
        step = steps.next();
        I.push(entries, step.value);
    }

    return entries;
}

function sameObjects(a, b, met) {
    const keys = enumerableKeys(a);
    const others = enumerableKeys(b);

    if (keys.length > 0 && keys.length === others.length) {
        const names = namesOf(keys);

        return sameItems(names, namesOf(others), met) && sameAt(a, b, keys, met);
    }

    return sameIterated(a, b, keys.length + others.length, met);
}

function sameIterated(a, b, keyCount, met) {
    const entries = iterated(a);
    const others = iterated(b);

    if (entries.length > 0 && entries.length === others.length) {
        I.sort(entries);
        I.sort(others);

        return sameItems(entries, others, met);
    }

    return keyCount === 0 && entries.length === 0 && others.length === 0;
}

const sameBoxed = (a, b) => sameValue(a.valueOf(), b.valueOf());
const sameReference = (a, b) => a === b;
const sameBytes = (a, b, met) => sameItems(new I.Uint8Array(a), new I.Uint8Array(b), met);

// How two objects of each type compare; any other type compares by its keys.
const COMPARED_AS = {
    string: sameBoxed, number: sameBoxed, boolean: sameBoxed, date: sameBoxed,
    promise: sameReference, symbol: sameReference, weakmap: sameReference, weakset: sameReference,
    error: (a, b, met) => sameAt(a, b, ['name', 'message', 'code'], met),
    regexp: (a, b) => I.toText(a) === I.toText(b),
    array: sameItems, arguments: sameItems, int8array: sameItems, uint8array: sameItems,
    uint8clampedarray: sameItems, int16array: sameItems, uint16array: sameItems,
    int32array: sameItems, uint32array: sameItems, float32array: sameItems, float64array: sameItems,
    arraybuffer: sameBytes, map: sameEntries, set: sameEntries,
};

// What was answered for a pair, in either order; true while it is still being compared.
function answered(met, a, b) {
    const from = I.mapGet(met, a);

    return from === undefined ? undefined : I.mapGet(from, b);
}

function remember(met, a, b, answer) {
    const from = I.mapGet(met, a) ?? new I.WeakMap();

    I.mapSet(from, b, answer);
    I.mapSet(met, a, from);

    return answer;
}

function compareObjects(a, b, met) {
    const type = typeOf(a);

    if (type !== typeOf(b)) {
        return remember(met, a, b, false);
    }

    remember(met, a, b, true);

    const compare = I.hasOwn(COMPARED_AS, type) ? COMPARED_AS[type] : sameObjects;

    return remember(met, a, b, compare(a, b, met));
}

function deepEqual(a, b, met = new I.WeakMap()) {
    if (sameValue(a, b)) {
        return true;
    }

    if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
        return false;
    }

    return answered(met, a, b) ?? answered(met, b, a) ?? compareObjects(a, b, met);
}
`;
