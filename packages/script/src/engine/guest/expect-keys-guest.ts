/**
 * `keys` and `members` of `expect`: what a collection holds, as a whole or in part. Needs
 * `EXPECT_GUEST`, `sameZero`, `deepEqual` and `INSPECT_GUEST`.
 */
export const EXPECT_KEYS_GUEST = String.raw`
function ownKeysIn(value) {
    const keys = I.keys(value);
    const symbols = I.getOwnPropertySymbols(value);

    for (let index = 0; index < symbols.length; index += 1) {
        if (I.isEnumerable(value, symbols[index])) {
            I.push(keys, symbols[index]);
        }
    }

    return keys;
}

const ONE_LIST = 'when testing keys against an object or an array you must give a single '
    + 'Array|Object|String argument or multiple String arguments';

// keys('a', 'b'), keys(['a', 'b']) or keys({ a, b }).
function askedKeys(flags, args) {
    const first = args[0];
    const type = typeOf(first);
    const listed = type === 'array' || type === 'object';

    if (listed && args.length > 1) {
        throw failure(flags, ONE_LIST);
    }

    if (type === 'object') {
        return I.keys(first);
    }

    return type === 'array' ? first : args;
}

function textKeys(keys) {
    const texts = [];

    for (let index = 0; index < keys.length; index += 1) {
        I.push(texts, typeof keys[index] === 'symbol' ? keys[index] : I.toText(keys[index]));
    }

    return texts;
}

function mapKeys(map) {
    const keys = [];

    I.mapForEach(map, (value, key) => { I.push(keys, key); });

    return keys;
}

function setKeys(set) {
    const keys = [];

    I.setForEach(set, (value, key) => { I.push(keys, key); });

    return keys;
}

// A map and a set take their keys as they come; any other value, its own, as text.
const KEYED = { map: mapKeys, set: setKeys };

function keysCompared(flags, args) {
    const type = typeOf(flags.actual);

    if (I.hasOwn(KEYED, type)) {
        const asked = typeOf(args[0]) === 'array' ? args[0] : args;

        return { held: KEYED[type](flags.actual), asked, adverb: flags.deep ? 'deeply ' : '' };
    }

    if (!exists(flags.actual)) {
        throw new I.TypeError('Cannot convert undefined or null to object');
    }

    return { held: ownKeysIn(flags.actual), asked: textKeys(askedKeys(flags, args)), adverb: '' };
}

function keyList(flags, asked) {
    const names = [];

    for (let index = 0; index < asked.length; index += 1) {
        I.push(names, inspectText(asked[index]));
    }

    if (names.length === 1) {
        return 'key ' + names[0];
    }

    const last = I.pop(names);

    return 'keys ' + I.join(names, ', ') + (flags.any ? ', or ' : ', and ') + last;
}

// any: one of them is there; all, the default: every one, and no other unless include was read.
function keysHold(flags, compared) {
    const equals = flags.deep ? deepEqual : sameZero;
    const found = (asked) => compared.held.some((held) => equals(asked, held));

    if (flags.any) {
        return compared.asked.some(found);
    }

    return compared.asked.every(found) && (flags.contains || compared.asked.length === compared.held.length);
}

verbWord(['keys', 'key'], -1, (flags, args) => {
    const compared = keysCompared(flags, args);

    if (compared.asked.length === 0) {
        throw failure(flags, 'keys required');
    }

    const answer = keysHold(flags, compared);
    const said = () => compared.adverb + (flags.contains ? 'contain ' : 'have ') + keyList(flags, compared.asked);

    judge(flags, answer, () => 'to ' + said(), () => 'to not ' + said());
});

// Whether the item of index is in the superset: at its place when ordered, else in one not taken.
function matched(match, item, index) {
    const { superset, equals, flags, taken } = match;

    if (flags.ordered) {
        return equals(item, superset[index]);
    }

    for (let at = 0; at < superset.length; at += 1) {
        if (!taken[at] && equals(item, superset[at])) {
            taken[at] = !flags.contains;

            return true;
        }
    }

    return false;
}

const strictly = (a, b) => a === b;

function isSubset(flags, subset) {
    const match = { superset: flags.actual, equals: flags.deep ? deepEqual : strictly, flags, taken: [] };

    if (!flags.contains && subset.length !== match.superset.length) {
        return false;
    }

    return subset.every((item, index) => matched(match, item, index));
}

function membersWords(flags, subset) {
    const order = flags.ordered ? 'ordered ' : '';

    if (flags.contains) {
        const superset = flags.ordered ? 'an ordered superset' : 'a superset';

        return 'be ' + superset + ' of ' + displayOf(subset);
    }

    return 'have the same ' + order + 'members as ' + displayOf(subset);
}

verbWord(['members'], 1, (flags, args) => {
    const subset = args[0];

    requireType(flags, 'array', flags.actual);
    requireType(flags, 'array', subset);

    judge(flags, isSubset(flags, subset),
        () => 'to ' + membersWords(flags, subset),
        () => 'to not ' + membersWords(flags, subset));
});
`;
