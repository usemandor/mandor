// Every program that follows the import of this chunk type-checks it, and has to be told
// what the bundler answers `?raw` with.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../raw-messages.d.ts" />
import hiAsync from '../../lang/hi/async.json?raw';
import hiAuth from '../../lang/hi/auth.json?raw';
import hiChanges from '../../lang/hi/changes.json?raw';
import hiChoice from '../../lang/hi/choice.json?raw';
import hiCollections from '../../lang/hi/collections.json?raw';
import hiCommands from '../../lang/hi/commands.json?raw';
import hiConflicts from '../../lang/hi/conflicts.json?raw';
import hiConnections from '../../lang/hi/connections.json?raw';
import hiCookies from '../../lang/hi/cookies.json?raw';
import hiDocs from '../../lang/hi/docs.json?raw';
import hiEditor from '../../lang/hi/editor.json?raw';
import hiEnvironment from '../../lang/hi/environment.json?raw';
import hiErrors from '../../lang/hi/errors.json?raw';
import hiExport from '../../lang/hi/export.json?raw';
import hiFaults from '../../lang/hi/faults.json?raw';
import hiGraphql from '../../lang/hi/graphql.json?raw';
import hiGrpc from '../../lang/hi/grpc.json?raw';
import hiHistory from '../../lang/hi/history.json?raw';
import hiImport from '../../lang/hi/import.json?raw';
import hiMenu from '../../lang/hi/menu.json?raw';
import hiMessages from '../../lang/hi/messages.json?raw';
import hiModels from '../../lang/hi/models.json?raw';
import hiNotices from '../../lang/hi/notices.json?raw';
import hiOrigins from '../../lang/hi/origins.json?raw';
import hiPreferences from '../../lang/hi/preferences.json?raw';
import hiRequests from '../../lang/hi/requests.json?raw';
import hiSchema from '../../lang/hi/schema.json?raw';
import hiScripts from '../../lang/hi/scripts.json?raw';
import hiSheet from '../../lang/hi/sheet.json?raw';
import hiShell from '../../lang/hi/shell.json?raw';
import hiSync from '../../lang/hi/sync.json?raw';
import hiUpdates from '../../lang/hi/updates.json?raw';
import hiWorkspace from '../../lang/hi/workspace.json?raw';

/** The texts of `hi` by namespace, a fresh copy at each call. */
export function readMessages(): object {
    return {
        async: JSON.parse(hiAsync) as object,
        auth: JSON.parse(hiAuth) as object,
        changes: JSON.parse(hiChanges) as object,
        choice: JSON.parse(hiChoice) as object,
        collections: JSON.parse(hiCollections) as object,
        commands: JSON.parse(hiCommands) as object,
        conflicts: JSON.parse(hiConflicts) as object,
        connections: JSON.parse(hiConnections) as object,
        cookies: JSON.parse(hiCookies) as object,
        docs: JSON.parse(hiDocs) as object,
        editor: JSON.parse(hiEditor) as object,
        environment: JSON.parse(hiEnvironment) as object,
        errors: JSON.parse(hiErrors) as object,
        export: JSON.parse(hiExport) as object,
        faults: JSON.parse(hiFaults) as object,
        graphql: JSON.parse(hiGraphql) as object,
        grpc: JSON.parse(hiGrpc) as object,
        history: JSON.parse(hiHistory) as object,
        import: JSON.parse(hiImport) as object,
        menu: JSON.parse(hiMenu) as object,
        messages: JSON.parse(hiMessages) as object,
        models: JSON.parse(hiModels) as object,
        notices: JSON.parse(hiNotices) as object,
        origins: JSON.parse(hiOrigins) as object,
        preferences: JSON.parse(hiPreferences) as object,
        requests: JSON.parse(hiRequests) as object,
        schema: JSON.parse(hiSchema) as object,
        scripts: JSON.parse(hiScripts) as object,
        sheet: JSON.parse(hiSheet) as object,
        shell: JSON.parse(hiShell) as object,
        sync: JSON.parse(hiSync) as object,
        updates: JSON.parse(hiUpdates) as object,
        workspace: JSON.parse(hiWorkspace) as object,
    };
}
