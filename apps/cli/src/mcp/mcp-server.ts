import { McpServer } from '@modelcontextprotocol/server';

import type { AppName } from '../repos/app-names.js';
import { registerChangeTools } from './change-tools.js';
import { registerConnectionTools } from './connection-tools.js';
import { registerDeleteTool } from './delete-tool.js';
import { registerExampleTools } from './example-tools.js';
import { registerExportTool } from './export-tool.js';
import { registerExecuteTools } from './execute-tools.js';
import { registerFolderSettingsTools } from './folder-settings-tools.js';
import { registerFolderTools } from './folder-tools.js';
import { registerGraphqlRequestTools } from './graphql-request-tools.js';
import { registerGraphqlSchemaTools } from './graphql-schema-tools.js';
import { registerGrpcDefinitionTools } from './grpc-definition-tools.js';
import { registerGrpcMessageTools } from './grpc-message-tools.js';
import { registerGrpcRequestTools } from './grpc-request-tools.js';
import { registerImportTool } from './import-tool.js';
import { watchUpdates } from './input-schema.js';
import { registerItemReadTools } from './item-read-tools.js';
import type { McpContext } from './mcp-context.js';
import { registerMessageTools } from './message-tools.js';
import { registerOperationTools } from './operation-tools.js';
import { registerOriginRemovalTools } from './origin-removal-tools.js';
import { registerOriginTools } from './origin-tools.js';
import { registerRequestTools } from './request-tools.js';
import { registerSocketIoMessageTools } from './socketio-message-tools.js';
import { registerMqttMessageTools } from './mqtt-message-tools.js';
import { registerStompMessageTools } from './stomp-message-tools.js';
import { offers } from './app-tools.js';
import { registerDocTools } from './doc-tools.js';
import { registerModelTools } from './model-tools.js';
import { registerResponseTools } from './response-tools.js';
import { registerGlobalsTools } from './globals-tools.js';
import { registerMoveTools } from './move-tools.js';
import { registerEnvironmentTools } from './environment-tools.js';
import { registerWorkspaceTools } from './workspace-tools.js';
import { registerWorkspaceReadTools } from './workspace-read-tools.js';

/** What the agent is told once, when it connects: how the tools fit together. */
const INSTRUCTIONS = `Mandor keeps API collections as files in repos on this machine, and the Mandor apps show them: Request (HTTP, GraphQL and gRPC requests) and Realtime (WebSocket, Socket.IO, GraphQL, Server-Sent Events, MQTT, STOMP and gRPC connections, with their messages and GraphQL operations).
Read before you write: list_workspaces, then list_items, then get_item. Ids are <workspace id>/<path>, as list_items gives them. Where the id of a collection, folder or request is asked, its address by names works too: <workspace name>/<collection>/<request>.
Every read and write of an item or connection answers a hash. update_* and delete_items take it as expectedHash and refuse when the file changed since: read again, and decide with what is there now.
Each write is saved in the history of its origin; the app sends it when it syncs, never this server. A commitError means on disk but not in the history: stop, tell the person, never create it again. committed: false without one is normal, as in a folder given with --repo.
A secret variable shows its name, never its value: never ask the person for one.
A model is a JSON Schema with a name, which any schema of its workspace calls with {"$ref": "Name"}: list_models lists them and create_models makes many at once. Define a type once as a model and call it, instead of writing it in each request. In Request, an answer many requests give, as a 401, is a shared response in the same way: save_response makes it.
undefinedVariables on a write or a send names what nothing defines: it was saved or sent as written; after a write, a script may still give one a value.
Workspaces live in origins: list_origins tells them, and add_origin adds one from the repository the person names.
Each origin keeps its history: list_changes reads it, and restore_change takes a change back as a new one.`;

/**
 * Told only when the person let the agent send: how to test what it registered, each sentence
 * with the app whose tools it names.
 */
const SENDING: readonly { app: AppName | null; text: string }[] = [
    {
        app: 'request',
        text: "send_request sends one request and answers its status, headers, body and tests; run_collection runs a collection or folder and answers each request's tests. Each goes to the url written in the item, nowhere else. When `contract` says `differs`, the API and the example of that status disagree: fix whichever is wrong and send again.",
    },
    { app: null, text: 'Every secret in what comes back reads [redacted].' },
    {
        app: 'realtime',
        text: 'In Realtime, test_connection opens a connection, sends saved messages or operations, answers every frame and the verdict of the tests of its scripts, and closes.',
    },
];

function sendingOf(context: McpContext): string {
    const told = SENDING.filter(({ app }) => app === null || offers(context, app));

    return `\nTo test what you registered: ${told.map(({ text }) => text).join(' ')}`;
}

/** What the agent is told of the scripts: they ran, or they are listed as skipped, untested. */
const SCRIPTS: Record<'run' | 'skip', string> = {
    run: '\nScripts run as they do in the app, tests included.',
    skip: '\nScripts do not run: skippedScripts lists them, and their tests were not checked. Only the person can allow them.',
};

function instructionsOf(context: McpContext): string {
    const { allow } = context;

    if (!allow.execute) {
        return INSTRUCTIONS;
    }

    return `${INSTRUCTIONS}${sendingOf(context)}${SCRIPTS[allow.scripts ? 'run' : 'skip']}`;
}

type Register = (server: McpServer, context: McpContext) => void;

/**
 * The tools of the items of one app: a server started for the other one does not register them.
 * What both apps use is registered apart.
 */
const ITEM_TOOLS: Record<AppName, readonly Register[]> = {
    request: [
        registerRequestTools,
        registerGraphqlRequestTools,
        registerGrpcRequestTools,
        registerExampleTools,
        registerResponseTools,
    ],
    realtime: [
        registerMessageTools,
        registerSocketIoMessageTools,
        registerMqttMessageTools,
        registerStompMessageTools,
        registerGrpcMessageTools,
        registerOperationTools,
        registerConnectionTools,
    ],
};

function registerItemTools(server: McpServer, context: McpContext): void {
    const apps = (['request', 'realtime'] as const).filter((app) => offers(context, app));

    for (const register of apps.flatMap((app) => ITEM_TOOLS[app])) {
        register(server, context);
    }
}

/** The tools of what surrounds the items: groups, workspaces, environments, docs and models. */
function registerDesignTools(server: McpServer, context: McpContext): void {
    registerFolderSettingsTools(server, context);
    registerWorkspaceTools(server, context);
    registerEnvironmentTools(server, context);
    registerDocTools(server, context);
    registerModelTools(server, context);
    registerMoveTools(server, context);
    registerGlobalsTools(server, context);
    registerGraphqlSchemaTools(server, context);
    registerGrpcDefinitionTools(server, context);
}

/**
 * The server an agent talks to: one per connection, every tool it may use registered. The tools
 * read the repos again on each call, so the server holds no state of its own between calls.
 */
export function mandorMcpServer(context: McpContext): McpServer {
    watchUpdates(context.io.updated);

    const server = new McpServer(
        { name: 'mandor', version: context.io.version },
        { capabilities: { tools: {} }, instructions: instructionsOf(context) },
    );

    registerWorkspaceReadTools(server, context);
    registerItemReadTools(server, context);
    registerFolderTools(server, context);
    registerItemTools(server, context);
    registerDeleteTool(server, context);
    registerImportTool(server, context);
    registerOriginTools(server, context);
    registerChangeTools(server, context);
    registerOriginRemovalTools(server, context);
    registerDesignTools(server, context);
    registerExportTool(server, context);

    if (context.allow.execute) {
        registerExecuteTools(server, context);
    }

    return server;
}
