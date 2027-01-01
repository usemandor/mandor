import {
    pushToWindow,
    readSecret,
    systemNetworkFor,
    systemOAuthAccess,
    systemOpenDialog,
    systemSaveDialog,
    type AppHandlerContext,
    type AppHandlers,
} from '@mandor/host';
import { CHANNELS } from '@mandor/ipc';

import { registerBodyFilesHandlers } from './body-files/body-files.handlers.js';
import { registerCodegenHandlers } from './codegen/codegen.handlers.js';
import { createCookieJarStore } from './cookies/cookie-jar-store.js';
import { registerCookiesHandlers } from './cookies/cookies.handlers.js';
import { registerGraphqlHandlers } from './graphql/graphql.handlers.js';
import { registerGrpcContractHandlers } from './grpc/grpc-contract.handlers.js';
import { registerGrpcDefinitionHandlers } from './grpc/grpc-definition.handlers.js';
import { createHistoryRetention } from './history/history-retention.js';
import { createHistorySweep } from './history/history-sweep.js';
import { registerHistoryHandlers } from './history/history.handlers.js';
import { createSendRecorder } from './history/send-recorder.js';
import { registerRequestHandlers } from './request/request.handlers.js';
import type { SendDeps } from './request/run-send.js';
import { SYNC_TRANSPORT } from './request/sync-transport.js';
import { tellingSendLog } from './request/send-log.js';

/** The jars of the app: one in memory per file, so every send and the window see the same cookies. */
const cookieJars = createCookieJarStore();

/** How much of the past the history keeps: the window says, every prune after a send reads it. */
const historyRetention = createHistoryRetention();

/** What every request that leaves Sync asks of the app, whoever made it: a send or a question. */
function dialing(context: AppHandlerContext): SendDeps {
    return {
        readSecret: (key) => readSecret(context.userDataDir, key),
        networkFor: systemNetworkFor(context.userDataDir),
        transport: SYNC_TRANSPORT,
        oauth: systemOAuthAccess,
    };
}

/** The requests of Sync: sent, cut, and their bodies read and saved. Each send is remembered. */
const requestHandlers: AppHandlers = (ipc, context) => [
    registerRequestHandlers(ipc, {
        ...dialing(context),
        cookieJars,
        // A body is saved with whatever extension its name carries: no filter narrows the dialog.
        chooseSavePath: systemSaveDialog(() => []),
        // The console hears every send, the history keeps those that left.
        afterSend: tellingSendLog(
            (log) => {
                pushToWindow(context.window, CHANNELS.requestSendLog, log);
            },
            createSendRecorder(context, historyRetention),
        ),
        scripts: context.scripts,
        scriptVariables: context.scriptVariables,
        logger: context.logger,
        tell: (output) => {
            pushToWindow(context.window, CHANNELS.requestScriptOutput, output);
        },
        tellLive: (push) => {
            pushToWindow(context.window, CHANNELS.requestLive, push);
        },
        warn: (message) => {
            context.logger.log('warn', message);
        },
    }),
];

/** What was sent and what came back, listed, read, deleted and held to its limits. */
const historyHandlers: AppHandlers = (ipc, context) => {
    const keeping = {
        retention: historyRetention,
        sweep: createHistorySweep(context, historyRetention),
    };

    return [registerHistoryHandlers(ipc, keeping, (key) => readSecret(context.userDataDir, key))];
};

/** The schema of the server a GraphQL request points at, kept and asked for. */
const graphqlHandlers: AppHandlers = (ipc, context) => [
    registerGraphqlHandlers(ipc, {
        ...dialing(context),
        scriptVariables: context.scriptVariables,
    }),
];

/** The dialog `.proto` files are chosen in. */
const chooseProtos = systemOpenDialog([{ name: 'Protocol Buffers', extensions: ['proto'] }]);

/** The contracts of gRPC requests: kept in the workspace, or asked of their server. */
const grpcHandlers: AppHandlers = (ipc, context) => [
    registerGrpcDefinitionHandlers(ipc, {
        notices: context.notices,
        logger: context.logger,
        choose: chooseProtos,
    }),
    registerGrpcContractHandlers(ipc, {
        ...dialing(context),
        scriptVariables: context.scriptVariables,
    }),
];

/** The cookies the servers set, listed and edited, per environment. */
const cookiesHandlers: AppHandlers = (ipc) => [registerCookiesHandlers(ipc, cookieJars)];

/** The files a body sends: chosen on this machine, or kept in the workspace. */
const bodyFilesHandlers: AppHandlers = (ipc) => [
    registerBodyFilesHandlers(ipc, { choose: systemOpenDialog([]) }),
];

/** A curl command read into a request, and a request written as code. */
const codegenHandlers: AppHandlers = (ipc, context) => [
    registerCodegenHandlers(ipc, {
        readSecret: (key) => readSecret(context.userDataDir, key),
        scriptVariables: context.scriptVariables,
    }),
];

/** The channels only Sync answers, registered by the host after the common ones. */
export const SYNC_HANDLERS: readonly AppHandlers[] = [
    requestHandlers,
    historyHandlers,
    graphqlHandlers,
    grpcHandlers,
    cookiesHandlers,
    bodyFilesHandlers,
    codegenHandlers,
];
