import { success, type Empty, type Result, type ScriptsWriteTrustRequest } from '@mandor/ipc';
import { trustKey } from '@mandor/runner';

import { activeRepo } from '../origin/active-repo.js';
import type { ApprovedScripts } from './approved-scripts.js';

/** Whether every script of the workspace runs here, as the person said once for all of them. */
export function isTrusted(
    approvals: Pick<ApprovedScripts, 'isApproved'>,
    origin: string,
    workspaceId: string,
): Promise<boolean> {
    return approvals.isApproved(trustKey({ origin, workspaceId }));
}

export async function readTrust(
    approvals: Pick<ApprovedScripts, 'isApproved'>,
    workspaceId: string,
): Promise<Result<{ trusted: boolean }>> {
    const repo = activeRepo();

    if (!repo.ok) {
        return repo;
    }

    return success({ trusted: await isTrusted(approvals, repo.value.id, workspaceId) });
}

/** Keeps the trust with the approvals of this machine, so forgetting those forgets it too. */
export async function writeTrust(
    approvals: Pick<ApprovedScripts, 'approve' | 'forget'>,
    { trusted, workspaceId }: ScriptsWriteTrustRequest,
): Promise<Result<Empty>> {
    const repo = activeRepo();

    if (!repo.ok) {
        return repo;
    }

    const key = trustKey({ origin: repo.value.id, workspaceId });

    await (trusted ? approvals.approve(key) : approvals.forget(key));

    return success({});
}
