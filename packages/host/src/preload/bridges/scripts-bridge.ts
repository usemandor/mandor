import {
    CHANNELS,
    emptyResultSchema,
    scriptsApproveResultSchema,
    scriptsReadTrustResultSchema,
    scriptsReadVariablesResultSchema,
    scriptsStatusResultSchema,
    scriptsSwitchReadResultSchema,
    type CoreBridge,
} from '@mandor/ipc';

import type { BridgeCall } from '../bridge-call.js';

/** The scripts of this machine: approve them, forget, their switch, their limits, their values. */
export function createScriptsBridge(call: BridgeCall): CoreBridge['scripts'] {
    return {
        approve: (request) => call(CHANNELS.scriptsApprove, scriptsApproveResultSchema, request),
        status: (request) => call(CHANNELS.scriptsStatus, scriptsStatusResultSchema, request),
        readTrust: (workspaceId) =>
            call(CHANNELS.scriptsReadTrust, scriptsReadTrustResultSchema, { workspaceId }),
        writeTrust: (request) => call(CHANNELS.scriptsWriteTrust, emptyResultSchema, request),
        forget: () => call(CHANNELS.scriptsForget, emptyResultSchema),
        readSwitch: () => call(CHANNELS.scriptsSwitchRead, scriptsSwitchReadResultSchema),
        writeSwitch: (enabled) => call(CHANNELS.scriptsSwitchWrite, emptyResultSchema, { enabled }),
        configure: (request) => call(CHANNELS.scriptsConfigure, emptyResultSchema, request),
        clearVariables: (workspaceId) =>
            call(CHANNELS.scriptsClearVariables, emptyResultSchema, { workspaceId }),
        readVariables: (workspaceId) =>
            call(CHANNELS.scriptsReadVariables, scriptsReadVariablesResultSchema, { workspaceId }),
        dropVariable: (request) => call(CHANNELS.scriptsDropVariable, emptyResultSchema, request),
    };
}
