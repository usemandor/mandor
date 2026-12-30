import { type Document, isAlias, isMap, isScalar, isSeq, type Scalar } from 'yaml';

/** A JSON Schema written inside a file, and where it is, as a person is told. */
export type SchemaText = { node: Scalar<string>; at: string };

/** The keys whose text is a JSON Schema, wherever they sit: body, rows, examples, messages. */
const SCHEMA_KEYS: ReadonlySet<string> = new Set(['schema', 'bodySchema']);

/** The map an old file keeps beside its examples: every entry of it is a schema. */
const SCHEMA_MAP_KEY = 'responseSchemas';

function resolved(document: Document, node: unknown): unknown {
    return isAlias(node) ? node.resolve(document) : node;
}

function isText(node: unknown): node is Scalar<string> {
    return isScalar(node) && typeof node.value === 'string';
}

function textAt(node: unknown, at: string): SchemaText[] {
    return isText(node) ? [{ node, at }] : [];
}

/** An entry of a list is told by its name or its key, or by where it is when it has neither. */
function segmentOf(item: unknown, index: number): string {
    const named: unknown = isMap(item) ? (item.get('name') ?? item.get('key')) : undefined;

    return typeof named === 'string' ? named : String(index);
}

function underKey(document: Document, key: string, value: unknown, at: string): SchemaText[] {
    const node = resolved(document, value);

    if (SCHEMA_KEYS.has(key) && isText(node)) {
        return textAt(node, at);
    }

    if (key === SCHEMA_MAP_KEY && isMap(node)) {
        return node.items.flatMap((pair) =>
            textAt(resolved(document, pair.value), `${at}/${String(pair.key)}`),
        );
    }

    return textsIn(document, node, at);
}

function textsIn(document: Document, node: unknown, at: string): SchemaText[] {
    const found = resolved(document, node);

    if (isSeq(found)) {
        return found.items.flatMap((item, index) =>
            textsIn(document, item, `${at}/${segmentOf(item, index)}`),
        );
    }

    if (!isMap(found)) {
        return [];
    }

    return found.items.flatMap((pair) => {
        const key = String(pair.key);

        return underKey(document, key, pair.value, `${at}/${key}`);
    });
}

/** Every schema a file holds, by the node that holds its text. */
export function schemaTextsOf(document: Document): SchemaText[] {
    return textsIn(document, document.contents, '');
}
