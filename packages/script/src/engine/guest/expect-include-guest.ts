/**
 * `include` of `expect`: a part of a text, an item of a collection or the pairs of an object.
 * Needs `EXPECT_GUEST`, `claimProperty`, `deepEqual`, `listHas` and `INSPECT_GUEST`.
 */
export const EXPECT_INCLUDE_GUEST = String.raw`
const sameZero = (a, b) => a === b || (I.isNaN(a) && I.isNaN(b));

function anyOf(items, forEach, item, equals) {
    let found = false;

    forEach(items, (value) => { found = found || equals(value, item); });

    return found;
}

const inArray = (array, item, deep) => (deep ? array.some((each) => deepEqual(each, item)) : listHas(array, item));

// Whether each kind of collection holds the item; any other value is read by its pairs.
const SEARCHED = {
    string: (flags, item) => I.indexOf(flags.actual, item) >= 0,
    array: (flags, item) => inArray(flags.actual, item, flags.deep),
    map: (flags, item) => anyOf(flags.actual, I.mapForEach, item, flags.deep ? deepEqual : sameZero),
    set: (flags, item) => (flags.deep
        ? anyOf(flags.actual, I.setForEach, item, deepEqual)
        : flags.actual.has(item)),
    weakset: (flags, item) => {
        if (flags.deep) {
            throw failure(flags, 'unable to use .deep.include with WeakSet');
        }

        return flags.actual.has(item);
    },
};

function assertPairs(flags, item) {
    if (item !== I.toObject(item)) {
        const types = typeOf(flags.actual) + ' and ' + typeOf(item);

        throw failure(flags, 'the given combination of arguments (' + types + ') is invalid for this assertion. '
            + 'You can use an array, a map, an object, a set, a string, or a weakset instead of a ' + typeOf(item));
    }
}

// include of an object: each pair is a property. With not, it fails only when every one is there.
function claimPairs(flags, item) {
    assertPairs(flags, item);

    const names = I.keys(item);
    const all = flags.negate && names.length > 1;
    const failures = [];

    for (let index = 0; index < names.length; index += 1) {
        claimPair(flags, [names[index], item[names[index]]], all ? failures : undefined);
    }

    if (all && failures.length === names.length) {
        throw failures[0];
    }
}

function claimPair(flags, pair, failures) {
    try {
        claimProperty(flags, pair);
    } catch (error) {
        if (failures === undefined || error.name !== 'AssertionError') {
            throw error;
        }

        I.push(failures, error);
    }
}

function claimIncluded(flags, args) {
    const item = args[0];
    const type = typeOf(flags.actual);

    if (!I.hasOwn(SEARCHED, type)) {
        claimPairs(flags, item);

        return;
    }

    const label = flags.deep ? 'deep include ' : 'include ';

    judge(flags, SEARCHED[type](flags, item),
        () => 'to ' + label + inspectText(item),
        () => 'to not ' + label + inspectText(item));
}

chainableWord(['include', 'includes', 'contain', 'contains'], 1,
    (flags) => ({ ...flags, contains: true }), claimIncluded);
`;
