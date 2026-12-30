import { responseRefOf } from '../named-response/shared-entry.js';
import { keyExamples } from '../request/example-keys.js';
import { GRAPHQL_REQUEST_ITEM_KIND } from '../request/graphql-request-item-kind.js';
import { REQUEST_ITEM_KIND } from '../request/request-item-kind.js';
import type { CollectionItem } from './collection-item.js';
import type { CollectionItemExample } from './collection-node.js';

const STATUS_MARK = /^([1-5]\d\d|default)$/;

/** The kinds whose body keeps examples of their answers: both requests sent over HTTP. */
const KINDS_WITH_EXAMPLES = new Set<string>([REQUEST_ITEM_KIND, GRAPHQL_REQUEST_ITEM_KIND]);

type Entry = { name: string; mark: string | undefined; shared: boolean };

function entryOf(value: unknown): Entry | null {
    const record = typeof value === 'object' && value !== null ? value : {};
    const ref = responseRefOf(record);
    const name: unknown = ref ?? Reflect.get(record, 'name');
    const status: unknown = Reflect.get(record, 'status');
    const mark = typeof status === 'string' && STATUS_MARK.test(status) ? status : undefined;

    return typeof name === 'string' ? { name, mark, shared: ref !== undefined } : null;
}

function exampleOf(entry: Entry, key: string): CollectionItemExample {
    const { name, mark, shared } = entry;

    return {
        key,
        name,
        ...(shared ? { shared } : {}),
        ...(mark === undefined ? {} : { mark }),
    };
}

/**
 * The examples an item lists under it in the tree, read off its body by its kind: those of a
 * request, of HTTP or GraphQL. The tree carries them so a row can show them without opening the file; a kind that
 * has none, or a body without any, leaves the whole list out.
 */
export function collectionItemExamples(item: CollectionItem): CollectionItemExample[] | undefined {
    const raw: unknown = KINDS_WITH_EXAMPLES.has(item.kind) ? item.body['examples'] : undefined;
    const entries = Array.isArray(raw) ? raw.map(entryOf).filter((entry) => entry !== null) : [];
    const examples = keyExamples(entries).map(({ example, key }) => exampleOf(example, key));

    return examples.length === 0 ? undefined : examples;
}
