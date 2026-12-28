import { isRecord } from '../validate-value/schema-issue.js';

/** The paths inside a value, as JSON Pointers, where its schema refuses it. */
type Refusals = (value: unknown) => readonly string[];

/**
 * A schema that refers to itself is drawn until the engine cuts it, and where it cuts it writes
 * `null`, which the schema refuses. The cut is taken out instead: the list stays empty, the
 * optional property is left out, and so is whatever cannot stand without what was taken. A schema
 * that asks for the recursion without end cannot be met either way, and keeps what was drawn.
 */
export function withoutCuts(drawn: unknown, refusals: Refusals, recursive = false): unknown {
    const cut = recursive ? isFiller : isNull;

    return pruned(drawn, { refusals, cut, emptied: new Set() }) ?? drawn;
}

function isNull(value: unknown): boolean {
    return value === null;
}

/**
 * What the engine writes for a property it may not go down into: `null`, and in an object cut at
 * its last level, the empty value of each type it owes.
 */
function isFiller(value: unknown): boolean {
    const empty = typeof value === 'object' && value !== null && Object.keys(value).length === 0;

    return value === null || value === '' || value === 0 || empty;
}

/** One pruning: `emptied` holds the paths something was taken from. */
type Pruning = {
    refusals: Refusals;
    cut: (value: unknown) => boolean;
    emptied: Set<string>;
};

/** Nothing when the whole cannot stand. */
function pruned(value: unknown, pruning: Pruning): unknown {
    const { refusals, cut, emptied } = pruning;
    const refused = refusals(value);
    const cuts = new Set(
        refused.filter((path) => path !== '' && (emptied.has(path) || cut(valueAt(value, path)))),
    );

    if (cuts.size === 0) {
        return refused.includes('') && emptied.has('') ? undefined : value;
    }

    cuts.forEach((path) => emptied.add(path.slice(0, path.lastIndexOf('/'))));

    return pruned(without(value, '', cuts), pruning);
}

/** What stands at a JSON Pointer inside a value, or nothing. */
export function valueAt(value: unknown, path: string): unknown {
    return path
        .split('/')
        .slice(1)
        .map((token) => token.replaceAll('~1', '/').replaceAll('~0', '~'))
        .reduce<unknown>(
            (node, key) =>
                typeof node === 'object' && node !== null ? Reflect.get(node, key) : undefined,
            value,
        );
}

/** The value without what stands at the paths cut, `path` being where it sits. */
function without(value: unknown, path: string, cuts: ReadonlySet<string>): unknown {
    if (Array.isArray(value)) {
        return value
            .map((item: unknown, index) => ({ item, at: `${path}/${String(index)}` }))
            .filter(({ at }) => !cuts.has(at))
            .map(({ item, at }) => without(item, at, cuts));
    }

    if (!isRecord(value)) {
        return value;
    }

    return Object.fromEntries(
        Object.entries(value)
            .map(([key, item]) => ({
                key,
                item,
                at: `${path}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`,
            }))
            .filter(({ at }) => !cuts.has(at))
            .map(({ key, item, at }) => [key, without(item, at, cuts)]),
    );
}
