import {
    childPath,
    type CollectionItem,
    type FolderSettings,
    parseCollectionItem,
    parseCollectionsFile,
    parseFolderSettings,
    reconciledOrder,
} from '@mandor/schema';

import { fileStampOf } from '../disk/file-stamp.js';
import type { LoadWarning } from '../disk/load-warning.js';
import { nameOfYaml } from '../disk/name-of-yaml.js';
import { parsedRead } from '../disk/read-document.js';
import { readTextOrNull } from '../disk/read-text.js';
import { collectionEntries } from './collection-entries.js';
import { type CollectionLevel, levelFile, levelOf } from './collection-level.js';
import { collectionDir, collectionsFile, folderDir, itemFile } from './collection-path.js';
import { emptyFolderSettings } from './read-folder-settings.js';

/** A collection or a folder as the walk meets it. */
export type WalkedLevel = {
    /** Whether a file says it: without one, the level is called like its directory. */
    hasFile: boolean;
    kind: CollectionLevel;
    path: string;
    settings: FolderSettings;
};

/** What was made of items before, by their files: those are not read or parsed again. */
export type KeptMakes<T> = {
    /** What was made of a file whose stamp says it was not written since: it is not even read. */
    unwritten: (path: string, stamp: string) => T | undefined;
    /** Holds on to the stamp of a file just listed, once it can tell the next write apart. */
    trust: (path: string, stamp: string) => void;
    of: (path: string, text: string) => T | undefined;
    /** Answers what is to be held of what was just made. */
    keep: (path: string, text: string, made: T) => T;
};

/** What a walk makes of each thing it meets. What it makes `null` of is held by nobody. */
export type WalkMakers<T> = {
    item: (path: string, item: CollectionItem) => T | null;
    kept?: KeptMakes<T>;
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
async function standingIn<T>(walk: Walk<T>): Promise<string[]> {
    const { root, warnings, workspaceId } = walk;
    const order = await orderIn(walk);
    const { folders, items } = await collectionEntries(collectionDir(root, workspaceId));

    warnings.push(
        ...(await Promise.all(items.map((name) => looseItem(itemFile(root, workspaceId, name))))),
    );

    return reconciledOrder(order, folders);
}

/** The order of the top level: none without its file, or with one nobody can read, warned of. */
async function orderIn<T>(walk: Walk<T>): Promise<readonly string[]> {
    const source = collectionsFile(walk.root, walk.workspaceId);
    const text = await textOf(walk, source);
    const file = text === null ? undefined : saidBy(walk, source, text, parseCollectionsFile);

    return file?.order ?? [];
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

/** The text of a file, or `null` without one. One the disk does not give is named in a warning. */
async function textOf<T>({ warnings }: Walk<T>, file: string): Promise<string | null> {
    try {
        return await readTextOrNull(file);
    } catch (error) {
        warnings.push({ path: file, message: String(error) });

        return null;
    }
}

/** What a text says, or nothing when it cannot be read, which is warned of. */
function saidBy<T, V>(
    walk: Walk<T>,
    file: string,
    text: string,
    parse: (input: unknown) => V,
): V | undefined {
    const read = parsedRead(file, text, parse);

    if (!read.ok) {
        walk.warnings.push(read.warning);

        return undefined;
    }

    return read.value;
}

async function madeOfLevel<T>(walk: Walk<T>, path: string): Promise<T | null> {
    const { make, root, workspaceId } = walk;
    const source = levelFile(root, workspaceId, path);
    const text = await textOf(walk, source);
    // No file is no fault: the group is what its directory says.
    const file = text === null ? undefined : saidBy(walk, source, text, parseFolderSettings);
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

async function madeOfItem<T>(walk: Walk<T>, path: string): Promise<T | null> {
    const file = itemFile(walk.root, walk.workspaceId, path);
    const { kept } = walk.make;

    if (kept === undefined) {
        return madeOfFile(walk, path, file);
    }

    // Asked before the file is read: a write in between leaves a stamp that is already old.
    const stamp = await fileStampOf(file);
    const standing = stamp === undefined ? undefined : kept.unwritten(path, stamp.key);

    if (standing !== undefined) {
        return standing;
    }

    const made = await madeOfFile(walk, path, file);

    if (stamp?.isSettled === true) {
        kept.trust(path, stamp.key);
    }

    return made;
}

/** An item nobody can read is left out and named in a warning, never guessed at. */
async function madeOfFile<T>(walk: Walk<T>, path: string, file: string): Promise<T | null> {
    const text = await textOf(walk, file);

    if (text === null) {
        return null;
    }

    return walk.make.kept?.of(path, text) ?? madeAnew(walk, path, file, text);
}

function madeAnew<T>(walk: Walk<T>, path: string, file: string, text: string): T | null {
    const item = saidBy(walk, file, text, parseCollectionItem);
    const made = item === undefined ? null : walk.make.item(path, item);

    return made === null ? null : (walk.make.kept?.keep(path, text, made) ?? made);
}
