import { createScriptVariables } from '@mandor/runner';
import { startInProcessScriptWorker } from '@mandor/runner/testing/script-worker';

import type { ConnectionScriptDeps } from '../../src/socket/before-connect.js';

/** The deps of a connection with the whole of what the app holds of its scripts. */
type ApprovedScripts = ConnectionScriptDeps & {
    scripts: {
        approvals: {
            approve: () => Promise<void>;
            forget: () => Promise<void>;
            forgetAll: () => Promise<void>;
        };
        scriptsSwitch: { set: () => Promise<void> };
    };
};

/**
 * Every script approved, the engine on the thread of the test, a direct network. The switch of
 * this machine is on unless `switchOn` says otherwise, read at each run.
 */
export function approvedScripts(
    lines: [string, string][] = [],
    switchOn: () => boolean = () => true,
): ApprovedScripts {
    return {
        scripts: {
            startChain: startInProcessScriptWorker,
            approvals: {
                isApproved: () => Promise.resolve(true),
                approve: () => Promise.resolve(),
                forget: () => Promise.resolve(),
                forgetAll: () => Promise.resolve(),
            },
            scriptsSwitch: { enabled: switchOn, set: () => Promise.resolve() },
        },
        scriptVariables: createScriptVariables(),
        logger: {
            log: (level, message) => {
                lines.push([level, message]);
            },
        },
        networkFor: () => Promise.resolve({ tls: {} }),
    };
}
