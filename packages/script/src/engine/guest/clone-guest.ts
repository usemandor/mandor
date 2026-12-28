/**
 * `structuredClone`: a deep copy of what the web can copy, cycles kept, and `DataCloneError` for
 * what it cannot. An instance of a class comes out a plain object, as in Node. Needs `I` and `fail`.
 */
export const CLONE_GUEST = String.raw`
const VIEWS = {
    Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array,
    Float32Array, Float64Array, BigInt64Array, BigUint64Array,
};
const ERRORS = { Error, EvalError, RangeError, ReferenceError, SyntaxError, TypeError, URIError };
const MakeMap = Map;
const MakeSet = Set;
const MakeDate = Date;
const MakeRegExp = RegExp;
const MakeDataView = DataView;

function uncloneable(value) {
    return fail('DataCloneError', I.toText(value) + ' could not be cloned.');
}

// Each own enumerable property of the one into the other: what a plain object and an array carry.
function copyKeys(from, into, seen) {
    const keys = I.keys(from);

    for (let index = 0; index < keys.length; index += 1) {
        I.define(into, keys[index], { value: clone(from[keys[index]], seen), writable: true, enumerable: true, configurable: true });
    }

    return into;
}

function copyError(value, seen) {
    const Kind = I.hasOwn(ERRORS, value.name) ? ERRORS[value.name] : I.Error;
    const copy = new Kind();
    const carried = ['message', 'stack', 'cause'];

    seen.set(value, copy);

    for (let index = 0; index < carried.length; index += 1) {
        if (I.hasOwn(value, carried[index])) {
            I.define(copy, carried[index], { value: clone(value[carried[index]], seen), writable: true, configurable: true });
        }
    }

    return copy;
}

function copyMap(value, seen) {
    const copy = new MakeMap();

    seen.set(value, copy);
    I.mapForEach(value, (held, key) => {
        copy.set(clone(key, seen), clone(held, seen));
    });

    return copy;
}

function copySet(value, seen) {
    const copy = new MakeSet();

    seen.set(value, copy);
    I.setForEach(value, (held) => {
        copy.add(clone(held, seen));
    });

    return copy;
}

function copyView(kind) {
    return (value, seen) => new VIEWS[kind](clone(value.buffer, seen), value.byteOffset, value.length);
}

const COPIES = {
    Object: (value, seen) => {
        const copy = {};

        seen.set(value, copy);

        return copyKeys(value, copy, seen);
    },
    Array: (value, seen) => {
        const copy = [];

        seen.set(value, copy);
        copy.length = value.length;

        return copyKeys(value, copy, seen);
    },
    Date: (value) => new MakeDate(value.getTime()),
    RegExp: (value) => new MakeRegExp(value.source, value.flags),
    Boolean: (value) => I.toObject(value.valueOf()),
    Number: (value) => I.toObject(value.valueOf()),
    String: (value) => I.toObject(value.valueOf()),
    BigInt: (value) => I.toObject(value.valueOf()),
    ArrayBuffer: (value) => value.slice(0),
    DataView: (value, seen) => new MakeDataView(clone(value.buffer, seen), value.byteOffset, value.byteLength),
    Error: copyError,
    Map: copyMap,
    Set: copySet,
};

const VIEW_KINDS = I.keys(VIEWS);

for (let index = 0; index < VIEW_KINDS.length; index += 1) {
    COPIES[VIEW_KINDS[index]] = copyView(VIEW_KINDS[index]);
}

function copyObject(value, seen) {
    const made = seen.get(value);

    if (made !== undefined) {
        return made;
    }

    const kind = I.slice(I.tag(value), 8, -1);

    if (!I.hasOwn(COPIES, kind)) {
        throw uncloneable(value);
    }

    const copy = COPIES[kind](value, seen);

    seen.set(value, copy);

    return copy;
}

function clone(value, seen) {
    if (typeof value === 'function' || typeof value === 'symbol') {
        throw uncloneable(value);
    }

    return value === null || typeof value !== 'object' ? value : copyObject(value, seen);
}

function structuredClone(value) {
    if (arguments.length === 0) {
        throw new I.TypeError('The "value" argument must be specified');
    }

    return clone(value, new MakeMap());
}
`;
