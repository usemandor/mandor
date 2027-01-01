// Every program that follows the import of this chunk type-checks it, and has to be told
// what the bundler answers `?raw` with.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../raw-messages.d.ts" />
import jaAsync from '../../lang/ja/async.json?raw';
import jaAuth from '../../lang/ja/auth.json?raw';
import jaChanges from '../../lang/ja/changes.json?raw';
import jaChoice from '../../lang/ja/choice.json?raw';
import jaCollections from '../../lang/ja/collections.json?raw';
import jaCommands from '../../lang/ja/commands.json?raw';
import jaConflicts from '../../lang/ja/conflicts.json?raw';
import jaConnections from '../../lang/ja/connections.json?raw';
import jaCookies from '../../lang/ja/cookies.json?raw';
import jaDocs from '../../lang/ja/docs.json?raw';
import jaEditor from '../../lang/ja/editor.json?raw';
import jaEnvironment from '../../lang/ja/environment.json?raw';
import jaErrors from '../../lang/ja/errors.json?raw';
import jaExport from '../../lang/ja/export.json?raw';
import jaFaults from '../../lang/ja/faults.json?raw';
import jaGraphql from '../../lang/ja/graphql.json?raw';
import jaGrpc from '../../lang/ja/grpc.json?raw';
import jaHistory from '../../lang/ja/history.json?raw';
import jaImport from '../../lang/ja/import.json?raw';
import jaMenu from '../../lang/ja/menu.json?raw';
import jaMessages from '../../lang/ja/messages.json?raw';
import jaModels from '../../lang/ja/models.json?raw';
import jaNotices from '../../lang/ja/notices.json?raw';
import jaOrigins from '../../lang/ja/origins.json?raw';
import jaPreferences from '../../lang/ja/preferences.json?raw';
import jaRequests from '../../lang/ja/requests.json?raw';
import jaSchema from '../../lang/ja/schema.json?raw';
import jaScripts from '../../lang/ja/scripts.json?raw';
import jaSheet from '../../lang/ja/sheet.json?raw';
import jaShell from '../../lang/ja/shell.json?raw';
import jaSync from '../../lang/ja/sync.json?raw';
import jaUpdates from '../../lang/ja/updates.json?raw';
import jaWorkspace from '../../lang/ja/workspace.json?raw';

/** The texts of `ja` by namespace, a fresh copy at each call. */
export function readMessages(): object {
    return {
        async: JSON.parse(jaAsync) as object,
        auth: JSON.parse(jaAuth) as object,
        changes: JSON.parse(jaChanges) as object,
        choice: JSON.parse(jaChoice) as object,
        collections: JSON.parse(jaCollections) as object,
        commands: JSON.parse(jaCommands) as object,
        conflicts: JSON.parse(jaConflicts) as object,
        connections: JSON.parse(jaConnections) as object,
        cookies: JSON.parse(jaCookies) as object,
        docs: JSON.parse(jaDocs) as object,
        editor: JSON.parse(jaEditor) as object,
        environment: JSON.parse(jaEnvironment) as object,
        errors: JSON.parse(jaErrors) as object,
        export: JSON.parse(jaExport) as object,
        faults: JSON.parse(jaFaults) as object,
        graphql: JSON.parse(jaGraphql) as object,
        grpc: JSON.parse(jaGrpc) as object,
        history: JSON.parse(jaHistory) as object,
        import: JSON.parse(jaImport) as object,
        menu: JSON.parse(jaMenu) as object,
        messages: JSON.parse(jaMessages) as object,
        models: JSON.parse(jaModels) as object,
        notices: JSON.parse(jaNotices) as object,
        origins: JSON.parse(jaOrigins) as object,
        preferences: JSON.parse(jaPreferences) as object,
        requests: JSON.parse(jaRequests) as object,
        schema: JSON.parse(jaSchema) as object,
        scripts: JSON.parse(jaScripts) as object,
        sheet: JSON.parse(jaSheet) as object,
        shell: JSON.parse(jaShell) as object,
        sync: JSON.parse(jaSync) as object,
        updates: JSON.parse(jaUpdates) as object,
        workspace: JSON.parse(jaWorkspace) as object,
    };
}
