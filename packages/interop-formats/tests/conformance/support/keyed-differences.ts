type Place = { path: string; shape: string };

/** One place where two values do not say the same, with what each side holds there. */
export type Change = { path: string; was: unknown; now: unknown };

/**
 * What the person never sees, so it is not a loss: what the store assigns again when it imports,
 * and the environments a cut carries only to read the addresses of its connections against.
 */
const UNSEEN = new Set([
    'connectionEnvironments',
    'connections[].id',
    'environments[].id',
    'graphqlSchemas[].id',
    'docs[].name',
]);

/** Lists whose entries the import names again, so no name tells them apart: matched by position. */
const BY_POSITION = new Set(['docs']);

function isList(value: unknown): value is readonly unknown[] {
    return Array.isArray(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !isList(value);
}

function inside(place: Place, key: string): Place {
    return {
        path: place.path === '' ? key : `${place.path}.${key}`,
        shape: place.shape === '' ? key : `${place.shape}.${key}`,
    };
}

function entryOf(place: Place, label: string): Place {
    return { path: `${place.path}[${label}]`, shape: `${place.shape}[]` };
}

/** What tells an entry from the others: a pair is its first and second, a record its `key` or `name` and its `value`. */
function partsOf(entry: unknown): [unknown, unknown] {
    if (isList(entry)) {
        return [entry[0], entry[1]];
    }

    return isRecord(entry)
        ? [entry['key'] ?? entry['name'], entry['value']]
        : [undefined, undefined];
}

function nameOf(entry: unknown): string | undefined {
    const [name] = partsOf(entry);

    return typeof name === 'string' ? name : undefined;
}

function valueOf(entry: unknown): string {
    const [, value] = partsOf(entry);

    return typeof value === 'string' ? value : '';
}

/**
 * The name each entry answers to. Where a name repeats, its value tells the entries apart, and
 * what is still the same is told by how many came before.
 */
function idsOf(list: readonly unknown[]): string[] {
    const names = list.map((entry) => nameOf(entry) ?? '');
    const seen = new Map<string, number>();

    return names.map((name, index) => {
        const repeats = names.filter((other) => other === name).length > 1;
        const own = repeats ? `${name}=${valueOf(list[index])}` : name;
        const count = (seen.get(own) ?? 0) + 1;

        seen.set(own, count);

        return count === 1 ? own : `${own}#${String(count)}`;
    });
}

function isKeyed(before: readonly unknown[], after: readonly unknown[]): boolean {
    return [...before, ...after].every((entry) => nameOf(entry) !== undefined);
}

function comparePositional(
    before: readonly unknown[],
    after: readonly unknown[],
    place: Place,
    out: Change[],
): void {
    for (let index = 0; index < Math.max(before.length, after.length); index += 1) {
        if (index < before.length && index < after.length) {
            compare(before[index], after[index], entryOf(place, String(index)), out);
        } else if (index < before.length) {
            out.push({
                path: entryOf(place, String(index)).path,
                was: before[index],
                now: undefined,
            });
        } else {
            out.push({
                path: entryOf(place, `+${String(index)}`).path,
                was: undefined,
                now: after[index],
            });
        }
    }
}

/** Whether the entries both sides hold come in another order than they went. */
function reordered(was: readonly string[], now: readonly string[]): boolean {
    const order = was.filter((id) => now.includes(id)).map((id) => now.indexOf(id));

    return order.some((position, index) => index > 0 && position < (order[index - 1] ?? 0));
}

function compareKeyed(
    before: readonly unknown[],
    after: readonly unknown[],
    place: Place,
    out: Change[],
): void {
    const was = idsOf(before);
    const now = idsOf(after);

    was.forEach((id, index) => {
        const label = `${String(index)}:${id}`;
        const other = now.indexOf(id);

        if (other === -1) {
            out.push({ path: entryOf(place, label).path, was: before[index], now: undefined });
        } else {
            compare(before[index], after[other], entryOf(place, label), out);
        }
    });
    out.push(
        ...now
            .filter((id) => !was.includes(id))
            .map((id) => ({
                path: entryOf(place, `+${id}`).path,
                was: undefined,
                now: after[now.indexOf(id)],
            })),
    );

    if (reordered(was, now)) {
        out.push({ path: `${place.path}<order>`, was, now });
    }
}

function compareLists(
    before: readonly unknown[],
    after: readonly unknown[],
    place: Place,
    out: Change[],
): void {
    if (!BY_POSITION.has(place.shape) && isKeyed(before, after)) {
        compareKeyed(before, after, place, out);
    } else {
        comparePositional(before, after, place, out);
    }
}

function isOnly(value: unknown, key: string, only: unknown): boolean {
    return isRecord(value) && Object.keys(value).length === 1 && Object.is(value[key], only);
}

/** What a key says when it says what its absence says: the value a reader takes for no value. */
const SAYS_NOTHING: Readonly<Record<string, (value: unknown) => boolean>> = {
    auth: (value) => isOnly(value, 'inherit', true),
    body: (value) => isOnly(value, 'type', 'none'),
    enabled: (value) => value === true,
};

/**
 * Nothing at all, an empty list, an empty record and the value a key takes when absent say the
 * same: the key holds no content.
 */
function holdsNothing(key: string, value: unknown): boolean {
    return (
        value === undefined ||
        (isList(value) && value.length === 0) ||
        (isRecord(value) && Object.keys(value).length === 0) ||
        SAYS_NOTHING[key]?.(value) === true
    );
}

function compareKey(
    key: string,
    [was, now]: readonly [unknown, unknown],
    child: Place,
    out: Change[],
): void {
    if (UNSEEN.has(child.shape) || (holdsNothing(key, was) && holdsNothing(key, now))) {
        return;
    }

    if (holdsNothing(key, was) || holdsNothing(key, now)) {
        out.push({ path: child.path, was, now });
    } else {
        compare(was, now, child, out);
    }
}

function compareRecords(
    before: Record<string, unknown>,
    after: Record<string, unknown>,
    place: Place,
    out: Change[],
): void {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);

    for (const key of [...keys].sort()) {
        compareKey(key, [before[key], after[key]], inside(place, key), out);
    }
}

function compare(before: unknown, after: unknown, place: Place, out: Change[]): void {
    if (isList(before) && isList(after)) {
        compareLists(before, after, place, out);
    } else if (isRecord(before) && isRecord(after)) {
        compareRecords(before, after, place, out);
    } else if (!Object.is(before, after)) {
        out.push({ path: place.path, was: before, now: after });
    }
}

/**
 * The places where two values do not say the same, and what each side holds there. A list whose
 * entries have a name is read by name: an entry one side has and the other lacks is one
 * difference, `…headers[+Content-Type]` for the one that appeared and `…headers[3:Accept]` for
 * the one that went, and never the shift of every entry after it. The same entries in another
 * order are `…headers<order>`. A key that holds nothing (`undefined`, an empty list, an empty
 * record, an auth that defers, a body of none, an `enabled` of true) is no key, and one only a
 * side has content under is one difference, whatever hangs from it. Two records both sides hold
 * are compared key by key. What the store assigns at import is not compared.
 */
export function keyedChanges(before: unknown, after: unknown): Change[] {
    const out: Change[] = [];

    compare(before, after, { path: '', shape: '' }, out);

    return out;
}

/** Only where the two values differ: the paths of `keyedChanges`. */
export function keyedDifferences(before: unknown, after: unknown): string[] {
    return keyedChanges(before, after).map(({ path }) => path);
}
