import type { ImportResource } from '../resource/import-resource.js';
import type { InteropScope } from '../scope/interop-scope.js';
import type { WorkspaceData } from '../workspace/workspace-data.js';
import type { UnwrittenKinds } from '../workspace/outline-kind.js';
import type { UnkeptLevels } from '../workspace/unkept-parts.js';
import type { BesideKind } from '../workspace/workspace-data-in-scope.js';
import type { InteropInput } from './interop-input.js';

/**
 * A document of a format while it is still data: an object, which is what JSON and YAML write.
 * The border redacts it here, before it is text, so a value is never split by how it prints.
 */
export type FormatDocument = Record<string, unknown>;

/** One file of an import. The path is relative: a folder keeps the shape it had. */
export type InteropFile = { path: string; text: string };

/** What an import carries: the name the document gave itself, and what the workspace holds of it. */
export type InteropRead = {
    name: string;
    resources: ImportResource[];
    /**
     * The same document as it comes in whole, for a format whose requests can lean on the
     * environment and the auth of a workspace: a plan takes it in place of `resources` where the
     * document already leans on the one it goes into.
     */
    leaning?: ImportResource[] | undefined;
};

/** One file of an export, still data: the path it takes inside what the user picked. */
export type FormatFile = {
    path: string;
    /**
     * What it carries, by name: a collection or an environment. Null is what has no name a
     * person gave it, the global variables: whoever shows it says it in its own language.
     */
    of: string | null;
    /**
     * The directory of a document written as several files: the ones that share it are one
     * document. Absent, the file is a whole document.
     */
    folder?: string;
    document: FormatDocument;
};

/**
 * What the pipeline asks of a format once it is loaded. Importing reads files into what the
 * workspace holds; exporting writes the workspace as documents, and each document as text.
 * Nothing past these three knows which format it was.
 */
export type InteropCodec = {
    /** Refuses with `problems` when the files are not a document of the format. */
    read: (files: readonly InteropFile[], scope: InteropScope) => Promise<InteropRead>;
    documentsOf: (data: WorkspaceData) => FormatFile[];
    textOf: (document: FormatDocument) => string;
    /** The document as JSON, for a format whose documents may be written either way. */
    jsonOf?: (document: FormatDocument) => string;
};

/**
 * A format as the app lists it. The codec loads when an import or an export asks for it: a
 * parser weighs megabytes, and listing a format must not load one at startup.
 */
export type InteropFormat = {
    /** What the renderer names when it asks for this format. */
    id: string;
    /** How the dialogs of the system name its files. */
    label: string;
    /** The extensions of the files it imports, without the dot. */
    reads: readonly string[];
    /**
     * The files that make the folder holding one of them a single document of this format, with
     * everything under it. Absent, each file is a document on its own.
     */
    roots?: readonly string[];
    /**
     * Texts a document of this format carries near its top, so a file that does not parse can
     * still be told as one of them.
     */
    marks: readonly string[];
    /** A document of this format is a whole workspace, which lands as one of its own. */
    ownWorkspace?: boolean;
    /** The extensions of the files it exports, without the dot. */
    writes: readonly string[];
    /** Its documents may also be written as JSON, into a `.json` file. */
    json?: boolean;
    /** What it covers: a format that lists `workspace` can carry the whole workspace. */
    scopes: readonly InteropScope[];
    /**
     * What of the workspace it takes along when a collection is what leaves: a document that
     * describes an API also says where it is served and what to read before calling it. Absent,
     * a collection leaves alone.
     */
    beside?: readonly BesideKind[];
    /** What the person picks to import it. */
    input: InteropInput;
    /**
     * What of a workspace the format has no place for, by the kind of node, with the reason the
     * export gives for leaving it out. A kind not named here is written.
     */
    unwritten: UnwrittenKinds;
    /**
     * What it does not keep of a collection or a folder, or keeps somewhere else, by the part of
     * the level, with the phrase the export says of it. A part not named here is kept.
     */
    unkept: UnkeptLevels;
    /**
     * Whether the files look like a document of this format. It reads the shape of the root and
     * nothing else, and never loads the codec: the app asks every format it lists before it
     * knows which one to load.
     */
    sniff: (files: readonly InteropFile[]) => boolean;
    load: () => Promise<InteropCodec>;
};
