// Every program that follows the import of this chunk type-checks it, and has to be told
// what the bundler answers `?raw` with.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../raw-messages.d.ts" />
import deAsync from '../../lang/de/async.json?raw';
import deAuth from '../../lang/de/auth.json?raw';
import deChanges from '../../lang/de/changes.json?raw';
import deChoice from '../../lang/de/choice.json?raw';
import deCollections from '../../lang/de/collections.json?raw';
import deCommands from '../../lang/de/commands.json?raw';
import deConflicts from '../../lang/de/conflicts.json?raw';
import deConnections from '../../lang/de/connections.json?raw';
import deCookies from '../../lang/de/cookies.json?raw';
import deDocs from '../../lang/de/docs.json?raw';
import deEditor from '../../lang/de/editor.json?raw';
import deEnvironment from '../../lang/de/environment.json?raw';
import deErrors from '../../lang/de/errors.json?raw';
import deExport from '../../lang/de/export.json?raw';
import deFaults from '../../lang/de/faults.json?raw';
import deGraphql from '../../lang/de/graphql.json?raw';
import deGrpc from '../../lang/de/grpc.json?raw';
import deHistory from '../../lang/de/history.json?raw';
import deImport from '../../lang/de/import.json?raw';
import deMenu from '../../lang/de/menu.json?raw';
import deMessages from '../../lang/de/messages.json?raw';
import deModels from '../../lang/de/models.json?raw';
import deNotices from '../../lang/de/notices.json?raw';
import deOrigins from '../../lang/de/origins.json?raw';
import dePreferences from '../../lang/de/preferences.json?raw';
import deRequests from '../../lang/de/requests.json?raw';
import deSchema from '../../lang/de/schema.json?raw';
import deScripts from '../../lang/de/scripts.json?raw';
import deSheet from '../../lang/de/sheet.json?raw';
import deShell from '../../lang/de/shell.json?raw';
import deSync from '../../lang/de/sync.json?raw';
import deUpdates from '../../lang/de/updates.json?raw';
import deWorkspace from '../../lang/de/workspace.json?raw';

/** The texts of `de` by namespace, a fresh copy at each call. */
export function readMessages(): object {
    return {
        async: JSON.parse(deAsync) as object,
        auth: JSON.parse(deAuth) as object,
        changes: JSON.parse(deChanges) as object,
        choice: JSON.parse(deChoice) as object,
        collections: JSON.parse(deCollections) as object,
        commands: JSON.parse(deCommands) as object,
        conflicts: JSON.parse(deConflicts) as object,
        connections: JSON.parse(deConnections) as object,
        cookies: JSON.parse(deCookies) as object,
        docs: JSON.parse(deDocs) as object,
        editor: JSON.parse(deEditor) as object,
        environment: JSON.parse(deEnvironment) as object,
        errors: JSON.parse(deErrors) as object,
        export: JSON.parse(deExport) as object,
        faults: JSON.parse(deFaults) as object,
        graphql: JSON.parse(deGraphql) as object,
        grpc: JSON.parse(deGrpc) as object,
        history: JSON.parse(deHistory) as object,
        import: JSON.parse(deImport) as object,
        menu: JSON.parse(deMenu) as object,
        messages: JSON.parse(deMessages) as object,
        models: JSON.parse(deModels) as object,
        notices: JSON.parse(deNotices) as object,
        origins: JSON.parse(deOrigins) as object,
        preferences: JSON.parse(dePreferences) as object,
        requests: JSON.parse(deRequests) as object,
        schema: JSON.parse(deSchema) as object,
        scripts: JSON.parse(deScripts) as object,
        sheet: JSON.parse(deSheet) as object,
        shell: JSON.parse(deShell) as object,
        sync: JSON.parse(deSync) as object,
        updates: JSON.parse(deUpdates) as object,
        workspace: JSON.parse(deWorkspace) as object,
    };
}
