// Every program that follows the import of this chunk type-checks it, and has to be told
// what the bundler answers `?raw` with.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../raw-messages.d.ts" />
import frAsync from '../../lang/fr/async.json?raw';
import frAuth from '../../lang/fr/auth.json?raw';
import frChanges from '../../lang/fr/changes.json?raw';
import frChoice from '../../lang/fr/choice.json?raw';
import frCollections from '../../lang/fr/collections.json?raw';
import frCommands from '../../lang/fr/commands.json?raw';
import frConflicts from '../../lang/fr/conflicts.json?raw';
import frConnections from '../../lang/fr/connections.json?raw';
import frCookies from '../../lang/fr/cookies.json?raw';
import frDocs from '../../lang/fr/docs.json?raw';
import frEditor from '../../lang/fr/editor.json?raw';
import frEnvironment from '../../lang/fr/environment.json?raw';
import frErrors from '../../lang/fr/errors.json?raw';
import frExport from '../../lang/fr/export.json?raw';
import frFaults from '../../lang/fr/faults.json?raw';
import frGraphql from '../../lang/fr/graphql.json?raw';
import frGrpc from '../../lang/fr/grpc.json?raw';
import frHistory from '../../lang/fr/history.json?raw';
import frImport from '../../lang/fr/import.json?raw';
import frMenu from '../../lang/fr/menu.json?raw';
import frMessages from '../../lang/fr/messages.json?raw';
import frModels from '../../lang/fr/models.json?raw';
import frNotices from '../../lang/fr/notices.json?raw';
import frOrigins from '../../lang/fr/origins.json?raw';
import frPreferences from '../../lang/fr/preferences.json?raw';
import frRequests from '../../lang/fr/requests.json?raw';
import frSchema from '../../lang/fr/schema.json?raw';
import frScripts from '../../lang/fr/scripts.json?raw';
import frSheet from '../../lang/fr/sheet.json?raw';
import frShell from '../../lang/fr/shell.json?raw';
import frSync from '../../lang/fr/sync.json?raw';
import frUpdates from '../../lang/fr/updates.json?raw';
import frWorkspace from '../../lang/fr/workspace.json?raw';

/** The texts of `fr` by namespace, a fresh copy at each call. */
export function readMessages(): object {
    return {
        async: JSON.parse(frAsync) as object,
        auth: JSON.parse(frAuth) as object,
        changes: JSON.parse(frChanges) as object,
        choice: JSON.parse(frChoice) as object,
        collections: JSON.parse(frCollections) as object,
        commands: JSON.parse(frCommands) as object,
        conflicts: JSON.parse(frConflicts) as object,
        connections: JSON.parse(frConnections) as object,
        cookies: JSON.parse(frCookies) as object,
        docs: JSON.parse(frDocs) as object,
        editor: JSON.parse(frEditor) as object,
        environment: JSON.parse(frEnvironment) as object,
        errors: JSON.parse(frErrors) as object,
        export: JSON.parse(frExport) as object,
        faults: JSON.parse(frFaults) as object,
        graphql: JSON.parse(frGraphql) as object,
        grpc: JSON.parse(frGrpc) as object,
        history: JSON.parse(frHistory) as object,
        import: JSON.parse(frImport) as object,
        menu: JSON.parse(frMenu) as object,
        messages: JSON.parse(frMessages) as object,
        models: JSON.parse(frModels) as object,
        notices: JSON.parse(frNotices) as object,
        origins: JSON.parse(frOrigins) as object,
        preferences: JSON.parse(frPreferences) as object,
        requests: JSON.parse(frRequests) as object,
        schema: JSON.parse(frSchema) as object,
        scripts: JSON.parse(frScripts) as object,
        sheet: JSON.parse(frSheet) as object,
        shell: JSON.parse(frShell) as object,
        sync: JSON.parse(frSync) as object,
        updates: JSON.parse(frUpdates) as object,
        workspace: JSON.parse(frWorkspace) as object,
    };
}
