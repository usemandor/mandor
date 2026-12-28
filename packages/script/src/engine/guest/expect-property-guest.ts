/**
 * `property` of `expect`, by name or by path as chai reads it with `nested`. The chain goes on
 * about the value of the property. Needs `EXPECT_GUEST`, `deepEqual` and `INSPECT_GUEST`.
 */
export const EXPECT_PROPERTY_GUEST = String.raw`
// The keys of a path as chai reads it: 'a.b[0].c' is a, b, 0, c. A backslash keeps a dot or a
// bracket in the name.
function pathKeys(path) {
    const scan = { parts: [], part: '' };

    for (let index = 0; index < path.length; index += 1) {
        readPath(scan, path, index);
    }

    I.push(scan.parts, scan.part);

    const keys = [];

    for (let index = 0; index < scan.parts.length; index += 1) {
        keepKey(keys, scan.parts[index]);
    }

    return keys;
}

function readPath(scan, path, index) {
    const character = I.charAt(path, index);
    const free = index === 0 || I.charAt(path, index - 1) !== '\\';

    if (character === '.' && free) {
        I.push(scan.parts, scan.part);
        scan.part = '';

        return;
    }

    if (character === '[' && free && index > 0) {
        I.push(scan.parts, scan.part);
        scan.part = '';
    }

    scan.part += character;
}

// The names a path never reaches.
const UNREACHED = { constructor: 1, __proto__: 1, prototype: 1 };

function keepKey(keys, part) {
    if (part === '') {
        return;
    }

    if (I.hasOwn(UNREACHED, part)) {
        I.push(keys, null);

        return;
    }

    const index = I.exec(/^\[(\d+)\]$/, part);

    I.push(keys, index === null ? unescaped(part) : index[1]);
}

function unescaped(part) {
    let name = part;
    const marks = ['.', '[', ']'];

    for (let index = 0; index < marks.length; index += 1) {
        name = I.join(I.split(name, '\\' + marks[index]), marks[index]);
    }

    return name;
}

const reaches = (holder, key) => exists(holder) && key !== null && key in I.toObject(holder);

function pathValue(subject, path) {
    const keys = pathKeys(path);
    let holder = subject;
    let value = subject;

    for (let index = 0; index < keys.length; index += 1) {
        holder = value;
        value = reaches(holder, keys[index]) ? holder[keys[index]] : undefined;
    }

    return { has: keys.length > 0 && reaches(holder, keys[keys.length - 1]), value };
}

// What a property is read with: by path, only an own one, or any.
function propertyAt(flags, name) {
    const subject = flags.actual;

    if (flags.nested) {
        return pathValue(subject, name);
    }

    const has = flags.own ? I.hasOwn(I.toObject(subject), name) : name in I.toObject(subject);

    return { has, value: subject[name] };
}

const PROPERTY_NAMES = { string: 1, number: 1, symbol: 1 };

function assertPropertyName(flags, name) {
    if (flags.nested && typeof name !== 'string') {
        throw failure(flags, 'the argument to property must be a string when using nested syntax');
    }

    if (!flags.nested && !I.hasOwn(PROPERTY_NAMES, typeof name)) {
        throw failure(flags, 'the argument to property must be a string, number, or symbol');
    }

    if (flags.nested && flags.own) {
        throw failure(flags, 'The "nested" and "own" flags cannot be combined.');
    }

    if (!exists(flags.actual)) {
        throw failure(flags, 'Target cannot be null or undefined.');
    }
}

// property(name, value?): the chain goes on about the value of the property.
function claimProperty(flags, args) {
    const name = args[0];

    assertPropertyName(flags, name);

    const at = propertyAt(flags, name);
    const label = (flags.deep ? 'deep ' : '') + (flags.own ? 'own ' : '') + (flags.nested ? 'nested ' : '') + 'property ';
    const said = () => label + inspectText(name);

    if (!flags.negate || args.length === 1) {
        judge(flags, at.has, () => 'to have ' + said(), () => 'to not have ' + said());
    }

    if (args.length > 1) {
        const same = flags.deep ? deepEqual(args[1], at.value) : args[1] === at.value;

        judge(flags, at.has && same,
            () => 'to have ' + said() + ' of ' + displayOf(args[1]) + ', but got ' + displayOf(at.value),
            () => 'to not have ' + said() + ' of ' + displayOf(at.value));
    }

    return { ...flags, actual: at.value };
}

verbWord(['property'], 2, claimProperty);
verbWord(['ownProperty', 'haveOwnProperty'], 2, (flags, args) => claimProperty({ ...flags, own: true }, args));
`;
