// Every program that follows the import of this chunk type-checks it, and has to be told
// what the bundler answers `?raw` with.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../raw-messages.d.ts" />
import enAsync from '../../lang/en/async.json?raw';
import enAuth from '../../lang/en/auth.json?raw';
import enChanges from '../../lang/en/changes.json?raw';
import enChoice from '../../lang/en/choice.json?raw';
import enCollections from '../../lang/en/collections.json?raw';
import enCommands from '../../lang/en/commands.json?raw';
import enConflicts from '../../lang/en/conflicts.json?raw';
import enConnections from '../../lang/en/connections.json?raw';
import enCookies from '../../lang/en/cookies.json?raw';
import enDocs from '../../lang/en/docs.json?raw';
import enEditor from '../../lang/en/editor.json?raw';
import enEnvironment from '../../lang/en/environment.json?raw';
import enErrors from '../../lang/en/errors.json?raw';
import enExport from '../../lang/en/export.json?raw';
import enFaults from '../../lang/en/faults.json?raw';
import enGraphql from '../../lang/en/graphql.json?raw';
import enGrpc from '../../lang/en/grpc.json?raw';
import enHistory from '../../lang/en/history.json?raw';
import enImport from '../../lang/en/import.json?raw';
import enMenu from '../../lang/en/menu.json?raw';
import enMessages from '../../lang/en/messages.json?raw';
import enModels from '../../lang/en/models.json?raw';
import enNotices from '../../lang/en/notices.json?raw';
import enOrigins from '../../lang/en/origins.json?raw';
import enPreferences from '../../lang/en/preferences.json?raw';
import enRequests from '../../lang/en/requests.json?raw';
import enSchema from '../../lang/en/schema.json?raw';
import enScripts from '../../lang/en/scripts.json?raw';
import enSheet from '../../lang/en/sheet.json?raw';
import enShell from '../../lang/en/shell.json?raw';
import enSync from '../../lang/en/sync.json?raw';
import enUpdates from '../../lang/en/updates.json?raw';
import enWorkspace from '../../lang/en/workspace.json?raw';

/** The texts of `en` by namespace, a fresh copy at each call. */
export function readMessages(): object {
    return {
        async: JSON.parse(enAsync) as object,
        auth: JSON.parse(enAuth) as object,
        changes: JSON.parse(enChanges) as object,
        choice: JSON.parse(enChoice) as object,
        collections: JSON.parse(enCollections) as object,
        commands: JSON.parse(enCommands) as object,
        conflicts: JSON.parse(enConflicts) as object,
        connections: JSON.parse(enConnections) as object,
        cookies: JSON.parse(enCookies) as object,
        docs: JSON.parse(enDocs) as object,
        editor: JSON.parse(enEditor) as object,
        environment: JSON.parse(enEnvironment) as object,
        errors: JSON.parse(enErrors) as object,
        export: JSON.parse(enExport) as object,
        faults: JSON.parse(enFaults) as object,
        graphql: JSON.parse(enGraphql) as object,
        grpc: JSON.parse(enGrpc) as object,
        history: JSON.parse(enHistory) as object,
        import: JSON.parse(enImport) as object,
        menu: JSON.parse(enMenu) as object,
        messages: JSON.parse(enMessages) as object,
        models: JSON.parse(enModels) as object,
        notices: JSON.parse(enNotices) as object,
        origins: JSON.parse(enOrigins) as object,
        preferences: JSON.parse(enPreferences) as object,
        requests: JSON.parse(enRequests) as object,
        schema: JSON.parse(enSchema) as object,
        scripts: JSON.parse(enScripts) as object,
        sheet: JSON.parse(enSheet) as object,
        shell: JSON.parse(enShell) as object,
        sync: JSON.parse(enSync) as object,
        updates: JSON.parse(enUpdates) as object,
        workspace: JSON.parse(enWorkspace) as object,
    };
}
