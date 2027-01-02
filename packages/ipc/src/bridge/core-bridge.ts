import type { GrpcDefinitionsArea } from '../grpc/grpc-definitions-area.js';
import type {
    CollectionItemFields,
    CollectionNode,
    Environment,
    FolderChainLevel,
    Globals,
} from '@mandor/schema';
import type { AppArea } from './app-area.js';
import type { AuthArea } from './auth-area.js';
import type { CollectionChainRequest } from '../collection/collection-chain.js';
import type { CollectionSettingsWriteRequest } from '../collection/collection-settings-write.js';
import type { GlobalsReadRequest, GlobalsWriteRequest } from '../globals/globals-contract.js';
import type { CollectionCreateRequest } from '../collection/collection-create.js';
import type { CollectionDeleteRequest } from '../collection/collection-delete.js';
import type { CollectionMoveRequest } from '../collection/collection-move.js';
import type { CollectionReadItemRequest } from '../collection/collection-read-item.js';
import type { CollectionRenameRequest } from '../collection/collection-rename.js';
import type { CollectionWriteItemRequest } from '../collection/collection-write-item.js';
import type { CollectionReorderRequest } from '../collection/collection-reorder.js';
import type {
    CollectionSearchFound,
    CollectionSearchRequest,
} from '../collection/collection-search.js';
import type {
    CollectionPart,
    CollectionPartRequest,
    CollectionTreeRequest,
} from '../collection/collection-tree.js';
import type { ImportArea } from '../import/import-area.js';
import type { DocBridge } from '../doc/doc-bridge.js';
import type { ModelBridge } from '../named-model/model-bridge.js';
import type { ResponseBridge } from '../named-response/response-bridge.js';
import type { SavedGraphqlSchemaArea } from '../saved-graphql-schema/saved-graphql-schema-area.js';
import type { EnvironmentCreateRequest } from '../environment/environment-create.js';
import type { ActiveEnvironments } from '../environment/environment-active-load.js';
import type {
    EnvironmentDefaultLoadRequest,
    EnvironmentDefaultSaveRequest,
} from '../environment/environment-default.js';
import type { EnvironmentActiveSaveRequest } from '../environment/environment-active-save.js';
import type { EnvironmentDeleteRequest } from '../environment/environment-delete.js';
import type { EnvironmentListRequest } from '../environment/environment-list.js';
import type { EnvironmentUpdateRequest } from '../environment/environment-update.js';
import type { ExportOutline, ExportOutlineRequest } from '../export/export-outline.js';
import type { ExportProgress } from '../export/export-progress.js';
import type { ExportedFile } from '../export/export-jsonl.js';
import type { ExportWriteRequest } from '../export/export-write.js';
import type { Empty, Result } from '../result/result.js';
import type { SecretClearRequest } from '../secret/secret-clear.js';
import type { SecretKeptRequest } from '../secret/secret-kept.js';
import type { RevealedSecret, SecretRevealRequest } from '../secret/secret-reveal.js';
import type { SecretSetRequest } from '../secret/secret-set.js';
import type { PinSetRequest } from '../pins/pin-set.js';
import type { PinsLoadRequest } from '../pins/pins-load.js';
import type { Pins } from '../pins/pins-schema.js';
import type { SessionSaveRequest } from '../session/session-save.js';
import type { UiSession } from '../session/ui-session.js';
import type { ChangesArea } from './changes-area.js';
import type { ConflictArea } from './conflict-area.js';
import type { LimitsArea } from './limits-area.js';
import type { LogArea } from '../log/log-write.js';
import type { NetworkArea } from './network-area.js';
import type { ScriptsArea } from './scripts-area.js';
import type { NoticeArea } from './notice-area.js';
import type { OriginArea } from './origin-area.js';
import type { UpdateArea } from './update-area.js';
import type { WorkspaceArea } from './workspace-area.js';
import type { MenuEditPush } from '../menu/menu-edit.js';
import type { MenuLanguageRequest } from '../menu/menu-language.js';
import type { RepoArea } from './repo-area.js';
import type { WindowMaximizedPush } from '../window/window-maximized.js';
import type { WindowPopupMenuRequest } from '../window/window-popup-menu.js';
import type { WindowTextCommandRequest } from '../window/window-text-command.js';
import type { WindowZoom, WindowZoomedPush, WindowZoomRequest } from '../window/window-zoom.js';

