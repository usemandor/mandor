type Fields = Record<string, unknown>;

function isFields(value: unknown): value is Fields {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sameList(one: readonly unknown[], other: readonly unknown[]): boolean {
    return one.length === other.length && one.every((each, at) => sameDraft(each, other[at]));
}

/** The keys that say something: one with no value writes nothing to the file. */
function saidKeys(fields: Fields): string[] {
    return Object.keys(fields).filter((key) => fields[key] !== undefined);
}

function sameFields(one: Fields, other: Fields): boolean {
    const keys = saidKeys(one);

    return (
        keys.length === saidKeys(other).length &&
        keys.every((key) => Object.hasOwn(other, key) && sameDraft(one[key], other[key]))
    );
}

/**
 * Whether a draft says what the file holds. It runs on every key pressed, so it writes nothing
 * out: what an edit did not touch is the same object and is not walked, and the first difference
 * answers.
 */
export function sameDraft(one: unknown, other: unknown): boolean {
    if (one === other) {
        return true;
    }

    if (Array.isArray(one) && Array.isArray(other)) {
        return sameList(one, other);
    }

    return isFields(one) && isFields(other) && sameFields(one, other);
}
