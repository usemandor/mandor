/**
 * The words of `expect` about one value: equality, truth, emptiness, type and what it answers
 * to. Needs `EXPECT_GUEST`, `deepEqual` and `INSPECT_GUEST`.
 */
export const EXPECT_VALUE_GUEST = String.raw`
function claimEql(flags, args) {
    const value = args[0];

    judge(flags, deepEqual(flags.actual, value),
        () => 'to deeply equal ' + displayOf(value),
        () => 'to not deeply equal ' + displayOf(value));
}

function claimEqual(flags, args) {
    const value = args[0];

    if (flags.deep) {
        claimEql(flags, args);

        return;
    }

    judge(flags, value === flags.actual,
        () => 'to equal ' + displayOf(value),
        () => 'to not equal ' + displayOf(value));
}

verbWord(['equal', 'equals', 'eq'], 1, claimEqual);
verbWord(['eql', 'eqls'], 1, claimEql);

function claimIs(flags, holds, what) {
    judge(flags, holds, 'to be ' + what, 'not to be ' + what);
}

flagWord(['ok'], (flags) => judge(flags, !!flags.actual, 'to be truthy', 'to be falsy'));
flagWord(['true'], (flags) => judge(flags, flags.actual === true, 'to be true', 'to be false'));
flagWord(['false'], (flags) => judge(flags, flags.actual === false, 'to be false', 'to be true'));
flagWord(['null'], (flags) => claimIs(flags, flags.actual === null, 'null'));
flagWord(['undefined'], (flags) => claimIs(flags, flags.actual === undefined, 'undefined'));
flagWord(['NaN'], (flags) => claimIs(flags, I.isNaN(flags.actual), 'NaN'));
flagWord(['exist', 'exists'], (flags) => judge(flags, exists(flags.actual), 'to exist', 'to not exist'));
flagWord(['finite'], (flags) => {
    const finite = typeof flags.actual === 'number' && I.isFinite(flags.actual);

    judge(flags, finite, 'to be a finite number', 'to not be a finite number');
});

const lengthOfValue = (actual) => actual.length;
const sizeOfValue = (actual) => actual.size;
const keyCountOf = (actual) => I.keys(actual).length;
const weak = (actual, flags) => {
    throw failure(flags, '.empty was passed a weak collection');
};

// How many items each kind of value holds; a value of none of these has none to count.
const ITEMS_OF = {
    array: lengthOfValue, string: lengthOfValue, map: sizeOfValue, set: sizeOfValue,
    weakmap: weak, weakset: weak,
    function: (actual, flags) => {
        throw failure(flags, I.trim('.empty was passed a function ' + (actual.name ?? '')));
    },
};

function itemsIn(flags) {
    const actual = flags.actual;
    const type = typeOf(actual);

    if (I.hasOwn(ITEMS_OF, type)) {
        return ITEMS_OF[type](actual, flags);
    }

    if (actual !== I.toObject(actual)) {
        throw failure(flags, '.empty was passed non-string primitive ' + inspectText(actual));
    }

    return keyCountOf(actual);
}

flagWord(['empty'], (flags) => judge(flags, itemsIn(flags) === 0, 'to be empty', 'not to be empty'));

// The type as written, in lower case; a type that is no text fails as it does in chai.
function typeName(type) {
    if (typeof type !== 'string') {
        const why = exists(type)
            ? 'type.toLowerCase is not a function'
            : "Cannot read properties of " + type + " (reading 'toLowerCase')";

        throw new I.TypeError(why);
    }

    return I.toLower(type);
}

function claimType(flags, args) {
    const type = typeName(args[0]);
    const article = I.indexOf('aeiou', I.charAt(type, 0)) >= 0 ? 'an ' : 'a ';

    judge(flags, typeOf(flags.actual) === type, 'to be ' + article + type, 'not to be ' + article + type);
}

chainableWord(['a', 'an'], 1, (flags) => flags, claimType);

function instanceAnswer(flags, type) {
    try {
        return flags.actual instanceof type;
    } catch (error) {
        if (!(error instanceof I.TypeError)) {
            throw error;
        }

        throw failure(flags, 'The instanceof assertion needs a constructor but ' + kindOf(type) + ' was given.');
    }
}

verbWord(['instanceof', 'instanceOf'], 1, (flags, args) => {
    const holds = instanceAnswer(flags, args[0]);
    const name = typeof args[0] === 'function' ? args[0].name : 'an unnamed constructor';

    judge(flags, holds, 'to be an instance of ' + name, 'to not be an instance of ' + name);
});

function claimOneOfDeep(flags, list) {
    const holds = list.some((item) => deepEqual(flags.actual, item));
    const said = () => 'to deeply equal one of ' + displayOf(list);

    judge(flags, holds, said, said);
}

verbWord(['oneOf'], 1, (flags, args) => {
    const list = args[0];

    requireType(flags, 'array', list);

    if (flags.contains) {
        judge(flags, list.some((item) => flags.actual.indexOf(item) > -1),
            () => 'to contain one of ' + displayOf(list),
            () => 'to not contain one of ' + displayOf(list));

        return;
    }

    if (flags.deep) {
        claimOneOfDeep(flags, list);

        return;
    }

    judge(flags, list.indexOf(flags.actual) > -1,
        () => 'to be one of ' + displayOf(list),
        () => 'to not be one of ' + displayOf(list));
});

verbWord(['respondTo', 'respondsTo'], 1, (flags, args) => {
    const method = args[0];
    const subject = flags.actual;
    const holder = typeof subject === 'function' && !flags.itself ? subject.prototype : subject;

    judge(flags, typeof holder[method] === 'function',
        () => 'to respond to ' + inspectText(method),
        () => 'to not respond to ' + inspectText(method));
});

verbWord(['satisfy', 'satisfies'], 1, (flags, args) => {
    const matcher = args[0];

    judge(flags, !!matcher(flags.actual),
        () => 'to satisfy ' + displayOf(matcher),
        () => 'to not satisfy' + displayOf(matcher));
});

verbWord(['match', 'matches'], 1, (flags, args) => {
    const pattern = args[0];

    if (typeOf(pattern) !== 'regexp') {
        throw new I.TypeError('match expects a regular expression');
    }

    judge(flags, I.exec(pattern, flags.actual) !== null,
        () => 'to match ' + I.toText(pattern),
        () => 'not to match ' + I.toText(pattern));
});

verbWord(['string'], 1, (flags, args) => {
    requireType(flags, 'string', flags.actual);

    judge(flags, I.indexOf(flags.actual, args[0]) >= 0,
        () => 'to contain ' + inspectText(args[0]),
        () => 'to not contain ' + inspectText(args[0]));
});
`;
