import { isRecord } from '../ir/is-record.js';
import { fingerprintOf } from '../plan/fingerprint-of.js';
import { claimOfParts, CLAIM_WHOLE } from './claim-parts.js';
import { partOfField } from './field-parts.js';
import type { PartName } from './part-names.js';

/** What a request or a connection says: its fields by name, its name among them. */
export type Content = Readonly<Record<string, unknown>>;

/** One thing a person knows a request by, and what it holds. */
export type Piece = { label: PartName; value: unknown };

/** The fields a person reads as one thing. */
export const GROUPS: Readonly<Partial<Record<string, readonly string[]>>> = {
    URL: ['method', 'url'],
    body: ['body', 'bodySchema', 'bodyRequired'],
};

/** How an element of a list is told apart, what it is called and whether it holds a value. */
type ListKind = {
    /** What starts the id of each element, short because a claim names every one. */
    prefix: string;
    key: (element: Record<string, unknown>) => string;
    label: (element: Record<string, unknown>) => PartName;
    valued: boolean;
};

function rowsCalled(prefix: string, field: string): ListKind {
    const key = (row: Record<string, unknown>) => String(row['key']);
    const part = partOfField(field);

    return { prefix, key, label: (row) => ({ part, detail: key(row) }), valued: true };
}

/** A saved answer goes by its code, and by its name when that says more. */
function answerLabel({ name, status }: Record<string, unknown>): PartName {
    return { part: 'response', detail: String(name === status ? status : name) };
}

/** The lists told element by element: each row and each saved answer is a part of its own. */
export const LISTS: Readonly<Partial<Record<string, ListKind>>> = {
    query: rowsCalled('q', 'query'),
    headers: rowsCalled('h', 'headers'),
    pathParams: rowsCalled('p', 'pathParams'),
    examples: {
        prefix: 'x',
        key: ({ status, name }) => `${String(status)} ${String(name)}`,
        label: answerLabel,
        valued: false,
    },
};

/** What marks the part of a row that holds what a person types in it: its value and whether it goes. */
export const VALUE = '~';

/** A short hash of one part: enough to tell it from what it was. */
function shortHash(value: unknown): string {
    return fingerprintOf({ value }).slice(0, 6);
}

/** The elements of a list by the part each one is, repeated keys counted in turn. */
export function keyedElements(list: unknown, name: string): Map<string, Record<string, unknown>> {
    const kind = LISTS[name];
    const seen = new Map<string, number>();
    const elements = Array.isArray(list) ? list.filter(isRecord) : [];

    return new Map(
        elements.map((element) => {
            const key = kind?.key(element) ?? '';
            const count = seen.get(key) ?? 0;

            seen.set(key, count + 1);

            return [`${kind?.prefix ?? name}/${shortHash(`${key} ${String(count)}`)}`, element];
        }),
    );
}

/** A row without what a person types in it, and that alone; a row left as it comes holds none. */
function rowPieces(id: string, label: PartName, row: Record<string, unknown>): [string, Piece][] {
    const { value = '', enabled = true, ...said } = row;
    const meta: [string, Piece] = [id, { label, value: said }];
    const typed = value !== '' || enabled !== true;

    return typed ? [meta, [`${id}${VALUE}`, { label, value: { value, enabled } }]] : [meta];
}

function listPieces(name: string, list: unknown, kind: ListKind): [string, Piece][] {
    return [...keyedElements(list, name)].flatMap(([id, element]) => {
        const label = kind.label(element);

        return kind.valued
            ? rowPieces(id, label, element)
            : [[id, { label, value: element }] as [string, Piece]];
    });
}

/** Nothing said: it is no part of what a document claims, nor of what a person did. */
function saysNothing(value: unknown): boolean {
    if (value === undefined || value === null || value === '') {
        return true;
    }

    return (Array.isArray(value) || isRecord(value)) && Object.keys(value).length === 0;
}

function groupOf(key: string): string {
    return Object.keys(GROUPS).find((group) => GROUPS[group]?.includes(key)) ?? key;
}

/** The parts of what a request or a connection says, each under its id. */
export function piecesOf(content: Content): Map<string, Piece> {
    const told = Object.entries(content).filter(([, value]) => !saysNothing(value));
    const lists = told.flatMap(([key, value]) => {
        const kind = LISTS[key];

        return kind === undefined ? [] : listPieces(key, value, kind);
    });
    const rest = told.filter(([key]) => LISTS[key] === undefined);
    const groups = Map.groupBy(rest, ([key]) => groupOf(key));
    const whole = [...groups].map(([group, entries]): [string, Piece] => [
        encodeURIComponent(group),
        {
            label: { part: partOfField(GROUPS[group]?.[0] ?? group) },
            value: Object.fromEntries(entries),
        },
    ]);

    return new Map([...whole, ...lists]);
}

/** The hash of each part of a content, by id. */
export function hashedParts(content: Content): Map<string, string> {
    return new Map([...piecesOf(content)].map(([id, { value }]) => [id, shortHash(value)]));
}

/** The claim of a content: the hash of the whole, then each of its parts in the order of their ids. */
export function claimOfContent(whole: string, content: Content): string {
    const parts = [...hashedParts(content)].toSorted(([one], [other]) => (one < other ? -1 : 1));

    return claimOfParts(new Map([[CLAIM_WHOLE, whole], ...parts]));
}
