import { useMessages } from '@mandor/i18n';
import type { Connection, Environment, Variable } from '@mandor/schema';

import { UserProperties } from '../../../../editor/UserProperties.js';
import type { ConnectionWrite } from '../../lib/pending-connection-write.js';

type StompHeadersSectionProps = {
    connection: Connection;
    environment: Environment | undefined;
    onConnectionChange: (changes: ConnectionWrite) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
};

/** The headers the CONNECT of a STOMP connection carries beside its own. */
export function StompHeadersSection({
    connection,
    environment,
    onConnectionChange,
    onVariablesChange,
}: StompHeadersSectionProps) {
    const messages = useMessages('connections');

    return (
        <div className="flex min-w-0 flex-col" data-part="connection-pairs">
            <UserProperties
                environment={environment}
                onChange={(connectHeaders) => {
                    onConnectionChange({ stomp: { ...connection.stomp, connectHeaders } });
                }}
                onVariablesChange={onVariablesChange}
                properties={connection.stomp?.connectHeaders}
                title={messages('connectHeaders')}
            />
        </div>
    );
}
