import {
    childPath,
    type CollectionItem,
    type FolderSettings,
    parseCollectionItem,
    reconciledOrder,
} from '@mandor/schema';

import type { LoadWarning } from '../disk/load-warning.js';
import { nameOfYaml } from '../disk/name-of-yaml.js';
import { readDocument } from '../disk/read-document.js';
import { readTextOrNull } from '../disk/read-text.js';
import { collectionEntries } from './collection-entries.js';
import { type CollectionLevel, levelOf } from './collection-level.js';
import { collectionDir, folderDir, itemFile } from './collection-path.js';
import { readCollectionsFile } from './read-collections-file.js';
import { emptyFolderSettings, readFolderFile } from './read-folder-settings.js';

/** A collection or a folder as the walk meets it. */
export type WalkedLevel = {
    /** Whether a file says it: without one, the level is called like its directory. */
    hasFile: boolean;
    kind: CollectionLevel;
    path: string;
    settings: FolderSettings;
};

/** What a walk makes of each thing it meets. What it makes `null` of is held by nobody. */
export type WalkMakers<T> = {
    item: (path: string, item: CollectionItem) => T | null;
    /** A level is made after everything it holds, which comes in its order. */
    level: (level: WalkedLevel, held: T[]) => T | null;
};

export type Walked<T> = {
    /** What was made of each collection walked. */
    made: T[];
    /** The name of every collection the workspace holds, walked or not, in their order. */
    standing: string[];
    warnings: LoadWarning[];
};

/** What one walk carries along: where it is reading, and what it could not read. */
type Walk<T> = {
    make: WalkMakers<T>;
    root: string;
    warnings: LoadWarning[];
    workspaceId: string;
};

/**
 * Goes over the collections of a workspace, or over the ones wanted, reading each file once and
 * keeping of it only what is made on the spot. Disk is the truth about what exists and the order
 * files only say how to arrange it, so an order that lies costs an arrangement and never an item.
 */
export async function walkCollections<T>(
    root: string,
    workspaceId: string,
    make: WalkMakers<T>,
    isWanted: (name: string) => boolean = () => true,
): Promise<Walked<T>> {
    const walk: Walk<T> = { make, root, workspaceId, warnings: [] };
    const standing = await standingIn(walk);
    const made = await Promise.all(
        standing.filter((name) => isWanted(name)).map((name) => madeOfLevel(walk, name)),
    );

    return { made: made.filter((each) => each !== null), standing, warnings: walk.warnings };
}

/**
 * The collections of the workspace, in their order. The top level holds nothing else: an item file
 * that lost its folder is a shape the workspace does not draw, so it is named in a warning and
 * left out, like an unreadable one.
 */
async function standingIn<T>({ root, warnings, workspaceId }: Walk<T>): Promise<string[]> {
    const { order } = await readCollectionsFile(root, workspaceId);
    const { folders, items } = await collectionEntries(collectionDir(root, workspaceId));

    warnings.push(
        ...(await Promise.all(items.map((name) => looseItem(itemFile(root, workspaceId, name))))),
    );

    return reconciledOrder(order, folders);
}

/** The warning of an item with no collection above it, with the name it carries when it has one. */
async function looseItem(file: string): Promise<LoadWarning> {
    const name = nameOfYaml(await readTextOrNull(file));

    return {
        path: file,
        message: 'the top level holds collections, not items',
        ...(name === '' ? {} : { name }),
    };
}

async function madeOfLevel<T>(walk: Walk<T>, path: string): Promise<T | null> {
    const { make, root, workspaceId } = walk;
    const file = await readFolderFile(root, workspaceId, path);
    const settings = file ?? emptyFolderSettings(root, workspaceId, path);
    const held = await heldIn(walk, path, settings.order);

    return make.level({ hasFile: file !== undefined, kind: levelOf(path), path, settings }, held);
}

/** What hangs from a level, read all at once: one file after another takes several times as long. */
async function heldIn<T>(walk: Walk<T>, path: string, order: readonly string[]): Promise<T[]> {
    const { folders, items } = await collectionEntries(
        folderDir(walk.root, walk.workspaceId, path),
    );
    const made = await Promise.all(
        reconciledOrder(order, [...folders, ...items]).map((name) => {
            const child = childPath(path, name);

            return folders.includes(name) ? madeOfLevel(walk, child) : madeOfItem(walk, child);
        }),
    );

    return made.filter((each) => each !== null);
}

/** An item nobody can read is left out and named in a warning, never guessed at. */
async function madeOfItem<T>(walk: Walk<T>, path: string): Promise<T | null> {
    const { make, root, warnings, workspaceId } = walk;
    const read = await readDocument(itemFile(root, workspaceId, path), parseCollectionItem);

    if (!read.ok) {
        warnings.push(read.warning);

        return null;
    }

    return make.item(path, read.value);
}
