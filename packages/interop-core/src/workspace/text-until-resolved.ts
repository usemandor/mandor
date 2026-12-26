import { type CollectionItem, scanTemplate } from '@mandor/schema';
import { z } from 'zod';

import { exactJsonOf } from '../format/exact-json.js';
import { sentBodyOf } from './unkept-of-item.js';
import { walkedFolders, type WalkedLevel } from './walked-folders.js';
import type { WorkspaceData } from './workspace-data.js';

/** The texts of an item a document writes as JSON when they read as it. */
const textsSchema = z.object({
    body: z
        .object({
            type: z.string(),
            content: z.string().optional(),
            variables: z.string().optional(),
        })
        .optional()
        .catch(undefined),
    examples: z.array(z.object({ contentType: z.string(), body: z.string() })).catch([]),
    payload: z.string().optional().catch(undefined),
    payloadType: z.string().default('json').catch(''),
});

const JSON_TYPE = /^application\/([^;]*\+)?json\b/iu;

/** A JSON text only once its variables are written, as `{"size": {{pageSize}}}`. */
export function isJsonOnlyOnceResolved(text: string): boolean {
    const segments = scanTemplate(text);
    const filled = segments.map((each) => ('name' in each ? '0' : each.text)).join('');

    return (
        segments.some(({ kind }) => kind === 'variable') &&
        exactJsonOf(text) === undefined &&
        exactJsonOf(filled) !== undefined
    );
}

/** Where each type of body writes its JSON; the rest write none. */
const BODY_TEXT: Readonly<Record<string, 'content' | 'variables'>> = {
    json: 'content',
    graphql: 'variables',
};

function textsOf(item: CollectionItem): (string | undefined)[] {
    const { body, payload, payloadType } = textsSchema.parse(sentBodyOf(item));
    const { examples } = textsSchema.parse(item.body);
    const written = BODY_TEXT[body?.type ?? ''];

    return [
        written && body?.[written],
        ...[payload].filter(() => payloadType === 'json'),
        ...examples
            .filter(({ contentType }) => JSON_TYPE.test(contentType))
            .map((example) => example.body),
    ];
}

function namedIn(item: CollectionItem, levels: readonly WalkedLevel[]): string[] {
    const asText = textsOf(item).some((text) => isJsonOnlyOnceResolved(text ?? ''));

    return asText ? [[...levels.map(({ name }) => name).reverse(), item.name].join('/')] : [];
}

/**
 * The items with a JSON text that leaves a document as a plain text, since it is JSON only with
 * its variables written: whoever exports keeping them is told which, by their place.
 */
export function namesOfTextUntilResolved(workspace: WorkspaceData): string[] {
    return workspace.collections.flatMap((collection) => {
        const folders = walkedFolders(collection.folders, undefined, [], [collection]);
        const inside = folders.flatMap(({ folder, levels }) =>
            folder.items.flatMap((item) => namedIn(item, levels)),
        );

        return [...inside, ...collection.items.flatMap((item) => namedIn(item, [collection]))];
    });
}