/** What a subscription returns: its own unsubscribe. The emitter never crosses the bridge. */
export type Unsubscribe = () => void;

/**
 * What the host serves to the window of every app, grouped by area. An app whose window needs
 * more extends it with areas of its own, beside their channels; the core never names them.
 * Every method answers with a Result and every payload is validated against the schema of its
 * channel at both edges. Members are function properties, not methods: a reference like
 * `bridge.collections.tree` must stay safe to pass around. No channel names a path: the renderer
 * asks for origins and workspaces, and main resolves them against the active origin, which it
 * alone knows the directory of.
 */
export type CoreBridge = {
    origin: OriginArea;
    changes: ChangesArea;
    workspace: WorkspaceArea;
    auth: AuthArea;
    /** The globals of the active origin: an environment every workspace of it shares. */
    globals: {
        read: (input: GlobalsReadRequest) => Promise<Result<Globals>>;
        write: (input: GlobalsWriteRequest) => Promise<Result<Globals>>;
    };
    collections: {
        /** Structure, names and order of one workspace. Bodies stay on disk until one is opened. */
        tree: (input: CollectionTreeRequest) => Promise<Result<CollectionNode[]>>;
        /** The same for some collections, with the name of every one that stands, in order. */
        part: (input: CollectionPartRequest) => Promise<Result<CollectionPart>>;
        move: (input: CollectionMoveRequest) => Promise<Result<Empty>>;
        /** Arranges the siblings of one folder, which is the one file a reorder writes. */
        reorder: (input: CollectionReorderRequest) => Promise<Result<Empty>>;
        /** Both rewrite the name in the file and answer nothing: the path is an id and stays. */
        renameFolder: (input: CollectionRenameRequest) => Promise<Result<Empty>>;
        renameItem: (input: CollectionRenameRequest) => Promise<Result<Empty>>;
        /** Answers with the path the new node took, so the tree can point at what it made. */
        create: (input: CollectionCreateRequest) => Promise<Result<string>>;
        delete: (input: CollectionDeleteRequest) => Promise<Result<Empty>>;
        /** The body of one item, flat. Whoever owns the kind validates what it means. */
        readItem: (input: CollectionReadItemRequest) => Promise<Result<CollectionItemFields>>;
        /** Merges into the file, so comments and keys of another window survive the write. */
        writeItem: (input: CollectionWriteItemRequest) => Promise<Result<Empty>>;
        search: (input: CollectionSearchRequest) => Promise<Result<CollectionSearchFound>>;
        /**
         * The chain above a place in one read: every collection and folder, the closest first,
         * and the workspace last. Variables, auth and headers of the window all come from it.
         */
        chain: (input: CollectionChainRequest) => Promise<Result<FolderChainLevel[]>>;
        /** Patches what the window edits of a collection or a folder: its words and variables. */
        writeSettings: (input: CollectionSettingsWriteRequest) => Promise<Result<Empty>>;
    };
    import: ImportArea;
    /** The gRPC definitions of a workspace: a request of Request and a connection of Realtime. */
    grpc: GrpcDefinitionsArea;
    environment: {
        create: (input: EnvironmentCreateRequest) => Promise<Result<Environment>>;
        list: (input: EnvironmentListRequest) => Promise<Result<Environment[]>>;
        update: (input: EnvironmentUpdateRequest) => Promise<Result<Environment>>;
        delete: (input: EnvironmentDeleteRequest) => Promise<Result<Empty>>;
        loadActive: () => Promise<Result<ActiveEnvironments>>;
        saveActive: (input: EnvironmentActiveSaveRequest) => Promise<Result<Empty>>;
        /** The environment a workspace takes when nobody chose one, from its own file. */
        loadDefault: (
            input: EnvironmentDefaultLoadRequest,
        ) => Promise<Result<{ environmentId: string | null }>>;
        /** Sets that default, or takes it away with null; it travels with the workspace. */
        saveDefault: (input: EnvironmentDefaultSaveRequest) => Promise<Result<Empty>>;
    };
    secret: {
        set: (input: SecretSetRequest) => Promise<Result<Empty>>;
        clear: (input: SecretClearRequest) => Promise<Result<Empty>>;
        /** One value, by name, because the owner asked. There is no call that reads them all. */
        reveal: (input: SecretRevealRequest) => Promise<Result<RevealedSecret>>;
        /** The names that have a value on this machine. Never the values themselves. */
        kept: (input: SecretKeptRequest) => Promise<Result<string[]>>;
    };
    export: {
        /** What one workspace would export in a format the app listed, as a tree; nothing is written. */
        outline: (input: ExportOutlineRequest) => Promise<Result<ExportOutline>>;
        /**
         * Writes the leaves left marked at the path the dialog of the system answers; null when
         * closed or stopped. One at a time: another while one runs is refused.
         */
        write: (input: ExportWriteRequest) => Promise<Result<ExportedFile>>;
        /**
         * Cuts the write in progress, which then leaves nothing on disk, and lets go of what is
         * kept to write again.
         */
        stop: () => Promise<Result<Empty>>;
        /** Lets go of what was read to show the outline. A write under way is not touched. */
        release: () => Promise<Result<Empty>>;
        /**
         * Writes again, where it was going, the last export of several documents that failed;
         * `not-found` when nothing is kept of one.
         */
        retry: () => Promise<Result<ExportedFile>>;
        /** How far the write in progress is, document by document. */
        onProgress: (handler: (push: ExportProgress) => void) => Unsubscribe;
    };
    doc: DocBridge;
    model: ModelBridge;
    response: ResponseBridge;
    /** The GraphQL schemas the workspace keeps, which either app reads to build and check a query. */
    savedGraphqlSchemas: SavedGraphqlSchemaArea;
    /** What this person keeps on top of the lateral. It stays on this machine. */
    pins: {
        load: (input: PinsLoadRequest) => Promise<Result<Pins>>;
        set: (input: PinSetRequest) => Promise<Result<Empty>>;
    };
    session: {
        load: () => Promise<Result<UiSession>>;
        save: (input: SessionSaveRequest) => Promise<Result<Empty>>;
    };
    menu: {
        /** The renderer owns the language preference, so it says which one the menu speaks. */
        speak: (input: MenuLanguageRequest) => Promise<Result<Empty>>;
        /** The document's history lives in the window, so the menu hands it the step to take. */
        onEditStep: (handler: (push: MenuEditPush) => void) => Unsubscribe;
        /** The Settings entry of the menu was clicked: the dialog lives here, so the menu asks for it. */
        onSettings: (handler: () => void) => Unsubscribe;
    };
    app: AppArea;
    window: {
        minimize: () => Promise<Result<Empty>>;
        toggleMaximize: () => Promise<Result<Empty>>;
        close: () => Promise<Result<Empty>>;
        onMaximizedChange: (handler: (push: WindowMaximizedPush) => void) => Unsubscribe;
        /** The coordinates are the corner of the button that was clicked, in the window. */
        popupAppMenu: (input: WindowPopupMenuRequest) => Promise<Result<Empty>>;
        /** Cuts, copies, pastes or selects in whatever holds the focus of the window. */
        textCommand: (input: WindowTextCommandRequest) => Promise<Result<Empty>>;
        /** Moves the zoom of the whole window a step, or only asks where it stands. */
        zoom: (input: WindowZoomRequest) => Promise<Result<WindowZoom>>;
        onZoomed: (handler: (push: WindowZoomedPush) => void) => Unsubscribe;
        /** Starts the app over once what was being written has landed. */
        relaunch: () => Promise<Result<Empty>>;
        /** Says the window drew what it restored: main notes the moment in the log of the start. */
        ready: () => Promise<Result<Empty>>;
    };
    repo: RepoArea;
    conflict: ConflictArea;
    notice: NoticeArea;
    network: NetworkArea;
    scripts: ScriptsArea;
    update: UpdateArea;
    limits: LimitsArea;
    log: LogArea;
};
