/**
 * `expect(value)`: the assertions of chai 4, the one of Postman, written for the guest. Each word
 * answers a new assertion with the flags read so far, so the chain reads as in chai. A word there
 * is none for throws, so a case that names one never passes without having looked. This is the
 * ground the words stand on; the `EXPECT_*_GUEST` after it define them. Needs `I`, `show`,
 * `typeOf` and `INSPECT_GUEST`.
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

// How a value reads in the messages of mandor.response.to, as chai-postman words them.
function repr(value) {
    const text = fullRepr(value);

    return text.length > 80 ? I.slice(text, 0, 80) + CUT : text;
}

const exists = (actual) => actual !== null && actual !== undefined;

// What the language itself reads of any value: reading one is no mistake of the script.
const SILENT = { then: 1, catch: 1, toJSON: 1, inspect: 1, toString: 1, valueOf: 1, constructor: 1, stack: 1 };

// The words of self and of shared, and only those: any other throws, instead of reading
// undefined and passing.
function guarded(self, owner, shared = SILENT) {
    const knows = (target, key) => I.hasOwn(target, key) || I.hasOwn(shared, key) || I.hasOwn(SILENT, key);
    const get = (target, key) => {
        if (typeof key === 'string' && !knows(target, key)) {
            throw new I.Error(owner + ' has no ' + I.stringify(key));
        }

        return target[key];
    };

    return new I.Proxy(self, { get });
}

// The words of every assertion of expect, and what each assertion has read so far.
const WORDS = {};
const READ = new I.WeakMap();
// The words that are read or called, by name.
const CHAINABLE = {};

function flagsOf(actual, message, owner = 'mandor.expect') {
    return {
        actual, message, owner, negate: false, deep: false, nested: false, own: false,
        ordered: false, any: false, all: false, itself: false, contains: false, doLength: false,
    };
}

// An assertion with these flags: an object, or the function a word read or called is.
function wordOf(flags, call) {
    const target = call === undefined ? I.create(WORDS) : call;
    const word = guarded(target, flags.owner, WORDS);

    if (call !== undefined) {
        I.setPrototypeOf(call, WORDS);
        I.define(call, 'length', { get: () => CHAINABLE.length(flags) });
    }

    I.mapSet(READ, target, { flags, word });

    return word;
}

function defineWord(name, read) {
    I.define(WORDS, name, { get() { return read(I.mapGet(READ, this)); } });
}

function defineAll(names, read) {
    for (let index = 0; index < names.length; index += 1) {
        defineWord(names[index], read);
    }
}

// A word that changes a flag of what follows.
function modifier(name, changes) {
    defineWord(name, (entry) => wordOf({ ...entry.flags, ...changes }));
}

// A word that asserts when it is read.
function flagWord(names, assert) {
    defineAll(names, (entry) => {
        assert(entry.flags);

        return entry.word;
    });
}

// The message of a word, if given, stays for the rest of the chain.
function withMessage(flags, message) {
    return message ? { ...flags, message } : flags;
}

// A word that is called, its message at args[at]. assert answers the flags the chain goes on
// with, when they are not the same.
function verbWord(names, at, assert) {
    defineAll(names, (entry) => (...args) => {
        const flags = withMessage(entry.flags, args[at]);

        return wordOf(assert(flags, args) ?? flags);
    });
}

// A word read or called: reading it may change the flags, calling it asserts.
function chainableWord(names, at, read, assert) {
    const chainable = (before) => {
        const flags = read(before);
        const call = (...args) => {
            const next = withMessage(flags, args[at]);

            return wordOf(assert(next, args) ?? next);
        };

        return wordOf(flags, call);
    };

    defineAll(names, (entry) => chainable(entry.flags));

    for (let index = 0; index < names.length; index += 1) {
        CHAINABLE[names[index]] = chainable;
    }
}

function failure(flags, text) {
    const error = new I.Error(flags.message ? flags.message + ': ' + text : text);

    error.name = 'AssertionError';

    return error;
}

// Fails when holds says the opposite of what the chain asks. The words after 'expected X ' are
// texts, or functions that write them: a value is only read to say why it failed.
function judge(flags, holds, positive, negative) {
    if (holds !== flags.negate) {
        return;
    }

    const said = flags.negate ? negative : positive;

    throw failure(flags, 'expected ' + displayOf(flags.actual) + ' ' + (typeof said === 'function' ? said() : said));
}

// The assertion chai makes inside a word: the same subject and message, no other flag.
function plain(flags, actual) {
    return flagsOf(actual, flags.message, flags.owner);
}

function requireType(flags, type, actual) {
    const article = I.indexOf('aeiou', I.charAt(type, 0)) >= 0 ? 'an ' : 'a ';

    judge(plain(flags, actual), typeOf(actual) === type, 'to be ' + article + type, 'not to be ' + article + type);
}

const CHAIN = [
    'to', 'be', 'been', 'is', 'and', 'that', 'has', 'have', 'with', 'which', 'at', 'of', 'same',
    'but', 'does', 'still', 'also',
];

defineAll(CHAIN, (entry) => entry.word);
modifier('not', { negate: true });
modifier('deep', { deep: true });
modifier('nested', { nested: true });
modifier('own', { own: true });
modifier('ordered', { ordered: true });
modifier('any', { any: true, all: false });
modifier('all', { all: true, any: false });
modifier('itself', { itself: true });

// The words of an assertion of actual for mandor.response.to, on call.
function assertion(actual, negated, call, owner) {
    return wordOf({ ...flagsOf(actual, undefined, owner), negate: negated }, call);
}

function expect(actual, message) {
    return wordOf(flagsOf(actual, message));
}

// expect.fail(message), or (actual, expected, message).
I.define(expect, 'fail', {
    value: (...args) => {
        const message = args.length < 2 ? args[0] : args[2];
        const error = new I.Error(message || 'expect.fail()');

        error.name = 'AssertionError';
        throw error;
    },
});
`;
