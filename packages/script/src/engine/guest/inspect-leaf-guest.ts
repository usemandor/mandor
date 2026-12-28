/**
 * How a value with nothing inside to walk reads in a message: a number, a text, a function, a date
 * or a regular expression. Needs `I` and `INSPECT_LIST_GUEST`.
 */
export const INSPECT_LEAF_GUEST = String.raw`
function numberText(number, options) {
    if (I.isNaN(number)) {
        return 'NaN';
    }

    if (number === 0) {
        return 1 / number > 0 ? '+0' : '-0';
    }

    return number === Infinity || number === -Infinity ? I.toText(number) : trimmed(number, options.truncate);
}

function bigintText(number, options) {
    const digits = trimmed(number, options.truncate - 1);

    return digits === CUT ? digits : digits + 'n';
}

// The code units chai escapes in a string: the controls, the quote and the invisible ones.
const ESCAPED = [
    [0, 31], [39, 39], [127, 159], [173, 173], [1536, 1540], [1807, 1807], [6068, 6069],
    [8204, 8207], [8232, 8239], [8288, 8303], [65279, 65279], [65520, 65535],
];
const ESCAPES = { '\b': '\\b', '\t': '\\t', '\n': '\\n', '\f': '\\f', '\r': '\\r', "'": "\\'" };

function escaped(character) {
    const code = I.charCodeAt(character, 0);
    let listed = false;

    for (let index = 0; index < ESCAPED.length; index += 1) {
        listed = listed || (code >= ESCAPED[index][0] && code <= ESCAPED[index][1]);
    }

    if (!listed) {
        return character;
    }

    if (I.hasOwn(ESCAPES, character)) {
        return ESCAPES[character];
    }

    return '\\u' + I.slice('0000' + I.numberText(code, 16), -4);
}

// Only the start of a long text can show: the rest is not worth reading.
function stringText(string, options) {
    const text = I.toText(string);
    const shown = text.length < INSPECT_LIMIT * 2 || shownWhole(text) ? text.length : INSPECT_LIMIT * 2;
    let out = '';

    for (let index = 0; index < shown; index += 1) {
        out += escaped(I.charAt(text, index));
    }

    return "'" + trimmed(out, options.truncate - 2) + "'";
}

function functionText(value, options) {
    const name = value.name;

    return name ? '[Function ' + trimmed(name, options.truncate - 11) + ']' : '[Function]';
}

function dateText(date, options) {
    const json = date.toJSON();

    if (json === null) {
        return 'Invalid Date';
    }

    const parts = I.split(I.toText(json), 'T');

    return parts[0] + 'T' + trimmed(parts[1], options.truncate - parts[0].length - 1);
}

function regexpText(value, options) {
    const flags = I.split(I.toText(value), '/')[2];

    return '/' + trimmed(value.source, options.truncate - (2 + flags.length)) + '/' + flags;
}
`;
