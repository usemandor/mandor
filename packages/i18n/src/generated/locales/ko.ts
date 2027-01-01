// Every program that follows the import of this chunk type-checks it, and has to be told
// what the bundler answers `?raw` with.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../raw-messages.d.ts" />
import koAsync from '../../lang/ko/async.json?raw';
import koAuth from '../../lang/ko/auth.json?raw';
import koChanges from '../../lang/ko/changes.json?raw';
import koChoice from '../../lang/ko/choice.json?raw';
import koCollections from '../../lang/ko/collections.json?raw';
import koCommands from '../../lang/ko/commands.json?raw';
import koConflicts from '../../lang/ko/conflicts.json?raw';
import koConnections from '../../lang/ko/connections.json?raw';
import koCookies from '../../lang/ko/cookies.json?raw';
import koDocs from '../../lang/ko/docs.json?raw';
import koEditor from '../../lang/ko/editor.json?raw';
import koEnvironment from '../../lang/ko/environment.json?raw';
import koErrors from '../../lang/ko/errors.json?raw';
import koExport from '../../lang/ko/export.json?raw';
import koFaults from '../../lang/ko/faults.json?raw';
import koGraphql from '../../lang/ko/graphql.json?raw';
import koGrpc from '../../lang/ko/grpc.json?raw';
import koHistory from '../../lang/ko/history.json?raw';
import koImport from '../../lang/ko/import.json?raw';
import koMenu from '../../lang/ko/menu.json?raw';
import koMessages from '../../lang/ko/messages.json?raw';
import koModels from '../../lang/ko/models.json?raw';
import koNotices from '../../lang/ko/notices.json?raw';
import koOrigins from '../../lang/ko/origins.json?raw';
import koPreferences from '../../lang/ko/preferences.json?raw';
import koRequests from '../../lang/ko/requests.json?raw';
import koSchema from '../../lang/ko/schema.json?raw';
import koScripts from '../../lang/ko/scripts.json?raw';
import koSheet from '../../lang/ko/sheet.json?raw';
import koShell from '../../lang/ko/shell.json?raw';
import koSync from '../../lang/ko/sync.json?raw';
import koUpdates from '../../lang/ko/updates.json?raw';
import koWorkspace from '../../lang/ko/workspace.json?raw';

/** The texts of `ko` by namespace, a fresh copy at each call. */
export function readMessages(): object {
    return {
        async: JSON.parse(koAsync) as object,
        auth: JSON.parse(koAuth) as object,
        changes: JSON.parse(koChanges) as object,
        choice: JSON.parse(koChoice) as object,
        collections: JSON.parse(koCollections) as object,
        commands: JSON.parse(koCommands) as object,
        conflicts: JSON.parse(koConflicts) as object,
        connections: JSON.parse(koConnections) as object,
        cookies: JSON.parse(koCookies) as object,
        docs: JSON.parse(koDocs) as object,
        editor: JSON.parse(koEditor) as object,
        environment: JSON.parse(koEnvironment) as object,
        errors: JSON.parse(koErrors) as object,
        export: JSON.parse(koExport) as object,
        faults: JSON.parse(koFaults) as object,
        graphql: JSON.parse(koGraphql) as object,
        grpc: JSON.parse(koGrpc) as object,
        history: JSON.parse(koHistory) as object,
        import: JSON.parse(koImport) as object,
        menu: JSON.parse(koMenu) as object,
        messages: JSON.parse(koMessages) as object,
        models: JSON.parse(koModels) as object,
        notices: JSON.parse(koNotices) as object,
        origins: JSON.parse(koOrigins) as object,
        preferences: JSON.parse(koPreferences) as object,
        requests: JSON.parse(koRequests) as object,
        schema: JSON.parse(koSchema) as object,
        scripts: JSON.parse(koScripts) as object,
        sheet: JSON.parse(koSheet) as object,
        shell: JSON.parse(koShell) as object,
        sync: JSON.parse(koSync) as object,
        updates: JSON.parse(koUpdates) as object,
        workspace: JSON.parse(koWorkspace) as object,
    };
}
