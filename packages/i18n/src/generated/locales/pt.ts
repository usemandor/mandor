// Every program that follows the import of this chunk type-checks it, and has to be told
// what the bundler answers `?raw` with.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../raw-messages.d.ts" />
import ptAsync from '../../lang/pt/async.json?raw';
import ptAuth from '../../lang/pt/auth.json?raw';
import ptChanges from '../../lang/pt/changes.json?raw';
import ptChoice from '../../lang/pt/choice.json?raw';
import ptCollections from '../../lang/pt/collections.json?raw';
import ptCommands from '../../lang/pt/commands.json?raw';
import ptConflicts from '../../lang/pt/conflicts.json?raw';
import ptConnections from '../../lang/pt/connections.json?raw';
import ptCookies from '../../lang/pt/cookies.json?raw';
import ptDocs from '../../lang/pt/docs.json?raw';
import ptEditor from '../../lang/pt/editor.json?raw';
import ptEnvironment from '../../lang/pt/environment.json?raw';
import ptErrors from '../../lang/pt/errors.json?raw';
import ptExport from '../../lang/pt/export.json?raw';
import ptFaults from '../../lang/pt/faults.json?raw';
import ptGraphql from '../../lang/pt/graphql.json?raw';
import ptGrpc from '../../lang/pt/grpc.json?raw';
import ptHistory from '../../lang/pt/history.json?raw';
import ptImport from '../../lang/pt/import.json?raw';
import ptMenu from '../../lang/pt/menu.json?raw';
import ptMessages from '../../lang/pt/messages.json?raw';
import ptModels from '../../lang/pt/models.json?raw';
import ptNotices from '../../lang/pt/notices.json?raw';
import ptOrigins from '../../lang/pt/origins.json?raw';
import ptPreferences from '../../lang/pt/preferences.json?raw';
import ptRequests from '../../lang/pt/requests.json?raw';
import ptSchema from '../../lang/pt/schema.json?raw';
import ptScripts from '../../lang/pt/scripts.json?raw';
import ptSheet from '../../lang/pt/sheet.json?raw';
import ptShell from '../../lang/pt/shell.json?raw';
import ptSync from '../../lang/pt/sync.json?raw';
import ptUpdates from '../../lang/pt/updates.json?raw';
import ptWorkspace from '../../lang/pt/workspace.json?raw';

/** The texts of `pt` by namespace, a fresh copy at each call. */
export function readMessages(): object {
    return {
        async: JSON.parse(ptAsync) as object,
        auth: JSON.parse(ptAuth) as object,
        changes: JSON.parse(ptChanges) as object,
        choice: JSON.parse(ptChoice) as object,
        collections: JSON.parse(ptCollections) as object,
        commands: JSON.parse(ptCommands) as object,
        conflicts: JSON.parse(ptConflicts) as object,
        connections: JSON.parse(ptConnections) as object,
        cookies: JSON.parse(ptCookies) as object,
        docs: JSON.parse(ptDocs) as object,
        editor: JSON.parse(ptEditor) as object,
        environment: JSON.parse(ptEnvironment) as object,
        errors: JSON.parse(ptErrors) as object,
        export: JSON.parse(ptExport) as object,
        faults: JSON.parse(ptFaults) as object,
        graphql: JSON.parse(ptGraphql) as object,
        grpc: JSON.parse(ptGrpc) as object,
        history: JSON.parse(ptHistory) as object,
        import: JSON.parse(ptImport) as object,
        menu: JSON.parse(ptMenu) as object,
        messages: JSON.parse(ptMessages) as object,
        models: JSON.parse(ptModels) as object,
        notices: JSON.parse(ptNotices) as object,
        origins: JSON.parse(ptOrigins) as object,
        preferences: JSON.parse(ptPreferences) as object,
        requests: JSON.parse(ptRequests) as object,
        schema: JSON.parse(ptSchema) as object,
        scripts: JSON.parse(ptScripts) as object,
        sheet: JSON.parse(ptSheet) as object,
        shell: JSON.parse(ptShell) as object,
        sync: JSON.parse(ptSync) as object,
        updates: JSON.parse(ptUpdates) as object,
        workspace: JSON.parse(ptWorkspace) as object,
    };
}
