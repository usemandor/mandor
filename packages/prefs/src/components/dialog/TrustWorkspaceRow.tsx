import { useTranslator } from '@mandor/i18n';
import type { Result } from '@mandor/ipc';
import { bridge, trustWorkspace, useShellStore } from '@mandor/shell';
import { useCallback } from 'react';

import { MainSwitchRow } from './MainSwitchRow.js';

/**
 * Whether the scripts of the workspace in front run without asking on this machine. It is where
 * a trust given from a script is seen and taken back; with no workspace open there is no row.
 */
export function TrustWorkspaceRow() {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);

    if (workspaceId === null) {
        return null;
    }

    return <WorkspaceTrust key={workspaceId} workspaceId={workspaceId} />;
}

function WorkspaceTrust({ workspaceId }: { workspaceId: string }) {
    const translate = useTranslator();
    const read = useCallback(async (): Promise<Result<{ on: boolean }>> => {
        const result = await bridge.scripts.readTrust(workspaceId);

        return result.ok ? { ok: true, value: { on: result.value.trusted } } : result;
    }, [workspaceId]);

    return (
        <MainSwitchRow
            help={translate('preferences:trustWorkspaceHelp')}
            label={translate('preferences:trustWorkspace')}
            read={read}
            write={(trusted) => trustWorkspace({ trusted, workspaceId })}
        />
    );
}
