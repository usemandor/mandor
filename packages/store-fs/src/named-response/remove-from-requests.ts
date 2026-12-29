import { type CollectionItem, parseCollectionItem, responseRefOf } from '@mandor/schema';

import { itemFile } from '../collection/collection-path.js';
import { itemTextWith } from '../collection/item-text-with.js';
import { documentTextWith } from '../disk/document-text.js';
import { inGroups } from '../disk/in-groups.js';
import { parsedDocument } from '../disk/parsed-document.js';
import { readTextOrNull } from '../disk/read-text.js';
import { type FileText, landTexts } from '../import/land-texts.js';
import { LANDING_DISK, type LandingDisk } from '../import/landing-disk.js';

/** The text of the item without its call to the response; `null` when it has none. */
function withoutCall(text: string, name: string): string | null {
    const item = parseCollectionItem(parsedDocument(text).toJS());
    const held: unknown = item.body['examples'];
    const examples: unknown[] = Array.isArray(held) ? held : [];
    const left = examples.filter((entry) => responseRefOf(entry) !== name);

    if (left.length === examples.length) {
        return null;
    }

    // A request left with none says nothing of examples, as one that never had any.
    if (left.length === 0) {
        return documentTextWith(parsedDocument(text), { examples: undefined });
    }

    const kept: CollectionItem = { ...item, body: { ...item.body, examples: left } };

    return itemTextWith(text, kept);
}

async function uncalled(file: string, name: string): Promise<FileText | null> {
    const text = await readTextOrNull(file);
    const next = text === null ? null : withoutCall(text, name);

    return next === null ? null : { file, text: next };
}

/** Takes the call to a shared response off the requests told, as an addition is taken back. */
export async function removeResponseFromRequests(
    root: string,
    workspaceId: string,
    { name, paths }: { name: string; paths: readonly string[] },
    disk: LandingDisk = LANDING_DISK,
): Promise<void> {
    const texts = await inGroups(paths, (path) =>
        uncalled(itemFile(root, workspaceId, path), name),
    );

    await landTexts(
        root,
        texts.filter((text) => text !== null),
        disk,
    );
}
