// Every program that follows the import of this chunk type-checks it, and has to be told
// what the bundler answers `?raw` with.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../raw-messages.d.ts" />
import zhAsync from '../../lang/zh/async.json?raw';
import zhAuth from '../../lang/zh/auth.json?raw';
import zhChanges from '../../lang/zh/changes.json?raw';
import zhChoice from '../../lang/zh/choice.json?raw';
import zhCollections from '../../lang/zh/collections.json?raw';
import zhCommands from '../../lang/zh/commands.json?raw';
import zhConflicts from '../../lang/zh/conflicts.json?raw';
import zhConnections from '../../lang/zh/connections.json?raw';
import zhCookies from '../../lang/zh/cookies.json?raw';
import zhDocs from '../../lang/zh/docs.json?raw';
import zhEditor from '../../lang/zh/editor.json?raw';
import zhEnvironment from '../../lang/zh/environment.json?raw';
import zhErrors from '../../lang/zh/errors.json?raw';
import zhExport from '../../lang/zh/export.json?raw';
import zhFaults from '../../lang/zh/faults.json?raw';
import zhGraphql from '../../lang/zh/graphql.json?raw';
import zhGrpc from '../../lang/zh/grpc.json?raw';
import zhHistory from '../../lang/zh/history.json?raw';
import zhImport from '../../lang/zh/import.json?raw';
import zhMenu from '../../lang/zh/menu.json?raw';
import zhMessages from '../../lang/zh/messages.json?raw';
import zhModels from '../../lang/zh/models.json?raw';
import zhNotices from '../../lang/zh/notices.json?raw';
import zhOrigins from '../../lang/zh/origins.json?raw';
import zhPreferences from '../../lang/zh/preferences.json?raw';
import zhRequests from '../../lang/zh/requests.json?raw';
import zhSchema from '../../lang/zh/schema.json?raw';
import zhScripts from '../../lang/zh/scripts.json?raw';
import zhSheet from '../../lang/zh/sheet.json?raw';
import zhShell from '../../lang/zh/shell.json?raw';
import zhSync from '../../lang/zh/sync.json?raw';
import zhUpdates from '../../lang/zh/updates.json?raw';
import zhWorkspace from '../../lang/zh/workspace.json?raw';

/** The texts of `zh` by namespace, a fresh copy at each call. */
export function readMessages(): object {
    return {
        async: JSON.parse(zhAsync) as object,
        auth: JSON.parse(zhAuth) as object,
        changes: JSON.parse(zhChanges) as object,
        choice: JSON.parse(zhChoice) as object,
        collections: JSON.parse(zhCollections) as object,
        commands: JSON.parse(zhCommands) as object,
        conflicts: JSON.parse(zhConflicts) as object,
        connections: JSON.parse(zhConnections) as object,
        cookies: JSON.parse(zhCookies) as object,
        docs: JSON.parse(zhDocs) as object,
        editor: JSON.parse(zhEditor) as object,
        environment: JSON.parse(zhEnvironment) as object,
        errors: JSON.parse(zhErrors) as object,
        export: JSON.parse(zhExport) as object,
        faults: JSON.parse(zhFaults) as object,
        graphql: JSON.parse(zhGraphql) as object,
        grpc: JSON.parse(zhGrpc) as object,
        history: JSON.parse(zhHistory) as object,
        import: JSON.parse(zhImport) as object,
        menu: JSON.parse(zhMenu) as object,
        messages: JSON.parse(zhMessages) as object,
        models: JSON.parse(zhModels) as object,
        notices: JSON.parse(zhNotices) as object,
        origins: JSON.parse(zhOrigins) as object,
        preferences: JSON.parse(zhPreferences) as object,
        requests: JSON.parse(zhRequests) as object,
        schema: JSON.parse(zhSchema) as object,
        scripts: JSON.parse(zhScripts) as object,
        sheet: JSON.parse(zhSheet) as object,
        shell: JSON.parse(zhShell) as object,
        sync: JSON.parse(zhSync) as object,
        updates: JSON.parse(zhUpdates) as object,
        workspace: JSON.parse(zhWorkspace) as object,
    };
}
