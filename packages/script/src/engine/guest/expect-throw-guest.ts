/**
 * `expect(fn).to.throw`: what a function throws, by its class, its instance and its message. The
 * chain goes on about what was thrown. Needs `EXPECT_GUEST` and `INSPECT_GUEST`.
 */
export const EXPECT_THROW_GUEST = String.raw`
function thrownFrom(run) {
    try {
        run();

        return undefined;
    } catch (error) {
        return error;
    }
}

function constructorName(value) {
    if (value instanceof I.Error) {
        return value.constructor.name;
    }

    if (typeof value === 'function') {
        return value.name || new value().name || '';
    }

    return value;
}

const textOrName = (value) => (value instanceof I.Error ? I.toText(value) : constructorName(value));

function thrownText(error) {
    if (typeof error === 'string') {
        return error;
    }

    return error && textOrName(error);
}

// What the message names as expected: the instance, the name of the class, or an error.
function claimThrown(flags, wanted, caught) {
    const named = () => {
        if (wanted instanceof I.Error) {
            return displayOf(I.toText(wanted));
        }

        return wanted ? constructorName(wanted) : 'an error';
    };

    judge(flags, !!caught,
        () => 'to throw ' + named(),
        () => 'to not throw an error but ' + displayOf(thrownText(caught)) + ' was thrown');
}

// Fails one way or the other, as the chain says: with not, when it matched.
function mismatch(flags, expected, actual, detail) {
    const verb = flags.negate ? detail.not : detail.is;

    judge(flags, flags.negate, () => verb(expected, actual), () => verb(expected, actual));
}

const notThrown = {
    is: (expected, actual) => 'to throw ' + displayOf(expected) + ' but ' + displayOf(actual) + ' was thrown',
    not: (expected, actual) => 'to not throw ' + displayOf(expected) + (actual === undefined ? '' : ' but ' + displayOf(actual) + ' was thrown'),
};

function sameClass(caught, wanted) {
    if (wanted instanceof I.Error) {
        return caught.constructor === wanted.constructor || caught instanceof wanted.constructor;
    }

    const isError = wanted === I.Error || wanted.prototype instanceof I.Error;

    return isError && (caught.constructor === wanted || caught instanceof wanted);
}

// With not and both a class and a message, it fails only when both match.
function compareInstance(flags, throwing) {
    const { wanted, caught, both } = throwing;

    if (!(wanted instanceof I.Error) || (caught === wanted) !== flags.negate) {
        return;
    }

    if (both && flags.negate) {
        throwing.matched += 1;

        return;
    }

    const detail = { is: notThrown.is, not: (expected) => 'to not throw ' + displayOf(expected) };

    mismatch(flags, I.toText(wanted), I.toText(caught), detail);
}

function compareClass(flags, throwing) {
    const { wanted, caught, both } = throwing;

    if (sameClass(caught, wanted) !== flags.negate) {
        return;
    }

    if (both && flags.negate) {
        throwing.matched += 1;

        return;
    }

    mismatch(flags, textOrName(wanted), textOrName(caught), notThrown);
}

function messageOf(error) {
    if (error && error.message) {
        return error.message;
    }

    return typeof error === 'string' ? error : '';
}

function sameMessage(caught, matcher) {
    const text = typeof caught === 'string' ? caught : caught.message;

    if (typeOf(matcher) === 'regexp') {
        return I.exec(matcher, text) !== null;
    }

    return typeof matcher === 'string' && I.indexOf(text, matcher) >= 0;
}

function compareMessage(flags, throwing) {
    const { matcher, caught, both } = throwing;
    const placeholder = typeOf(matcher) === 'regexp' ? 'matching' : 'including';

    if (sameMessage(caught, matcher) !== flags.negate) {
        return;
    }

    if (both && flags.negate) {
        throwing.messageMatched = true;

        return;
    }

    mismatch(flags, matcher, messageOf(caught), {
        is: (expected, actual) => 'to throw error ' + placeholder + ' ' + displayOf(expected) + ' but got ' + displayOf(actual),
        not: (expected) => 'to throw error not ' + placeholder + ' ' + displayOf(expected),
    });
}

// throw(errorLike?, matcher?): a text or a pattern alone is the matcher.
function throwingOf(args, caught) {
    const alone = typeOf(args[0]) === 'regexp' || typeof args[0] === 'string';
    const wanted = alone ? null : args[0];
    const matcher = alone ? args[0] : args[1];
    const nothingAsked = wanted === undefined && matcher === undefined;

    return { wanted, matcher, caught, nothingAsked, both: !!(wanted && matcher), matched: 0, messageMatched: false };
}

function compareThrown(flags, throwing) {
    const { wanted, caught, matcher } = throwing;

    if (wanted && caught) {
        compareInstance(flags, throwing);
        compareClass(flags, throwing);
    }

    if (caught && matcher !== undefined && matcher !== null) {
        compareMessage(flags, throwing);
    }

    if (throwing.matched > 0 && throwing.messageMatched) {
        mismatch(flags, textOrName(wanted), textOrName(caught), notThrown);
    }
}

verbWord(['throw', 'throws', 'Throw'], 2, (flags, args) => {
    requireType(flags, 'function', flags.actual);

    const throwing = throwingOf(args, thrownFrom(flags.actual));

    if (throwing.nothingAsked || !flags.negate) {
        claimThrown(flags, throwing.wanted, throwing.caught);
    }

    compareThrown(flags, throwing);

    return { ...flags, actual: throwing.caught };
});
`;
