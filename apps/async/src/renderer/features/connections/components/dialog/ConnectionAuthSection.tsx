import { AuthEditor, useWorkspaceAuth } from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import type { Connection, Environment, Variable } from '@mandor/schema';
import type { ReactNode } from 'react';

import { useConnectionEnvironmentId } from '../../hooks/useConnectionEnvironmentId.js';
import { HANDSHAKE_AUTH } from '../../lib/handshake-schemes.js';
import type { ConnectionWrite } from '../../lib/pending-connection-write.js';

type ConnectionAuthSectionProps = {
    connection: Connection;
    workspaceId: string;
    environment: Environment | undefined;
    onConnectionChange: (changes: ConnectionWrite) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
};

/**
 * The auth of the handshake of this connection: what the connection carries itself, or what it
 * inherits from the workspace — with who carries the one that applies said in plain words.
 */
export function ConnectionAuthSection({
    connection,
    workspaceId,
    environment,
    onConnectionChange,
    onVariablesChange,
}: ConnectionAuthSectionProps): ReactNode {
    const messages = useMessages('auth');
    const connections = useMessages('connections');
    const { auth } = useWorkspaceAuth(workspaceId);
    const environmentId = useConnectionEnvironmentId(connection);
    const { descriptions, help, schemes } = HANDSHAKE_AUTH[connection.transport];

    return (
        <div className="flex min-w-0 flex-col gap-gap-control" data-part="connection-auth">
            <p className="py-1 text-xs text-text-secondary">{connections(help)}</p>
            <AuthEditor
                descriptions={descriptions}
                environment={environment}
                environmentId={environmentId}
                inheritable
                inheritedLabel={auth === null ? undefined : messages('inheritedFromWorkspace')}
                level={`${workspaceId}/${connection.id}`}
                onChange={(next) => {
                    onConnectionChange({ auth: next });
                }}
                onVariablesChange={onVariablesChange}
                parentPath={null}
                placements={['header', 'query', 'subprotocol']}
                schemes={schemes}
                value={connection.auth}
            />
        </div>
    );
}
