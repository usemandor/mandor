/**
 * `expect(value)`: assertions in the chai way, a subset and nothing more. The chain words say
 * nothing; `not` negates what comes after; a verb or a flag that fails throws an `AssertionError`
 * that says what was expected and what was received. A word outside the subset throws, so a case
 * that names one never passes without having looked. Needs `I`, `show` and `DEEP_EQUAL_GUEST`.
 */
export const EXPECT_GUEST = String.raw`
function fullRepr(value) {
    if (typeof value === 'string') {
        return I.stringify(value);
    }

    if (value === 0 && 1 / value < 0) {
        return '-0';
    }

    return typeOf(value) === 'regexp' ? I.toText(value) : show(value);
}

function repr(value) {
    const text = fullRepr(value);

    return text.length > 80 ? I.slice(text, 0, 80) + '\u2026' : text;
}

const exists = (actual) => actual !== null && actual !== undefined;
const isNumber = (value) => typeof value === 'number' || typeof value === 'bigint';
const isObject = (value) => exists(value) && (typeof value === 'object' || typeof value === 'function');

// The types that hold items of their own, and those among them that tell how many.
const HOLDERS = { map: 1, set: 1, weakset: 1 };
const SIZED = { map: 1, set: 1 };

function heldBy(collection, item) {
    if (typeOf(collection) !== 'map') {
        return collection.has(item);
    }

    let found = false;

    collection.forEach((value) => { found = found || value === item; });

    return found;
}

function includes(actual, args) {
    const item = args[0];

    if (typeof actual === 'string') {
        return I.indexOf(actual, item) >= 0;
    }

    if (I.isArray(actual)) {
        return listHas(actual, item);
    }

    return I.hasOwn(HOLDERS, typeOf(actual)) ? heldBy(actual, item) : hasPairs(actual, item);
}

function canInclude(actual, args) {
    if (typeof actual === 'string' || I.isArray(actual) || I.hasOwn(HOLDERS, typeOf(actual))) {
        return true;
    }

    return exists(actual) && isObject(args[0]);
}

// Whether every own key of item is in actual, its own or inherited, with the same value.
function hasPairs(actual, item) {
    const held = I.toObject(actual);
    const keys = I.keys(item);

    for (let index = 0; index < keys.length; index += 1) {
        if (!(keys[index] in held) || actual[keys[index]] !== item[keys[index]]) {
            return false;
        }
    }

    return true;
}

function ordered(actual, args) {
    return (isNumber(actual) && isNumber(args[0])) || (typeOf(actual) === 'date' && typeOf(args[0]) === 'date');
}

function measurable(actual) {
    return exists(actual) && (I.hasOwn(SIZED, typeOf(actual)) || 'length' in I.toObject(actual));
}

function countOf(actual) {
    return I.hasOwn(SIZED, typeOf(actual)) ? actual.size : actual.length;
}

function canHaveProperty(actual, args) {
    const kind = typeof args[0];

    return exists(actual) && (kind === 'string' || kind === 'number' || kind === 'symbol');
}

function matches(actual, args) {
    if (typeOf(args[0]) !== 'regexp') {
        throw new I.TypeError('match expects a regular expression');
    }

    return I.exec(args[0], actual) !== null;
}

function hasProperty(actual, args) {
    if (!(args[0] in I.toObject(actual))) {
        return false;
    }

    return args.length < 2 || actual[args[0]] === args[1];
}

const isType = (actual, args) => typeOf(actual) === I.toLower(I.toText(args[0]));

// Each verb: how it reads in the message, and the test of the value and the arguments. One that
// cannot judge every value says which, and fails over those with not or without it.
const VERBS = {
    equal: { phrase: 'equal', check: (actual, args) => actual === args[0] },
    eql: { phrase: 'deeply equal', check: (actual, args) => deepEqual(actual, args[0], []) },
    include: { phrase: 'include', check: includes, name: 'include', judges: canInclude },
    match: { phrase: 'match', check: matches },
    a: { phrase: 'be a', check: isType },
    an: { phrase: 'be an', check: isType },
    property: {
        phrase: 'have property',
        check: hasProperty,
        name: 'property',
        judges: canHaveProperty,
        about: (actual, args) => actual[args[0]],
    },
    lengthOf: { phrase: 'have length of', check: (actual, args) => countOf(actual) == args[0], name: 'lengthOf', judges: measurable },
    above: { phrase: 'be above', check: (actual, args) => actual > args[0], name: 'above', judges: ordered },
    below: { phrase: 'be below', check: (actual, args) => actual < args[0], name: 'below', judges: ordered },
};

const FLAGS = {
    true: { phrase: 'be true', check: (actual) => actual === true },
    false: { phrase: 'be false', check: (actual) => actual === false },
    null: { phrase: 'be null', check: (actual) => actual === null },
    undefined: { phrase: 'be undefined', check: (actual) => actual === undefined },
    exist: { phrase: 'exist', check: exists },
};

const CHAIN = ['to', 'be', 'been', 'is', 'that', 'and', 'have', 'has', 'with', 'of'];

function wording(spec, actual, args, negated) {
    const shown = [];

    for (let index = 0; index < args.length; index += 1) {
        I.push(shown, repr(args[index]));
    }

    const rest = spec === VERBS.property && shown.length > 1 ? ' of ' + shown[1] : '';
    const first = shown.length > 0 ? ' ' + shown[0] : '';

    return 'expected ' + repr(actual) + (negated ? ' not' : '') + ' to ' + spec.phrase + first + rest;
}

function assert(spec, actual, args, negated) {
    const judged = spec.judges === undefined || spec.judges(actual, args);

    if (!judged || spec.check(actual, args) === negated) {
        const why = judged ? '' : ' (' + spec.name + ' cannot judge it)';
        const error = new I.Error(wording(spec, actual, args, negated) + why);

        error.name = 'AssertionError';
        throw error;
    }
}

// What the language itself reads of any value: reading one is no mistake of the script.
const SILENT = { then: 1, catch: 1, toJSON: 1, inspect: 1, toString: 1, valueOf: 1, constructor: 1, stack: 1 };

// The words of self, and only those: any other throws, instead of reading undefined and passing.
function guarded(self, owner) {
    const get = (target, key) => {
        if (typeof key === 'string' && !I.hasOwn(target, key) && !I.hasOwn(SILENT, key)) {
            throw new I.Error(owner + ' has no ' + I.stringify(key));
        }

        return target[key];
    };

    return new I.Proxy(self, { get });
}

// The words of an assertion of actual, on self: a new object, or one that is also a function.
function assertion(actual, negated, self = {}, owner = 'mandor.expect') {
    const word = guarded(self, owner);
    const same = { get: () => word };
    const flip = { get: () => assertion(actual, true, {}, owner) };

    I.define(self, 'not', flip);

    for (let index = 0; index < CHAIN.length; index += 1) {
        I.define(self, CHAIN[index], same);
    }

    const verbs = I.keys(VERBS);

    for (let index = 0; index < verbs.length; index += 1) {
        const spec = VERBS[verbs[index]];

        self[verbs[index]] = (...args) => {
            assert(spec, actual, args, negated);
            const goesOn = !negated && spec.about !== undefined;

            return goesOn ? assertion(spec.about(actual, args), false, {}, owner) : word;
        };
    }

    const flags = I.keys(FLAGS);

    for (let index = 0; index < flags.length; index += 1) {
        const spec = FLAGS[flags[index]];

        I.define(self, flags[index], { get: () => { assert(spec, actual, [], negated); return word; } });
    }

    return word;
}

function expect(actual) {
    return assertion(actual, false);
}
`;
