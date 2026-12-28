import { callChain, called, type SchemaBook, type WrittenNode } from './schema-calls.js';
import type { ModelDocument } from './schema-reader.js';
import { isSchemaNode, schemaShape, type SchemaNode, type SchemaShape } from './schema-shape.js';
import { typeParts, type TypePart } from './type-parts.js';

/** One field as the structure reads it. */
export type FieldRow = {
    /** The names from the top to it, which tell it apart and remember that it is open. */
    id: string;
    level: number;
    name: string;
    required: boolean;
    description: string;
    list: boolean;
    /** What it takes, or what each item of its list does. */
    types: readonly TypePart[];
    /** Whether its own fields are shown; absent when it has none to show. */
    open: boolean | undefined;
};

type Walk = { book: SchemaBook; opened: ReadonlySet<string> };

/** Where the walk stands: how deep, under which row, and what it came through. */
type Place = { level: number; prefix: string; seen: ReadonlySet<string> };

type Fields = { properties: [string, WrittenNode][]; required: unknown[] };

/** What a field opens into, and what going into it comes through. */
type Opening = { into: WrittenNode; keys: readonly string[] };

const NO_FIELDS: Fields = { properties: [], required: [] };

/** What a node is made of besides its own: what it calls and the parts it is all of. */
function partsOf(written: WrittenNode, node: SchemaNode, book: SchemaBook): WrittenNode[] {
    const to = called(written, book)?.to;
    const all: unknown[] = Array.isArray(node['allOf']) ? node['allOf'] : [];
    const parts = all.map((part) => ({ ...written, node: part }));

    return to === undefined ? parts : [to, ...parts];
}

function ownFields(written: WrittenNode, node: SchemaNode): Fields {
    const declared = isSchemaNode(node['properties']) ? Object.entries(node['properties']) : [];
    const owed: unknown[] = Array.isArray(node['required']) ? node['required'] : [];
    const properties = declared.map(([name, property]): [string, WrittenNode] => [
        name,
        { ...written, node: property },
    ]);

    return { properties, required: owed };
}

/** The fields a schema declares: those of what it is made of, then its own. */
function fieldsOf(written: WrittenNode, book: SchemaBook, through: ReadonlySet<unknown>): Fields {
    const { node } = written;

    if (!isSchemaNode(node) || through.has(node)) {
        return NO_FIELDS;
    }

    const inner = new Set([...through, node]);
    const inherited = partsOf(written, node, book).map((part) => fieldsOf(part, book, inner));
    const all = [...inherited, ownFields(written, node)];

    return {
        // A name declared twice is one field, as its last declaration says it.
        properties: [...new Map(all.flatMap((each) => each.properties))],
        required: all.flatMap((each) => each.required),
    };
}

function descriptionOf(node: unknown): string {
    return isSchemaNode(node) && typeof node['description'] === 'string' ? node['description'] : '';
}

/** A field opens into the one thing it may be, unless that is already on the way down. */
function openingOf(
    shape: SchemaShape,
    field: WrittenNode,
    book: SchemaBook,
    seen: ReadonlySet<string>,
): Opening | undefined {
    if (shape.members.length !== 1) {
        return undefined;
    }

    const into = { ...field, node: shape.members[0] };
    const keys = callChain(into, book).map(({ key }) => key);

    if (keys.some((key) => seen.has(key))) {
        return undefined;
    }

    if (fieldsOf(into, book, new Set()).properties.length === 0) {
        return undefined;
    }

    return { into, keys };
}

function rowsUnder(target: WrittenNode, walk: Walk, place: Place): FieldRow[] {
    const { properties, required } = fieldsOf(target, walk.book, new Set());

    return properties.flatMap(([name, field]) => {
        const id = `${place.prefix}/${name}`;
        const shape = schemaShape(field.node);
        const opening = openingOf(shape, field, walk.book, place.seen);
        const open = opening && walk.opened.has(id);
        const row: FieldRow = {
            id,
            level: place.level,
            name,
            required: required.includes(name),
            description: descriptionOf(field.node),
            list: shape.list,
            types: typeParts(shape, field, walk.book),
            open,
        };

        if (opening === undefined || open !== true) {
            return [row];
        }

        const seen = new Set([...place.seen, ...opening.keys]);
        const below = { level: place.level + 1, prefix: id, seen };

        return [row, ...rowsUnder(opening.into, walk, below)];
    });
}

/** What the fields of a model are read from: a list or a model «or null» is read by what it is. */
function topOf(whole: WrittenNode): WrittenNode {
    const { members } = schemaShape(whole.node);

    return members.length === 1 ? { ...whole, node: members[0] } : whole;
}

/**
 * The fields of a model, one level at a time: a field that holds fields shows them once opened,
 * where it stands, and a model already on the way down stays closed.
 */
export function modelFields(
    model: string,
    document: ModelDocument,
    book: SchemaBook,
    opened: ReadonlySet<string>,
): FieldRow[] {
    const top = topOf({ node: document.root, model, document });
    const seen = new Set([model, ...callChain(top, book).map(({ key }) => key)]);

    return rowsUnder(top, { book, opened }, { level: 0, prefix: '', seen });
}
