/**
 * `mandor.variables` of the script. It reads the variables of the snapshot and writes none: `set` leaves an
 * effect for main to judge, and shows the value to the reads that follow. A secret is in the
 * snapshot as a name alone, so there is no value here to give. `replaceIn` asks the host for the
 * built-in variables, which give way to a variable of the same name. Needs `I`, `SNAPSHOT`,
 * `DYNAMIC_NAME`, `OUT` and `show`.
 */
export const VARIABLES_GUEST = String.raw`
const known = I.create(null);
const written = I.create(null);
const warned = I.create(null);
const HOST_DYNAMIC = globalThis[DYNAMIC_NAME];

delete globalThis[DYNAMIC_NAME];

for (let index = 0; index < SNAPSHOT.variables.length; index += 1) {
    known[SNAPSHOT.variables[index].name] = SNAPSHOT.variables[index];
}

function keep(name) {
    const found = known[name];

    if (found !== undefined && found.withheld === true && warned[name] === undefined) {
        warned[name] = true;
        noticeLine('secret-unreadable', { name });
    }

    return found;
}

function valueOfName(name) {
    const found = keep(name);

    return found === undefined || found.withheld === true ? undefined : found.value;
}

function setVar(name, value) {
    const key = I.toText(name);
    const text = show(value);
    const effect = written[key];

    known[key] = { name: key, value: text };

    if (effect === undefined) {
        written[key] = { kind: 'var', name: key, value: text };
        I.push(OUT.effects, written[key]);
    } else {
        effect.value = text;
    }
}

// The built-in variables one text names, made when it first needs one: the same value all along it.
function builtInOf(source) {
    let values;

    return (name) => {
        values = values || I.parse(HOST_DYNAMIC(source));

        return I.hasOwn(values, name) ? values[name] : undefined;
    };
}

// The rule of a send, which the guest cannot import: an odd run of backslashes before the braces
// keeps them as text and spends one. A test holds both to the same answers.
function escapedAt(source, index) {
    let before = index;

    while (before > 0 && source[before - 1] === '\\') {
        before -= 1;
    }

    return (index - before) % 2 === 1;
}

function placeholderText(raw, builtIn) {
    const name = I.slice(raw, 2, -2);
    const found = known[name];

    if (found !== undefined) {
        return found.withheld === true ? raw : found.value;
    }

    const made = builtIn(name);

    return made === undefined ? raw : made;
}

function replaceIn(text) {
    const source = I.toText(text);
    const placeholder = /\{\{[^\s{}]+\}\}/g;
    const builtIn = builtInOf(source);
    let out = '';
    let cursor = 0;

    for (let match = I.exec(placeholder, source); match !== null; match = I.exec(placeholder, source)) {
        const literal = escapedAt(source, match.index);
        const filled = literal ? match[0] : placeholderText(match[0], builtIn);

        out += I.slice(source, cursor, literal ? match.index - 1 : match.index) + filled;
        cursor = match.index + match[0].length;
    }

    return out + I.slice(source, cursor);
}

const variablesApi = {
    get(name) { return valueOfName(I.toText(name)); },
    set(name, value) { setVar(name, value); },
    has(name) { return known[I.toText(name)] !== undefined; },
    replaceIn(text) { return replaceIn(text); },
};
`;
