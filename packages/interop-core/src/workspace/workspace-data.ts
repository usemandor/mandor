import type {
    CollectionItem,
    Connection,
    ConcreteAuth,
    Environment,
    PlainVariable,
    GrpcDefinition,
    SavedGraphqlSchema,
    RequestLine,
    RequestScripts,
    ResponseContent,
    Variable,
} from '@mandor/schema';

/**
 * What a collection or a folder declares, never what it inherits: a copy of the inherited in every
 * level could not tell, on the way back, what was said here from what came from above.
 */
export type WorkspaceFolderSettings = {
    /** The words the level says about itself; absent when it says nothing. */
    description?: string | undefined;
    variables: readonly PlainVariable[];
    /** The auth the level decides; absent when unset or `{ inherit: true }`. */
    auth?: ConcreteAuth | undefined;
    headers: readonly RequestLine[];
    /** The scripts of the level, one per event, written here or brought by an import; absent when there are none. */
    scripts?: RequestScripts | undefined;
};

/** One folder of a collection: what it declares, the folders inside it and its own items, read. */
export type WorkspaceFolderNode = {
    name: string;
    settings: WorkspaceFolderSettings;
    folders: readonly WorkspaceFolderNode[];
    /** The items the folder itself holds, not the ones of the folders below it. */
    items: readonly CollectionItem[];
    /**
     * Which kind comes next as the person arranged them. Absent: the folders, then the items.
     * Whoever writes a format that keeps the arrangement reads it through `childrenInOrder`.
     */
    sequence?: readonly ('folder' | 'item')[] | undefined;
};

/** One collection of the workspace: the top of a tree, with the same shape as what hangs from it. */
export type WorkspaceCollectionSource = WorkspaceFolderNode;

/**
 * One note of the workspace: the name of its file, the title it is known by and the text in it,
 * exactly as it sits on disk. The title is also in the text, in its front matter; it is kept
 * apart so that whoever reads the workspace need not parse the text to name the note, and so is
 * the body, for whoever writes what the note says and not the file.
 */
export type WorkspaceDoc = {
    name: string;
    title: string;
    text: string;
    /** The text without its front matter: what a person reads. */
    body: string;
    /** The titles of the folders it is in, outermost first; absent at the top. */
    folder?: readonly string[] | undefined;
};

/** One JSON Schema the workspace names: a `$ref` calls it by `name`. */
export type WorkspaceModel = {
    name: string;
    description?: string | undefined;
    /** The JSON text as it sits on disk, comments and all. */
    schema: string;
    /** The names of the folders it is in, outermost first; absent at the top. */
    folder?: readonly string[] | undefined;
};

/** One shared response of the workspace: the examples that call it name it. */
export type WorkspaceResponse = ResponseContent & {
    name: string;
    /** The names of the folders it is in, outermost first; absent at the top. */
    folder?: readonly string[] | undefined;
};

/**
 * The workspace as the turn to IR receives it: data, never paths. Whoever gathers it reads the
 * disk and the store; nothing here knows where the files live, the same bargain the other way
 * keeps with the document that arrives as text.
 */
export type WorkspaceData = {
    /** What the workspace calls itself, as the document will want to when it leaves. */
    name: string;
    /**
     * The version the document will carry, for a format that has a place for one. Absent: the
     * workspace keeps none, and the format writes the one it always did.
     */
    version?: string | undefined;
    /**
     * The names the app gives a saved example on its own. A format that says what an answer is
     * by the names of its examples takes none of these for one somebody wrote.
     */
    givenExampleNames?: readonly string[] | undefined;
    /**
     * What the workspace says of itself, for a document that has a place for it. A collection
     * export gives it the description of the one collection it was opened on; absent when there is none.
     */
    description?: string | undefined;
    connections: readonly Connection[];
    environments: readonly Environment[];
    /**
     * The environments the addresses of the connections are read against, when they are not those
     * that leave: a connection tells its address whole even when its environment stays behind.
     * Absent: `environments`.
     */
    connectionEnvironments?: readonly Environment[] | undefined;
    /** The id of the environment the workspace takes when nobody chose one. */
    defaultEnvironment?: string | undefined;
    /** Its `{{name}}` were written with their values, so what a document says of them is filled. */
    valuesWritten?: boolean | undefined;
    /** The workspace's own auth; absent when unset or `{ inherit: true }`. */
    auth?: ConcreteAuth | undefined;
    /**
     * Set when the one collection took the auth of the workspace as its own on leaving without
     * it: a document with a default still asks it of everything.
     */
    authMovedDown?: boolean | undefined;
    /**
     * The globals of the origin the workspace lives in, every secret with an empty value: a
     * format with globals carries them as such, one without carries them at its lowest level.
     */
    globals: readonly Variable[];
    /** The notes of the workspace, by the name of their file. */
    docs: readonly WorkspaceDoc[];
    /** The models of the workspace in the order its tree shows them; absent when none were read. */
    models?: readonly WorkspaceModel[] | undefined;
    /** The shared responses in the order the tree of models shows them; absent when there are none. */
    responses?: readonly WorkspaceResponse[] | undefined;
    /** The collections of the workspace, one source per collection, in the order of the top level. */
    collections: readonly WorkspaceCollectionSource[];
    /**
     * The GraphQL schemas the workspace keeps, SDL whole. Only the native bundle carries them;
     * absent when whoever gathered the workspace read none.
     */
    graphqlSchemas?: readonly SavedGraphqlSchema[] | undefined;
    /** The `.proto` contracts its gRPC requests are written against. */
    grpcDefinitions?: readonly GrpcDefinition[] | undefined;
};
