/**
 * The id under which each person chooses the file of a file field or of a binary body. The app
 * mints one as a file is chosen; a request written by an agent or brought by an import has none,
 * and takes these, so choosing its file changes nothing in the workspace. The same request written
 * again takes the same ids.
 */
type Fields = Record<string, unknown>;

function isFields(value: unknown): value is Fields {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Each file field of a form with what tells it apart from the others: its name and its turn. */
function fileTurns(fields: readonly unknown[]): (string | null)[] {
    const turns = new Map<unknown, number>();

    return fields.map((field) => {
        if (!isFields(field) || field['kind'] !== 'file') {
            return null;
        }

        const turn = turns.get(field['key']) ?? 0;

        turns.set(field['key'], turn + 1);

        return `${String(field['key'])}#${String(turn)}`;
    });
}

function fieldsOf(body: unknown): readonly unknown[] {
    return isFields(body) && Array.isArray(body['fields']) ? body['fields'] : [];
}

/** The ids the file fields of `held` have, each under its name and turn. */
function heldIds(held: unknown): Map<string, unknown> {
    const fields = fieldsOf(held);
    const turns = fileTurns(fields);
    const ids = new Map<string, unknown>();

    fields.forEach((field, at) => {
        const turn = turns[at];

        if (turn !== null && turn !== undefined && isFields(field) && field['local']) {
            ids.set(turn, field['local']);
        }
    });

    return ids;
}

function formWithIds(body: Fields, held: unknown): Fields {
    const fields = fieldsOf(body);
    const turns = fileTurns(fields);
    const ids = heldIds(held);

    return {
        ...body,
        fields: fields.map((field, at) => {
            const turn = turns[at];

            if (turn === null || turn === undefined || !isFields(field) || field['local']) {
                return field;
            }

            return { ...field, local: ids.get(turn) ?? { id: turn } };
        }),
    };
}

function binaryWithId(body: Fields, held: unknown): Fields {
    const before = isFields(held) ? held['local'] : undefined;

    return body['local'] ? body : { ...body, local: before ?? { id: 'body' } };
}

const WITH_IDS: ReadonlyMap<unknown, (body: Fields, held: unknown) => Fields> = new Map([
    ['binary', binaryWithId],
    ['form', formWithIds],
]);

/** The request with an id on each of its files, taking the one `held` had for the same field. */
export function withFileIds<T extends Fields>(request: T, held: Fields = {}): T {
    const { body } = request;

    if (!isFields(body)) {
        return request;
    }

    const written = WITH_IDS.get(body['type'])?.(body, held['body']);

    return written === undefined ? request : { ...request, body: written };
}
