/**
 * `show`, the one way the guest turns a value into a text, which variables use too; `display`,
 * the one of the console, which also names what JSON would leave out (`undefined`, a function, a
 * symbol) and the errors inside a value; and `write`, which adds a line to the console. A value
 * that cannot be shown does not break the run: it shows as what it is. A `Map`, a `Set`, a regex
 * and a `BigInt` show what they hold, which JSON would not write. A line longer than
 * `LINE_UNITS` UTF-16 units is cut here, only so a huge line costs no memory: a unit is at least
 * one byte of UTF-8, so a line that fits the limit in bytes is never cut, and main makes the real
 * cut, in bytes. Needs `I`, `OUT`, `LINE_UNITS` and `CUT_MARK`.
 */
export const CONSOLE_GUEST = String.raw`
const HIDDEN = '[redacted]';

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

// The buffers of signatures made of a secret: their bytes are one more spelling of them, which
// no main can find in a list of numbers, so the console writes none, however they are viewed.
const secretBuffers = new I.WeakMap();

function holdsSecretBytes(value) {
    if (typeof value !== 'object' || value === null) {
        return false;
    }

    return I.mapGet(secretBuffers, I.isView(value) ? value.buffer : value) === true;
}

// What a replaced value leaves in the JSON until it is written over: two characters of private use.
const MARK_OPEN = '\uE000\uE001';
const MARK_CLOSE = '\uE001\uE000';

// What JSON writes nothing for, or an error it writes as an empty object, as the console names it.
function namedOf(item) {
    if (item === undefined) {
        return 'undefined';
    }

    if (typeof item === 'symbol') {
        return I.toText(item);
    }

    if (typeof item === 'function') {
        return item.name === '' ? '[Function]' : '[Function ' + item.name + ']';
    }

    return undefined;
}

function markOf(marks, text) {
    I.push(marks, text);

    return MARK_OPEN + (marks.length - 1) + MARK_CLOSE;
}

// A value that holds no other, or one the console names, as the replacer writes it.
function leafOf(item, marks) {
    const named = marks === undefined ? undefined : namedOf(item);

    return named === undefined ? contentsOf(item) : markOf(marks, named);
}

function isNestedError(item, marks) {
    return marks !== undefined && I.tag(item) === '[object Error]';
}

// The JSON of a value. With a list of marks it is the one of the console, which fills it.
function safeJson(value, marks) {
    // The objects being written, as the script has them and as they are written, root first.
    const originals = [];
    const writing = [];

    return I.stringify(value, function (key, item) {
        if (typeof item !== 'object' || item === null) {
            return leafOf(item, marks);
        }

        if (marks !== undefined && holdsSecretBytes(item)) {
            return markOf(marks, HIDDEN);
        }

        if (isNestedError(item, marks)) {
            return I.toText(item.name) + ': ' + item.message;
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

// Each mark written over with what it stands for; they come in the order the JSON holds them.
function unmarked(json, marks) {
    const parts = [];
    let from = 0;

    for (let index = 0; index < marks.length; index += 1) {
        const mark = '"' + MARK_OPEN + index + MARK_CLOSE + '"';
        const at = I.indexOf(json, mark, from);

        if (at >= 0) {
            I.push(parts, I.slice(json, from, at), marks[index]);
            from = at + mark.length;
        }
    }

    I.push(parts, I.slice(json, from));

    return I.join(parts, '');
}

function textOf(value, marks) {
    if (typeOf(value) === 'regexp') {
        return I.toText(value);
    }

    if (typeof value === 'object' && value !== null) {
        if (typeof value.stack === 'string' && typeof value.message === 'string') {
            return I.toText(value.name) + ': ' + value.message;
        }

        const json = safeJson(value, marks);

        if (json !== undefined) {
            return marks === undefined ? json : unmarked(json, marks);
        }
    }

    return I.toText(value);
}

// A value as text; one that cannot be read shows as what it is.
function rendered(value, marks) {
    if (typeof value === 'string') {
        return value;
    }

    try {
        return textOf(value, marks);
    } catch {
        try {
            return I.toText(value);
        } catch {
            return '[unprintable]';
        }
    }
}

// The digests of mandor.crypto, which are their hex where a value is wanted as text: each with
// what reads it.
const digests = new I.WeakMap();

function show(value) {
    const readHex = I.mapGet(digests, value);

    return readHex === undefined ? rendered(value) : readHex();
}

function display(value) {
    return rendered(value, []);
}

function cut(text) {
    return text.length > LINE_UNITS ? I.slice(text, 0, LINE_UNITS) + CUT_MARK : text;
}

// How far in a line of the console starts: two spaces for each open group. Only the start of a
// line moves: spaces written after each break of a value would keep main from finding a secret in it.
let indent = '';

function shift(levels) {
    indent = levels > 0 ? indent + '  ' : I.slice(indent, 0, -2);
}

function write(level, args) {
    const parts = [];

    for (let index = 0; index < args.length; index += 1) {
        I.push(parts, display(args[index]));
    }

    I.push(OUT.logs, { level, text: cut(indent + I.join(parts, ' ')) });
}
`;
