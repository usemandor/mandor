import { useMessages } from '@mandor/i18n';
import type { Environment, MqttMessageProperties, Variable } from '@mandor/schema';
import { Disclosure, Input, NumberInput, SettingRow } from '@mandor/ui';
import { UserProperties } from './UserProperties.js';
import { writtenProperties } from './written-properties.js';

type PublishPropertiesProps = {
    /** Only a composer has an environment to name variables from; a sheet has none. */
    environment?: Environment | undefined;
    /** Said where the connection speaks a version with no properties. */
    kept?: boolean | undefined;
    onChange: (properties: MqttMessageProperties | undefined) => void;
    onVariablesChange?: ((variables: readonly Variable[]) => void) | undefined;
    properties: MqttMessageProperties | undefined;
};

type TextProperty = 'contentType' | 'correlationData' | 'responseTopic';

/**
 * What only MQTT 5 carries beside the payload, folded until the message has some: a message
 * without them is the common one.
 */
export function PublishProperties({
    environment,
    kept,
    onChange,
    onVariablesChange,
    properties,
}: PublishPropertiesProps) {
    const messages = useMessages('connections');

    function write(part: MqttMessageProperties): void {
        onChange(writtenProperties({ ...properties, ...part }));
    }

    return (
        <div
            className="flex h-full min-h-0 min-w-0 flex-col gap-gap-group overflow-auto p-pad-panel"
            data-part="publish-properties"
        >
            <VersionNote kept={kept} />
            <Disclosure
                defaultOpen={properties !== undefined}
                label={messages('mqttProperties')}
                name="publish-properties"
            >
                <TextRow of="contentType" properties={properties} write={write} />
                <TextRow of="responseTopic" properties={properties} write={write} />
                <TextRow of="correlationData" properties={properties} write={write} />
                <SettingRow help={messages('messageExpiryHelp')} label={messages('messageExpiry')}>
                    <NumberInput
                        label={messages('messageExpiry')}
                        max={4_294_967_295}
                        min={0}
                        onNumber={(seconds) => {
                            write({ messageExpirySeconds: seconds === 0 ? undefined : seconds });
                        }}
                        unit={messages('unitSeconds')}
                        value={properties?.messageExpirySeconds ?? 0}
                    />
                </SettingRow>
                <UserProperties
                    environment={environment}
                    onChange={(userProperties) => {
                        write({ userProperties });
                    }}
                    onVariablesChange={onVariablesChange}
                    properties={properties?.userProperties}
                />
            </Disclosure>
        </div>
    );
}

function VersionNote({ kept }: { kept: boolean | undefined }) {
    const messages = useMessages('connections');

    if (kept !== true) {
        return null;
    }

    return <p className="text-xs text-text-secondary">{messages('propertiesKept')}</p>;
}

type TextRowProps = {
    of: TextProperty;
    properties: MqttMessageProperties | undefined;
    write: (part: MqttMessageProperties) => void;
};

function TextRow({ of, properties, write }: TextRowProps) {
    const messages = useMessages('connections');

    return (
        <SettingRow label={messages(of)}>
            <Input
                label={messages(of)}
                onValueChange={(value) => {
                    write({ [of]: value });
                }}
                value={properties?.[of] ?? ''}
            />
        </SettingRow>
    );
}
