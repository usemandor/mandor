/**
 * The words of `expect` about numbers, dates and lengths: the bounds, `within`, `closeTo` and
 * `lengthOf`. Needs `EXPECT_GUEST`, `INSPECT_GUEST` and the `claimProperty` of
 * `EXPECT_MEMBER_GUEST`.
 */
export const EXPECT_NUMBER_GUEST = String.raw`
const HOLDS_ITEMS = { map: 'size', set: 'size' };

// The length or size the chain asks about, after length: a map and a set have a size.
function measured(flags) {
    const type = typeOf(flags.actual);
    const word = I.hasOwn(HOLDS_ITEMS, type) ? HOLDS_ITEMS[type] : 'length';

    if (word === 'length') {
        claimProperty(plain(flags, flags.actual), ['length']);
    }

    return { word, count: flags.actual[word] };
}

// A value that is neither a number nor a date cannot be above or below anything.
function unordered(flags) {
    const actual = flags.actual;
    const shown = typeOf(actual) === 'string' ? "'" + actual + "'" : actual;

    return failure(flags, 'expected ' + shown + ' to be a number or a date');
}

function assertOrdered(flags, limit, word) {
    const type = typeOf(flags.actual);
    const limitType = typeOf(limit);

    if (!flags.doLength && type === 'date' && limitType !== 'date') {
        throw failure(flags, 'the argument to ' + word + ' must be a date');
    }

    if (limitType !== 'number' && (flags.doLength || type === 'number')) {
        throw failure(flags, 'the argument to ' + word + ' must be a number');
    }

    if (!flags.doLength && type !== 'date' && type !== 'number') {
        throw unordered(flags);
    }
}

// Each bound: its test, how a number reads against it, and how a length does when it may not hold.
const BOUNDS = {
    above: { holds: (value, limit) => value > limit, is: 'above', isNot: 'at most', sizeNot: ['to not have a ', 'above'] },
    least: { holds: (value, limit) => value >= limit, is: 'at least', isNot: 'below', sizeNot: ['to have a ', 'below'] },
    below: { holds: (value, limit) => value < limit, is: 'below', isNot: 'at least', sizeNot: ['to not have a ', 'below'] },
    most: { holds: (value, limit) => value <= limit, is: 'at most', isNot: 'above', sizeNot: ['to have a ', 'above'] },
};

function claimSize(flags, bound, spec, limit) {
    const size = measured(flags);

    judge(flags, spec.holds(size.count, limit),
        () => 'to have a ' + size.word + ' ' + spec.is + ' ' + displayOf(limit) + ' but got ' + displayOf(size.count),
        () => spec.sizeNot[0] + size.word + ' ' + spec.sizeNot[1] + ' ' + displayOf(limit));
}

function claimBound(flags, bound, limit) {
    const spec = BOUNDS[bound];
    const type = typeOf(flags.actual);

    if (flags.doLength && !I.hasOwn(HOLDS_ITEMS, type)) {
        claimProperty(plain(flags, flags.actual), ['length']);
    }

    assertOrdered(flags, limit, bound);

    if (flags.doLength) {
        claimSize(flags, bound, spec, limit);

        return;
    }

    judge(flags, spec.holds(flags.actual, limit),
        () => 'to be ' + spec.is + ' ' + displayOf(limit),
        () => 'to be ' + spec.isNot + ' ' + displayOf(limit));
}

verbWord(['above', 'gt', 'greaterThan'], 1, (flags, args) => claimBound(flags, 'above', args[0]));
verbWord(['least', 'gte', 'greaterThanOrEqual'], 1, (flags, args) => claimBound(flags, 'least', args[0]));
verbWord(['below', 'lt', 'lessThan'], 1, (flags, args) => claimBound(flags, 'below', args[0]));
verbWord(['most', 'lte', 'lessThanOrEqual'], 1, (flags, args) => claimBound(flags, 'most', args[0]));

const areBoth = (type, start, end) => typeOf(start) === type && typeOf(end) === type;

function assertRangeEnds(flags, start, end) {
    const type = typeOf(flags.actual);

    if (!flags.doLength && type === 'date' && !areBoth('date', start, end)) {
        throw failure(flags, 'the arguments to within must be dates');
    }

    if (!areBoth('number', start, end) && (flags.doLength || type === 'number')) {
        throw failure(flags, 'the arguments to within must be numbers');
    }

    if (!flags.doLength && type !== 'date' && type !== 'number') {
        throw unordered(flags);
    }
}

// How the message writes the range: dates as their ISO text.
function rangeText(start, end) {
    return areBoth('date', start, end) ? start.toISOString() + '..' + end.toISOString() : start + '..' + end;
}

function claimRange(flags, start, end) {
    const range = rangeText(start, end);

    if (!flags.doLength) {
        judge(flags, flags.actual >= start && flags.actual <= end, 'to be within ' + range, 'to not be within ' + range);

        return;
    }

    const size = measured(flags);
    const inside = size.count >= start && size.count <= end;

    judge(flags, inside, 'to have a ' + size.word + ' within ' + range, 'to not have a ' + size.word + ' within ' + range);
}

verbWord(['within'], 2, (flags, args) => {
    if (flags.doLength && !I.hasOwn(HOLDS_ITEMS, typeOf(flags.actual))) {
        claimProperty(plain(flags, flags.actual), ['length']);
    }

    assertRangeEnds(flags, args[0], args[1]);
    claimRange(flags, args[0], args[1]);
});

verbWord(['closeTo', 'approximately'], 2, (flags, args) => {
    const expected = args[0];
    const delta = args[1];

    requireType(flags, 'number', flags.actual);

    if (typeof expected !== 'number' || typeof delta !== 'number') {
        const why = delta === undefined ? ', and a delta is required' : '';

        throw failure(flags, 'the arguments to closeTo or approximately must be numbers' + why);
    }

    const range = expected + ' +/- ' + delta;

    judge(flags, I.abs(flags.actual - expected) <= delta, 'to be close to ' + range, 'not to be close to ' + range);
});

function claimLength(flags, args) {
    const expected = args[0];
    const size = measured(flags);

    judge(flags, size.count == expected,
        () => 'to have a ' + size.word + ' of ' + displayOf(expected) + ' but got ' + displayOf(size.count),
        () => 'to not have a ' + size.word + ' of ' + displayOf(size.count));
}

chainableWord(['lengthOf', 'length'], 1, (flags) => ({ ...flags, doLength: true }), claimLength);
`;
