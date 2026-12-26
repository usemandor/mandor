/**
 * `console` of the script, and `show`, the one way the guest turns a value into a line of text:
 * vars use it too. A value that cannot be shown does not break the run: it shows as what it is.
 * A `Map`, a `Set`, a regex and a `BigInt` show what they hold, which JSON would not write.
 * A line longer than `LINE_UNITS` UTF-16 units is cut here, only so a huge line costs no memory:
 * a unit is at least one byte of UTF-8, so a line that fits the limit in bytes is never cut, and
 * main makes the real cut, in bytes. Needs `I`, `OUT`, `LINE_UNITS` and `CUT_MARK`.
 */
export const CONSOLE_GUEST = String.raw`
// The number of a BigInt when one holds it exactly, else its digits.
function numberOf(value) {
    const number = I.Number(value);

    return I.isSafeInteger(number) ? number : I.toText(value);
}

// What a Map or a Set holds, as a list: the entries of the one, the items of the other.
function listOf(collection, paired) {
    const list = [];

    collection.forEach((value, key) => { I.push(list, paired ? [key, value] : value); });

    return list;
}

// What JSON would write as an empty object, or refuse, written as what it holds.
function contentsOf(item) {
    if (typeof item === 'bigint') {
        return numberOf(item);
    }

    const type = typeOf(item);

    if (type === 'map' || type === 'set') {
        return listOf(item, type === 'map');
    }

    return type === 'regexp' ? I.toText(item) : item;
}

function safeJson(value) {
    // The objects being written, as the script has them and as they are written, root first.
    const originals = [];
    const writing = [];

    return I.stringify(value, function (key, item) {
        if (typeof item !== 'object' || item === null) {
            return contentsOf(item);
        }

        while (writing.length > 0 && writing[writing.length - 1] !== this) {
            I.pop(writing);
            I.pop(originals);
        }

        for (let index = 0; index < originals.length; index += 1) {
            if (originals[index] === item) {
                return '[Circular]';
            }
        }

        const shape = contentsOf(item);

        I.push(originals, item);
        I.push(writing, shape);

        return shape;
    });
}

function textOf(value) {
    if (typeOf(value) === 'regexp') {
        return I.toText(value);
    }

    if (typeof value === 'object' && value !== null) {
        if (typeof value.stack === 'string' && typeof value.message === 'string') {
            return I.toText(value.name) + ': ' + value.message;
        }

        const json = safeJson(value);

        if (json !== undefined) {
            return json;
        }
    }

    return I.toText(value);
}

function show(value) {
    if (typeof value === 'string') {
        return value;
    }

    try {
        return textOf(value);
    } catch {
        try {
            return I.toText(value);
        } catch {
            return '[unprintable]';
        }
    }
}

function cut(text) {
    return text.length > LINE_UNITS ? I.slice(text, 0, LINE_UNITS) + CUT_MARK : text;
}

function write(level, args) {
    const parts = [];

    for (let index = 0; index < args.length; index += 1) {
        I.push(parts, show(args[index]));
    }

    I.push(OUT.logs, { level, text: cut(I.join(parts, ' ')) });
}

const consoleApi = {
    log(...args) { write('log', args); },
    info(...args) { write('info', args); },
    warn(...args) { write('warn', args); },
    error(...args) { write('error', args); },
};
`;
