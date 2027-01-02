import type { Connection, Environment, Variable } from '@mandor/schema';

import { UserProperties } from '../../../../editor/UserProperties.js';
import type { ConnectionWrite } from '../../lib/pending-connection-write.js';

type MqttPropertiesSectionProps = {
    connection: Connection;
    environment: Environment | undefined;
    onConnectionChange: (changes: ConnectionWrite) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
};

/** The user properties the CONNECT of an MQTT 5 connection carries. */
export function MqttPropertiesSection({
    connection,
    environment,
    onConnectionChange,
    onVariablesChange,
}: MqttPropertiesSectionProps) {
    return (
        <div className="flex min-w-0 flex-col" data-part="connection-pairs">
            <UserProperties
                environment={environment}
                onChange={(userProperties) => {
                    onConnectionChange({ mqtt: { ...connection.mqtt, userProperties } });
                }}
                onVariablesChange={onVariablesChange}
                properties={connection.mqtt?.userProperties}
            />
        </div>
    );
}
