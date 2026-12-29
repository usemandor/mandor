import {
    type CollectionItem,
    effectiveItemKind,
    parseSendableItem,
    type RequestExample,
    sendableItemBody,
} from '@mandor/schema';

import { withoutAgentFiles } from './agent-files.js';
import { type ExampleChange, keepsExamples } from './example-change.js';
import { type Beside, updateItem, type WrittenItem } from './item-writes.js';
import type { McpContext } from './mcp-context.js';

type Target = { id: string; expectedHash: string };

type Edit = Target & {
    change: (examples: readonly RequestExample[], kind: string) => ExampleChange;
    /** What the same commit writes beside the request. */
    beside?: Beside;
};

/**
 * Writes the examples of a request of either kind, and answers the name of the one written. The
 * request is written as the app writes it, so one an old file kept in an old form leaves it.
 */
export async function editExamples(
    context: McpContext,
    { id, expectedHash, change, beside }: Edit,
): Promise<WrittenItem & { name: string }> {
    let name = '';

    function changed(item: CollectionItem): CollectionItem {
        const kind = effectiveItemKind(item.kind, item.body);

        if (!keepsExamples(kind)) {
            throw new Error(`"${id}" keeps no examples: only a request does.`);
        }

        const read = parseSendableItem(item);
        const left = change(read.examples, kind);

        name = left.name;

        const written = sendableItemBody({ ...read, examples: left.examples });

        return {
            ...item,
            kind,
            body: {
                ...withoutAgentFiles(written, item.body),
                // An old file kept a schema per status here; its examples were read carrying them.
                ...(Object.hasOwn(item.body, 'responseSchemas') && { responseSchemas: undefined }),
            },
        };
    }

    const written = await updateItem(context, {
        app: 'request',
        id,
        expectedHash,
        change: changed,
        ...(beside && { beside }),
    });

    return { ...written, name };
}
