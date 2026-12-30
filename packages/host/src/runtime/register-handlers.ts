import { createPlainI18n } from '@mandor/i18n';

import { registerAboutHandlers } from '../about/about.handlers.js';
import { registerAppearanceHandlers } from '../window/appearance.handlers.js';
import { registerCollectionHandlers } from '../collection/collection.handlers.js';
import { registerFolderSettingsHandlers } from '../collection/folder-settings.handlers.js';
import { registerGlobalsHandlers } from '../globals/globals.handlers.js';
import { registerDefaultEnvironmentHandlers } from '../environment/default-environment.handlers.js';
import { registerAuthHandlers } from '../auth/auth.handlers.js';
import { registerAuthTokenHandlers } from '../auth/auth-token.handlers.js';
import { registerConflictHandlers } from '../conflict/conflict.handlers.js';
import { registerDocHandlers } from '../doc/doc.handlers.js';
import { registerModelHandlers } from '../named-model/model.handlers.js';
import { registerEnvironmentHandlers } from '../environment/environment.handlers.js';
import { registerImportTrayHandlers } from '../import/import-tray.handlers.js';
import { systemOpenDialog } from '../import/system-open-dialog.js';
import { registerExportHandlers } from '../export/export.handlers.js';
import { systemSaveDialog } from '../export/system-save-dialog.js';
import { systemSaveFolder } from '../export/system-save-folder.js';
import { openFiltersOf, saveFiltersOf } from '../interop/format-filters.js';
import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { loggedIpc } from '../ipc/logged-ipc.js';
import { redactedIpc } from '../ipc/redacted-ipc.js';
import { logCommitFailures } from '../repo/log-commit-failures.js';
import { logConflictRecords } from '../repo/log-conflict-records.js';
import { registerMenuHandlers } from '../menu/menu.handlers.js';
import { registerWindowLogHandlers } from '../log/window-log.handlers.js';
import { registerNetworkHandlers } from '../network/network.handlers.js';
import { registerScriptsHandlers } from '../script/scripts.handlers.js';
import { registerScriptVariablesHandlers } from '../script/script-variables.handlers.js';
import { systemChooseNetworkFile } from '../network/system-choose-network-file.js';
import { systemNetworkFor } from '../network/system-network-for.js';
import { tellHeldBack } from '../notice/held-back-files.js';
import { registerNoticeHandlers } from '../notice/notice.handlers.js';
import { registerLimitsHandlers } from '../limits/limits.handlers.js';
import { registerUpdateHandlers } from '../update/update.handlers.js';
import { registerOriginHandlers } from '../origin/origin.handlers.js';
import { registerChangesHandlers } from '../changes/changes.handlers.js';
import { keptSecretValues } from '../origin/secret-store.js';
import { registerSavedGraphqlSchemaHandlers } from '../saved-graphql-schema/saved-graphql-schema.handlers.js';
import { systemChooseSchemaFile } from '../saved-graphql-schema/system-choose-schema-file.js';
import { registerSecretHandlers } from '../secret/secret.handlers.js';
import { registerPinsHandlers } from '../pins/pins.handlers.js';
import { registerSessionHandlers } from '../session/session.handlers.js';
import { watchMaximizedEvents } from '../window/maximized-events.js';
import { registerWindowHandlers } from '../window/window.handlers.js';
import { windowOf } from '../window/window-of.js';
import { registerWorkspaceHandlers } from '../workspace/workspace.handlers.js';
import type { HandlerDeps } from './handler-deps.js';
import { relaunchApp } from './relaunch-app.js';
import { logWindowReady } from './startup-timeline.js';

/**
 * Every channel main answers, registered in one place, and the disposer of each one in the
 * order they were created: first the channels both apps answer, then the ones the app brought.
 * Which channels exist is decided by that list, never by the host asking which app it is.
 */
