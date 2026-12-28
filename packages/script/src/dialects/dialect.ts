import type { AnyNode, CallExpression, Expression, Program, Property, SpreadElement } from 'acorn';

/**
 * Whose names a script writes: the apps whose scripts Mandor reads, each with roots of its own,
 * and the two libraries such a script signs with.
 */
export type Dialect = 'postman' | 'insomnia' | 'bruno' | 'cryptojs' | 'node';

/** A stretch of a script, by offsets, the end not included. */
export type ScriptRange = { from: number; to: number };

/** A replacement of one stretch of the script, in the offsets of the script as it came. */
export type ScriptEdit = ScriptRange & { text: string };

/** Where a script names the API of another app, and whether the bulb can rewrite it. */
export type ForeignUse = ScriptRange & { dialect: Dialect; translatable: boolean };

/** A use of a name a table knows: where it sits, and what holds it. */
export type ForeignMatch = {
    /** The node of the name the table knows: the root, or a member of it. */
    named: AnyNode;
    /** Whether the chain goes on past that name, as `pm.test.skip` goes on past `pm.test`. */
    continued: boolean;
    /**
     * The names read past that one, in order and through calls: `have`, `status`, `and` past
     * `pm.response.to`. One only a run would tell is the empty name.
     */
    rest: readonly string[];
    /** The call the name is the callee of, when it is called. */
    call: CallExpression | undefined;
    /** Whether what the call gives is awaited or read on, as `await x` or `x.then`. */
    awaited: boolean;
    /** Whether an `await` may be written where the call sits: at the top, or in an async function. */
    awaitable: boolean;
    /** The script, as it came: the offsets of the nodes are in it. */
    source: string;
    /** The script, parsed. */
    program: Program;
    /** The nodes from the program down to `named`, which is the last. */
    ancestors: readonly AnyNode[];
};

/** How one name of another app is written in `mandor.`, or nothing when this use has no match. */
export type DialectRule = (match: ForeignMatch) => readonly ScriptEdit[] | undefined;

/** What a script may keep under a name of its own, as `const res = pm.response`. */
export type Held = 'response' | 'variables';

/**
 * A name whose value a script may keep: what it holds, and how `mandor` writes it. A send has no
 * `written`: the rule of its name writes it.
 */
export type HeldSource = { held: Held; written?: string };

/** What one app names, from its roots: each key is the whole path, root included. */
export type DialectTable = {
    dialect: Dialect;
    roots: readonly string[];
    rules: ReadonlyMap<string, DialectRule>;
    held?: ReadonlyMap<string, HeldSource>;
};

function edit(node: AnyNode, text: string): ScriptEdit {
    return { from: node.start, text, to: node.end };
}

/**
 * The edits, unless one of them would take a comment away: what the script wrote there is brackets
 * and signs, so two slashes or a slash and a star start one.
 */
export function uncommented(
    source: string,
    edits: readonly ScriptEdit[],
): readonly ScriptEdit[] | undefined {
    const cut = edits.some(({ from, to }) => /\/[/*]/u.test(source.slice(from, to)));

    return cut ? undefined : edits;
}

/** A function or an object that `mandor` names otherwise. Nothing past it has a match. */
export function renamed(text: string): DialectRule {
    return ({ continued, named }) => (continued ? undefined : [edit(named, text)]);
}

/** A value that `mandor` names otherwise. What the script reads of it stays as it is. */
export function readAs(text: string): DialectRule {
    return ({ named }) => [edit(named, text)];
}

/** A getter called with nothing, which `mandor` reads as a value. */
export function calledAs(text: string): DialectRule {
    return ({ call }) => {
        if (call === undefined || call.arguments.length > 0) {
            return undefined;
        }

        return [edit(call, text)];
    };
}

/**
 * The words of a chain of assertions: its own, the measures among them (`responseTime`), and the
 * words a measure goes on with, those of an assertion of a number (`below`).
 */
export type AssertionWords = {
    own: ReadonlySet<string>;
    measures: ReadonlySet<string>;
    ofNumber: ReadonlySet<string>;
};

/** Whether every word of a chain is one `mandor` has. */
export function isKnownChain(rest: readonly string[], words: AssertionWords): boolean {
    const at = rest.findIndex((word) => words.measures.has(word));
    const head = at < 0 ? rest : rest.slice(0, at);
    const tail = at < 0 ? [] : rest.slice(at + 1);

    return (
        head.every((word) => words.own.has(word)) && tail.every((word) => words.ofNumber.has(word))
    );
}

/**
 * A chain of assertions that `mandor` words the same: it has a match while every name it goes on
 * with, past its calls too, is one `mandor` has. Any other, such as `cookie` or `empty`, keeps
 * the whole use marked.
 */
export function assertedAs(text: string, words: AssertionWords): DialectRule {
    return ({ named, rest }) => (isKnownChain(rest, words) ? [edit(named, text)] : undefined);
}

function isField(
    property: Property | SpreadElement | undefined,
    name: string,
): property is Property {
    return (
        property?.type === 'Property' &&
        property.kind === 'init' &&
        !property.computed &&
        !property.method &&
        property.key.type === 'Identifier' &&
        property.key.name === name
    );
}

type KeyAndValue = { object: Expression; key: Expression; value: Expression };

/** The one argument `{ key, value }`, the name first: any other shape has no match. */
function keyAndValue(call: CallExpression): KeyAndValue | undefined {
    const [object, ...others] = call.arguments;

    if (object?.type !== 'ObjectExpression' || others.length > 0) {
        return undefined;
    }

    const [key, value, ...more] = object.properties;

    if (!isField(key, 'key') || !isField(value, 'value') || more.length > 0) {
        return undefined;
    }

    return { key: key.value, object, value: value.value };
}

/**
 * A header written as `add({ key, value })`, which `mandor` writes as `set(key, value)`. Only the
 * braces and the field names go: what the script wrote for the name and the value stays.
 */
export function headerAdded(text: string): DialectRule {
    return ({ call, named }) => {
        const pair = call === undefined ? undefined : keyAndValue(call);

        if (pair === undefined) {
            return undefined;
        }

        const { key, object, value } = pair;

        return [
            edit(named, text),
            { from: object.start, text: '', to: key.start },
            { from: key.end, text: ', ', to: value.start },
            { from: value.end, text: '', to: object.end },
        ];
    };
}

/**
 * A request sent with its options alone, which `mandor` answers with a promise: it is awaited,
 * unless the script already waits for it. A callback changes how the script flows, and a call
 * where no `await` may be written would need the function around it changed: neither has a match.
 */
export function sentAndAwaited(text: string): DialectRule {
    return ({ awaitable, awaited, call, named }) => {
        if (call?.arguments.length !== 1) {
            return undefined;
        }

        if (awaited) {
            return [edit(named, text)];
        }

        return awaitable ? [edit(named, `await ${text}`)] : undefined;
    };
}
