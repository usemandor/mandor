import type {
    ScriptsApproveRequest,
    ScriptsStatusRequest,
    ScriptsWriteTrustRequest,
    ScriptStatus,
} from '../script/scripts-approval.js';
import type { ScriptsConfigureRequest } from '../script/scripts-configure.js';
import type {
    ScriptsDropVariableRequest,
    ScriptVariablePreview,
} from '../script/scripts-variables.js';
import type { Empty, Result } from '../result/result.js';

/**
 * What the window says to main about the scripts of this machine: approve one, ask which are
 * approved, trust a workspace whole, forget every approval, read or flip the switch that stops them all, say the limits the
 * person chose for them, and see or forget what scripts set in a workspace. Main puts the origin and hashes the text; the window never names
 * either.
 */
export type ScriptsArea = {
    approve: (request: ScriptsApproveRequest) => Promise<Result<{ approved: boolean }>>;
    status: (request: ScriptsStatusRequest) => Promise<Result<{ statuses: ScriptStatus[] }>>;
    readTrust: (workspaceId: string) => Promise<Result<{ trusted: boolean }>>;
    writeTrust: (request: ScriptsWriteTrustRequest) => Promise<Result<Empty>>;
    forget: () => Promise<Result<Empty>>;
    readSwitch: () => Promise<Result<{ enabled: boolean }>>;
    writeSwitch: (enabled: boolean) => Promise<Result<Empty>>;
    configure: (request: ScriptsConfigureRequest) => Promise<Result<Empty>>;
    clearVariables: (workspaceId: string) => Promise<Result<Empty>>;
    readVariables: (
        workspaceId: string,
    ) => Promise<Result<{ environments: Record<string, ScriptVariablePreview[]> }>>;
    dropVariable: (request: ScriptsDropVariableRequest) => Promise<Result<Empty>>;
};
