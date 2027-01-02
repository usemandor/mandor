// Every program that follows the import of this chunk type-checks it, and has to be told
// what the bundler answers `?raw` with.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../raw-messages.d.ts" />
import esAsync from '../../lang/es/async.json?raw';
import esAuth from '../../lang/es/auth.json?raw';
import esChanges from '../../lang/es/changes.json?raw';
import esChoice from '../../lang/es/choice.json?raw';
import esCollections from '../../lang/es/collections.json?raw';
import esCommands from '../../lang/es/commands.json?raw';
import esConflicts from '../../lang/es/conflicts.json?raw';
import esConnections from '../../lang/es/connections.json?raw';
import esCookies from '../../lang/es/cookies.json?raw';
import esDocs from '../../lang/es/docs.json?raw';
import esEditor from '../../lang/es/editor.json?raw';
import esEnvironment from '../../lang/es/environment.json?raw';
import esErrors from '../../lang/es/errors.json?raw';
import esExport from '../../lang/es/export.json?raw';
import esFaults from '../../lang/es/faults.json?raw';
import esGraphql from '../../lang/es/graphql.json?raw';
import esGrpc from '../../lang/es/grpc.json?raw';
import esHistory from '../../lang/es/history.json?raw';
import esImport from '../../lang/es/import.json?raw';
import esMenu from '../../lang/es/menu.json?raw';
import esMessages from '../../lang/es/messages.json?raw';
import esModels from '../../lang/es/models.json?raw';
import esNotices from '../../lang/es/notices.json?raw';
import esOrigins from '../../lang/es/origins.json?raw';
import esPreferences from '../../lang/es/preferences.json?raw';
import esRequests from '../../lang/es/requests.json?raw';
import esSchema from '../../lang/es/schema.json?raw';
import esScripts from '../../lang/es/scripts.json?raw';
import esSheet from '../../lang/es/sheet.json?raw';
import esShell from '../../lang/es/shell.json?raw';
import esSync from '../../lang/es/sync.json?raw';
import esUpdates from '../../lang/es/updates.json?raw';
import esWorkspace from '../../lang/es/workspace.json?raw';

/** The texts of `es` by namespace, a fresh copy at each call. */
export function readMessages(): object {
    return {
        async: JSON.parse(esAsync) as object,
        auth: JSON.parse(esAuth) as object,
        changes: JSON.parse(esChanges) as object,
        choice: JSON.parse(esChoice) as object,
        collections: JSON.parse(esCollections) as object,
        commands: JSON.parse(esCommands) as object,
        conflicts: JSON.parse(esConflicts) as object,
        connections: JSON.parse(esConnections) as object,
        cookies: JSON.parse(esCookies) as object,
        docs: JSON.parse(esDocs) as object,
        editor: JSON.parse(esEditor) as object,
        environment: JSON.parse(esEnvironment) as object,
        errors: JSON.parse(esErrors) as object,
        export: JSON.parse(esExport) as object,
        faults: JSON.parse(esFaults) as object,
        graphql: JSON.parse(esGraphql) as object,
        grpc: JSON.parse(esGrpc) as object,
        history: JSON.parse(esHistory) as object,
        import: JSON.parse(esImport) as object,
        menu: JSON.parse(esMenu) as object,
        messages: JSON.parse(esMessages) as object,
        models: JSON.parse(esModels) as object,
        notices: JSON.parse(esNotices) as object,
        origins: JSON.parse(esOrigins) as object,
        preferences: JSON.parse(esPreferences) as object,
        requests: JSON.parse(esRequests) as object,
        schema: JSON.parse(esSchema) as object,
        scripts: JSON.parse(esScripts) as object,
        sheet: JSON.parse(esSheet) as object,
        shell: JSON.parse(esShell) as object,
        sync: JSON.parse(esSync) as object,
        updates: JSON.parse(esUpdates) as object,
        workspace: JSON.parse(esWorkspace) as object,
    };
}
