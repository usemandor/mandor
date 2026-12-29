import type { FolderSetting, InteropFormat, StorableKind } from '@mandor/interop-core';
import type { WorkspaceKind } from '@mandor/schema';
import type { ScriptVariables } from '@mandor/runner';

import type { AboutHandlerDeps } from '../about/about.handlers.js';
import type { AppearanceHandlerDeps } from '../window/appearance.handlers.js';
import type { Imports } from '../import/open-imports.js';
import type { HandlerIpc } from '../ipc/handler-ipc.js';
import type { PushTarget } from '../ipc/push-to-window.js';
import type { Logger } from '../log/create-logger.js';
import type { AppMenuHolder } from '../menu/app-menu-holder.js';
import type { HostScripts, RunScripts } from '../script/scripts.handlers.js';
import type { NoticeOutbox } from '../notice/raise-notice.js';
import type { UpdateHandlerDeps } from '../update/update.handlers.js';
import type { WatchableWindow } from '../window/maximized-events.js';
import type { SenderWindow } from '../window/window-of.js';
import type { ZoomControl } from '../window/window-zoom.js';
import type { WorkspaceHandlerDeps } from '../workspace/workspace.handlers.js';
import type { StartupTimeline } from './startup-timeline.js';

/** Everything the handlers of main need that the app decides or the runtime found out. */
export type HandlerDeps = {
    kind: WorkspaceKind;
    /** The folder of the app on disk: the copies of its origins sit in it. */
    repoFolder: string;
    userDataDir: string;
    logger: Logger;
    /**
     * The window the app opened, as exactly what the handlers use: a target for pushes and a
     * watcher of its maximized state. Named structurally, like every other window here, so a
     * node test can stand in for it without Electron.
     */
    window: PushTarget & WatchableWindow;
    /** The one outbox of this window: what main says without being asked goes through it. */
    notices: NoticeOutbox;
    /** What finds and installs updates, and the page to send the installs that cannot update by themselves. */
    update: Pick<
        UpdateHandlerDeps,
        'port' | 'support' | 'homepage' | 'openExternal' | 'settle' | 'schedule'
    >;
    /** Who the app is and where its licenses are, as the process reports them. */
    about: AboutHandlerDeps;
    /** The system the colour scheme of the window is handed to. */
    appearance: AppearanceHandlerDeps;
    /** The options menu, installed by the runtime before the window exists. */
    holder: AppMenuHolder<SenderWindow>;
    /** The zoom of the window, kept from one run to the next. */
    zoom: ZoomControl;
    /** The marks of this start, which the window completes by saying it is ready. */
    timeline: StartupTimeline;
    /** The channels this app answers and the other does not, registered after the common ones. */
    handlers: readonly AppHandlers[];
    /** The documents this app imports and exports. The host names none of them. */
    formats: readonly InteropFormat[];
    /** The list of documents being imported, which outlives the window. */
    imports: Pick<Imports, 'tray' | 'queue'>;
    /** What this machine approved, whether scripts run at all, their workers and what they set. */
    scripts: HostScripts;
    /** The kinds of leaf this app keeps; an import leaves out the others with their reason. */
    stores: readonly StorableKind[];
    /** What this app keeps of a collection or a folder; an import leaves out the others. */
    folderSettings: readonly FolderSetting[];
} & Pick<WorkspaceHandlerDeps, 'forgetWorkspace'>;

/** What main knows once the window exists, handed to the handlers an app brings of its own. */
export type AppHandlerContext = Pick<HandlerDeps, 'window' | 'userDataDir' | 'logger'> & {
    scripts: RunScripts;
    /** How a module of the app tells the person something; the one outbox of this window. */
    notices: NoticeOutbox;
    /** What scripts set, the same values the window clears: one for the handlers of this window. */
    scriptVariables: ScriptVariables;
};

/**
 * The handlers one app registers on top of the common ones, and their disposers in the order
 * they were made. The host names none of them: what only one app answers is that app's code.
 */
export type AppHandlers = (ipc: HandlerIpc, context: AppHandlerContext) => (() => void)[];
