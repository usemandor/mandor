import {
    isSchemaNode,
    reachedShape,
    type ReachedShape,
    type SchemaBook,
    type SchemaNode,
} from './schema-shape.js';
import { typeWords } from './type-words.js';

/** One field as the structure reads it. */
export type FieldRow = {
    /** The names from the top to it, which tell it apart and remember that it is open. */
    id: string;
    level: number;
    name: string;
    required: boolean;
    description: string;
    /** What it takes, when it calls no model. */
    type: string;
    /** The model it calls, which the row opens. */
    model: string | undefined;
    list: boolean;
    /** Whether its own fields are shown; absent when it has none to show. */
    open: boolean | undefined;
};

type Walk = { book: SchemaBook; opened: ReadonlySet<string> };

/** Where the walk stands: how deep, under which row, and what it came through. */
type Place = { level: number; prefix: string; seen: ReadonlySet<string> };

type Fields = { properties: [string, unknown][]; required: unknown[] };

/** The fields a schema declares, its own and those of the parts it is all of. */
function fieldsOf(node: unknown, book: SchemaBook, seen: ReadonlySet<SchemaNode>): Fields {
    if (!isSchemaNode(node) || seen.has(node)) {
        return { properties: [], required: [] };
    }

    const parts: unknown[] = Array.isArray(node['allOf']) ? node['allOf'] : [];
    const through = new Set([...seen, node]);
    const inherited = parts.map((part) => fieldsOf(reachedShape(part, book).target, book, through));
    const own = isSchemaNode(node['properties']) ? Object.entries(node['properties']) : [];
    const owed: unknown[] = Array.isArray(node['required']) ? node['required'] : [];

    return {
        properties: [...inherited.flatMap((each) => each.properties), ...own],
        required: [...inherited.flatMap((each) => each.required), ...owed],
    };
}

/** A model or a part already on the way down is not unrolled again. */
function calledBy({ model, local }: ReachedShape): string | undefined {
    return model ?? (local === undefined ? undefined : `#${local}`);
}

function descriptionOf(node: unknown): string {
    return isSchemaNode(node) && typeof node['description'] === 'string' ? node['description'] : '';
}

function openStateOf(shape: ReachedShape, id: string, walk: Walk, seen: ReadonlySet<string>) {
    const called = calledBy(shape);

    if (called !== undefined && seen.has(called)) {
        return undefined;
    }

    if (fieldsOf(shape.target, walk.book, new Set()).properties.length === 0) {
        return undefined;
    }

    return walk.opened.has(id);
}

function wordsOf(node: unknown, shape: ReachedShape): string {
    if (!shape.list) {
        return typeWords(node);
    }

    return shape.local ?? typeWords(shape.target);
}

function rowsUnder(target: unknown, walk: Walk, place: Place): FieldRow[] {
    const { properties, required } = fieldsOf(target, walk.book, new Set());

    return properties.flatMap(([name, node]) => {
        const id = `${place.prefix}/${name}`;
        const shape = reachedShape(node, walk.book);
        const open = openStateOf(shape, id, walk, place.seen);
        const row: FieldRow = {
            id,
            level: place.level,
            name,
            required: required.includes(name),
            description: descriptionOf(node),
            type: wordsOf(node, shape),
            model: shape.model,
            list: shape.list,
            open,
        };

        if (open !== true) {
            return [row];
        }

        const called = calledBy(shape);
        const seen = called === undefined ? place.seen : new Set([...place.seen, called]);
        const below = { level: place.level + 1, prefix: id, seen };

        return [row, ...rowsUnder(shape.target, walk, below)];
    });
}

/**
 * The fields of a model, one level at a time: a field that holds fields shows them once opened,
 * where it stands, and a model already on the way down stays closed. A list is read by what it
 * holds.
 */
export function modelFields(
    name: string,
    book: SchemaBook,
    opened: ReadonlySet<string>,
): FieldRow[] {
    const top = reachedShape(book.root, book);
    const seen = new Set([name, calledBy(top) ?? name]);

    return rowsUnder(top.target, { book, opened }, { level: 0, prefix: '', seen });
}
