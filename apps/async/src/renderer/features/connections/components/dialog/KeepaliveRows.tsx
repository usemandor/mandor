import { useMessages } from '@mandor/i18n';
import { CONNECTION_MAXIMA, type ResolvedKeepalive } from '@mandor/schema';
import {
    NumberInput,
    SettingDependents,
    SettingRow,
    Switch,
    type SettingsEditing,
} from '@mandor/ui';

/**
 * How each way of proving a line alive reads. A ping is answered by a pong that can be late; a
 * probe of the line has no answer of its own, so it has no timeout to set.
 */
const BEATS = {
    ping: { answered: true, help: 'keepaliveHelp', label: 'keepaliveSetting' },
    probe: { answered: false, help: 'keepaliveProbeHelp', label: 'keepaliveProbe' },
} as const;

type KeepaliveRowsProps = {
    editing: SettingsEditing<ResolvedKeepalive>;
    beat?: keyof typeof BEATS | undefined;
};

/**
 * Whether a connection proves it is alive while nothing is being said, and how often. What is
 * answered also says how long the answer may take. Both hang from the switch.
 */
export function KeepaliveRows({ editing, beat = 'ping' }: KeepaliveRowsProps) {
    const messages = useMessages('connections');
    const { change, inheritanceOf, values } = editing;
    const { help, label } = BEATS[beat];

    return (
        <>
            <SettingRow
                help={messages(help)}
                inherits={inheritanceOf('enabled')}
                label={messages(label)}
            >
                <Switch
                    checked={values.enabled}
                    label={messages(label)}
                    onCheckedChange={(enabled) => {
                        change({ enabled });
                    }}
                />
            </SettingRow>
            <KeepaliveDependents beat={beat} editing={editing} />
        </>
    );
}

function KeepaliveDependents({ editing, beat = 'ping' }: KeepaliveRowsProps) {
    const messages = useMessages('connections');
    const { change, inheritanceOf, values } = editing;

    if (!values.enabled) {
        return null;
    }

    return (
        <SettingDependents>
            <SettingRow inherits={inheritanceOf('intervalMs')} label={messages('interval')}>
                <NumberInput
                    label={messages('interval')}
                    max={CONNECTION_MAXIMA.keepalive.intervalMs}
                    min={1}
                    onNumber={(intervalMs) => {
                        change({ intervalMs });
                    }}
                    unit={messages('unitMs')}
                    value={values.intervalMs}
                />
            </SettingRow>
            <PongTimeoutRow beat={beat} editing={editing} />
        </SettingDependents>
    );
}

function PongTimeoutRow({ editing, beat = 'ping' }: KeepaliveRowsProps) {
    const messages = useMessages('connections');
    const { change, inheritanceOf, values } = editing;

    if (!BEATS[beat].answered) {
        return null;
    }

    return (
        <SettingRow inherits={inheritanceOf('pongTimeoutMs')} label={messages('pongTimeout')}>
            <NumberInput
                label={messages('pongTimeout')}
                max={CONNECTION_MAXIMA.keepalive.pongTimeoutMs}
                min={1}
                onNumber={(pongTimeoutMs) => {
                    change({ pongTimeoutMs });
                }}
                unit={messages('unitMs')}
                value={values.pongTimeoutMs}
            />
        </SettingRow>
    );
}
