// Every program that follows the import of this chunk type-checks it, and has to be told
// what the bundler answers `?raw` with.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../raw-messages.d.ts" />
import ruAsync from '../../lang/ru/async.json?raw';
import ruAuth from '../../lang/ru/auth.json?raw';
import ruChanges from '../../lang/ru/changes.json?raw';
import ruChoice from '../../lang/ru/choice.json?raw';
import ruCollections from '../../lang/ru/collections.json?raw';
import ruCommands from '../../lang/ru/commands.json?raw';
import ruConflicts from '../../lang/ru/conflicts.json?raw';
import ruConnections from '../../lang/ru/connections.json?raw';
import ruCookies from '../../lang/ru/cookies.json?raw';
import ruDocs from '../../lang/ru/docs.json?raw';
import ruEditor from '../../lang/ru/editor.json?raw';
import ruEnvironment from '../../lang/ru/environment.json?raw';
import ruErrors from '../../lang/ru/errors.json?raw';
import ruExport from '../../lang/ru/export.json?raw';
import ruFaults from '../../lang/ru/faults.json?raw';
import ruGraphql from '../../lang/ru/graphql.json?raw';
import ruGrpc from '../../lang/ru/grpc.json?raw';
import ruHistory from '../../lang/ru/history.json?raw';
import ruImport from '../../lang/ru/import.json?raw';
import ruMenu from '../../lang/ru/menu.json?raw';
import ruMessages from '../../lang/ru/messages.json?raw';
import ruModels from '../../lang/ru/models.json?raw';
import ruNotices from '../../lang/ru/notices.json?raw';
import ruOrigins from '../../lang/ru/origins.json?raw';
import ruPreferences from '../../lang/ru/preferences.json?raw';
import ruRequests from '../../lang/ru/requests.json?raw';
import ruSchema from '../../lang/ru/schema.json?raw';
import ruScripts from '../../lang/ru/scripts.json?raw';
import ruSheet from '../../lang/ru/sheet.json?raw';
import ruShell from '../../lang/ru/shell.json?raw';
import ruSync from '../../lang/ru/sync.json?raw';
import ruUpdates from '../../lang/ru/updates.json?raw';
import ruWorkspace from '../../lang/ru/workspace.json?raw';

/** The texts of `ru` by namespace, a fresh copy at each call. */
export function readMessages(): object {
    return {
        async: JSON.parse(ruAsync) as object,
        auth: JSON.parse(ruAuth) as object,
        changes: JSON.parse(ruChanges) as object,
        choice: JSON.parse(ruChoice) as object,
        collections: JSON.parse(ruCollections) as object,
        commands: JSON.parse(ruCommands) as object,
        conflicts: JSON.parse(ruConflicts) as object,
        connections: JSON.parse(ruConnections) as object,
        cookies: JSON.parse(ruCookies) as object,
        docs: JSON.parse(ruDocs) as object,
        editor: JSON.parse(ruEditor) as object,
        environment: JSON.parse(ruEnvironment) as object,
        errors: JSON.parse(ruErrors) as object,
        export: JSON.parse(ruExport) as object,
        faults: JSON.parse(ruFaults) as object,
        graphql: JSON.parse(ruGraphql) as object,
        grpc: JSON.parse(ruGrpc) as object,
        history: JSON.parse(ruHistory) as object,
        import: JSON.parse(ruImport) as object,
        menu: JSON.parse(ruMenu) as object,
        messages: JSON.parse(ruMessages) as object,
        models: JSON.parse(ruModels) as object,
        notices: JSON.parse(ruNotices) as object,
        origins: JSON.parse(ruOrigins) as object,
        preferences: JSON.parse(ruPreferences) as object,
        requests: JSON.parse(ruRequests) as object,
        schema: JSON.parse(ruSchema) as object,
        scripts: JSON.parse(ruScripts) as object,
        sheet: JSON.parse(ruSheet) as object,
        shell: JSON.parse(ruShell) as object,
        sync: JSON.parse(ruSync) as object,
        updates: JSON.parse(ruUpdates) as object,
        workspace: JSON.parse(ruWorkspace) as object,
    };
}
