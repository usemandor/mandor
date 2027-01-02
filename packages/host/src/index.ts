// The only barrel in the package. It states the public API and nothing else: inside the
// package every module imports the file that defines the symbol.

/// The kit of a handler: what any handler of main needs, wherever the app that registers it is.
export type { ChooseSavePath } from './export/choose-save-path.js';
export { systemSaveDialog } from './export/system-save-dialog.js';
export { systemOpenDialog } from './import/system-open-dialog.js';
export { registerGrpcDefinitionHandlers } from './grpc/grpc-definition.handlers.js';
export { failureOf } from './ipc/failure-of.js';
export { rootedHandler } from './ipc/rooted-handler.js';
export { checkedRequest, type ToldAt } from './ipc/checked-request.js';
export { limitsInForce, schemaBytesInForce } from './limits/limits-in-force.js';
export { activeRepo } from './origin/active-repo.js';
export { flushAllCommits } from './repo/commit-scheduler.js';
export { nameOnDisk } from './repo/name-on-disk.js';
export { guardedWrite } from './repo/guarded-write.js';
export { rememberText } from './repo/known-texts.js';
export { reshapeRepo } from './repo/reshape-repo.js';

export type { HandlerIpc } from './ipc/handler-ipc.js';
export { pushToWindow, type PushTarget } from './ipc/push-to-window.js';
export { cutOnReload } from './window/cut-on-reload.js';

export { readSecret } from './origin/secret-store.js';
export { systemNetworkFor } from './network/system-network-for.js';
export { systemOAuthAccess } from './auth/oauth/system-oauth-access.js';

export { directlyIn, reportUnreadable, type UnreadableDeps } from './notice/unreadable-files.js';
export type { AppHandlerContext, AppHandlers } from './runtime/handler-deps.js';
export { failToStart } from './runtime/fail-to-start.js';
export { startHost, type StartHostConfig } from './runtime/start-host.js';