export function registerHandlers(bare: HandlerIpc, deps: HandlerDeps): (() => void)[] {
    // Redaction is the outer layer: what leaves is redacted, and what the log writes redacts itself.
    const ipc = redactedIpc(loggedIpc(bare, deps.logger));
    const { notices } = deps;
    const { variables: scriptVariables, ...scripts } = deps.scripts;
    const context = {
        window: deps.window,
        userDataDir: deps.userDataDir,
        logger: deps.logger,
        scripts,
        notices,
        scriptVariables,
    };

    return [
        registerOriginHandlers(ipc, {
            repoFolder: deps.repoFolder,
            userDataDir: deps.userDataDir,
            notices,
            logger: deps.logger,
            scriptVariables,
        }),
        registerChangesHandlers(ipc, { userDataDir: deps.userDataDir }),
        registerWorkspaceHandlers(ipc, {
            kind: deps.kind,
            forgetWorkspace: deps.forgetWorkspace,
            scriptVariables,
        }),
        registerAuthHandlers(ipc),
        registerFolderSettingsHandlers(ipc),
        registerGlobalsHandlers(ipc, { userDataDir: deps.userDataDir }),
        registerDefaultEnvironmentHandlers(ipc),
        registerAuthTokenHandlers(ipc, {
            userDataDir: deps.userDataDir,
            networkFor: systemNetworkFor(deps.userDataDir),
        }),
        registerCollectionHandlers(ipc, { notices, logger: deps.logger }),
        registerImportTrayHandlers(ipc, {
            tray: deps.imports.tray,
            queue: deps.imports.queue,
            formats: deps.formats,
            chooseDocument: systemOpenDialog(openFiltersOf(deps.formats)),
            target: deps.window,
        }),
        registerDocHandlers(ipc),
        registerModelHandlers(ipc),
        registerSavedGraphqlSchemaHandlers(ipc, {
            notices,
            logger: deps.logger,
            chooseFile: systemChooseSchemaFile,
            untitled: () => createPlainI18n(deps.holder.language()).t('import:graphqlSchemaName'),
        }),
        registerConflictHandlers(ipc),
        registerNoticeHandlers(ipc, notices),
        registerLimitsHandlers(ipc),
        registerUpdateHandlers(ipc, {
            ...deps.update,
            announce: (menu) => {
                deps.holder.updates(menu);
            },
            outbox: notices,
            target: deps.window,
            logger: deps.logger,
        }),
        registerWindowLogHandlers(ipc, { logger: deps.logger }),
        registerEnvironmentHandlers(ipc, {
            userDataDir: deps.userDataDir,
            notices,
            logger: deps.logger,
            scriptVariables,
        }),
        registerExportHandlers(ipc, {
            chooseSavePath: (name, format) =>
                systemSaveDialog(() => saveFiltersOf([format], name))(name),
            chooseSaveFolder: systemSaveFolder(),
            formats: deps.formats,
            keptSecrets: () => keptSecretValues(deps.userDataDir),
            target: deps.window,
        }),
        registerSecretHandlers(ipc, {
            userDataDir: deps.userDataDir,
            logger: deps.logger,
            scriptVariables,
        }),
        registerNetworkHandlers(ipc, {
            userDataDir: deps.userDataDir,
            chooseFile: systemChooseNetworkFile,
        }),
        registerScriptsHandlers(ipc, deps.scripts),
        registerScriptVariablesHandlers(ipc, scriptVariables),
        registerSessionHandlers(ipc),
        registerPinsHandlers(ipc),
        registerAboutHandlers(ipc, deps.about),
        registerAppearanceHandlers(ipc, deps.appearance),
        registerMenuHandlers(ipc, { holder: deps.holder }),
        registerWindowHandlers(ipc, {
            window: deps.window,
            windowOf,
            holder: deps.holder,
            zoom: deps.zoom,
            relaunch: relaunchApp,
            onReady: () => {
                logWindowReady(deps.timeline, deps.logger);
                deps.update.schedule.ready();
            },
            watchMaximized: (notify) => {
                watchMaximizedEvents(deps.window, notify);
            },
        }),
        // Not a channel, but the same lifetime: it listens for as long as the handlers answer.
        logCommitFailures(deps.logger),
        logConflictRecords(deps.logger),
        tellHeldBack(notices, deps.logger),
        ...deps.handlers.flatMap((register) => register(ipc, context)),
    ];
}
