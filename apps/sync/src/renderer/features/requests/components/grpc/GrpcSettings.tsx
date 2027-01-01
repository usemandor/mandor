import { GrpcNumberRow } from '@mandor/grpc-editor';
import { useMessages } from '@mandor/i18n';
import { useSettingsInheritance } from '@mandor/prefs';
import {
    MAX_RESPONSE_SIZE_MIB,
    type GrpcBlock,
    type RequestSettingsOverrides,
    type SendableOf,
} from '@mandor/schema';
import { Input, overridesEditing, SettingRow, SettingsGroup, Switch } from '@mandor/ui';
import { useStore } from 'zustand';

import { REQUEST_DEFAULTS_SECTION } from '../../RequestDefaultsSettings.js';
import { requestDefaultsStore } from '../../request-defaults-store.js';

type GrpcSettingsProps = {
    request: SendableOf<'grpc'>;
    /** What changed in the request: the block of the call, or the settings it shares. */
    onChange: (changes: { grpc?: GrpcBlock; settings?: RequestSettingsOverrides }) => void;
};

/** What the runner waits and receives when the request says nothing. */
const CONNECT_TIMEOUT_MS = 10_000;
const RECEIVE_LIMIT_MIB = 100;

/**
 * The settings of a gRPC call: how it reaches the server, how long it waits and how much it
 * takes. What a request does not decide is not written to its file.
 */
export function GrpcSettings({ onChange, request }: GrpcSettingsProps) {
    const labels = useMessages('grpc');
    const words = useMessages('requests');
    const inheritance = useSettingsInheritance(REQUEST_DEFAULTS_SECTION);
    const defaults = useStore(requestDefaultsStore, (state) => state.defaults);
    const editing = overridesEditing({
        defaults,
        onOverrides: (settings) => {
            onChange({ settings });
        },
        overrides: request.settings,
        words: inheritance,
    });
    const { grpc, settings } = request;

    function set(changes: Partial<GrpcBlock>): void {
        onChange({ grpc: { ...grpc, ...changes } });
    }

    return (
        <div className="flex min-h-0 min-w-0 flex-col gap-gap-section" data-part="grpc-settings">
            <SettingsGroup title={labels('call')}>
                <SettingRow help={labels('authorityHelp')} label={labels('authority')} stacked>
                    <Input
                        label={labels('authority')}
                        onValueChange={(authority) => {
                            set({ authority: authority === '' ? undefined : authority });
                        }}
                        value={grpc.authority ?? ''}
                    />
                </SettingRow>
                <GrpcNumberRow
                    help={labels('deadlineHelp')}
                    label={labels('deadline')}
                    min={0}
                    onNumber={(deadlineMs) => {
                        set({ deadlineMs: deadlineMs === 0 ? undefined : deadlineMs });
                    }}
                    unit={words('unitMs')}
                    value={grpc.deadlineMs ?? 0}
                />
                <GrpcNumberRow
                    help={labels('connectWaitHelp')}
                    label={labels('connectWait')}
                    min={1}
                    onNumber={(connectTimeoutMs) => {
                        set({ connectTimeoutMs });
                    }}
                    unit={words('unitMs')}
                    value={grpc.connectTimeoutMs ?? CONNECT_TIMEOUT_MS}
                />
                <GrpcNumberRow
                    help={labels('receiveLimitHelp')}
                    label={labels('receiveLimit')}
                    max={MAX_RESPONSE_SIZE_MIB}
                    min={0}
                    onNumber={(maxResponseSizeMiB) => {
                        onChange({ settings: { ...settings, maxResponseSizeMiB } });
                    }}
                    unit={words('unitMiB')}
                    value={settings.maxResponseSizeMiB ?? RECEIVE_LIMIT_MIB}
                />
                <SettingRow help={labels('includeDefaultsHelp')} label={labels('includeDefaults')}>
                    <Switch
                        checked={grpc.includeDefaults ?? true}
                        label={labels('includeDefaults')}
                        onCheckedChange={(included) => {
                            set({ includeDefaults: included ? undefined : false });
                        }}
                    />
                </SettingRow>
                <GrpcNumberRow
                    help={labels('keepaliveHelp')}
                    label={labels('keepalive')}
                    min={0}
                    onNumber={(keepaliveMs) => {
                        set({ keepaliveMs: keepaliveMs === 0 ? undefined : keepaliveMs });
                    }}
                    unit={words('unitMs')}
                    value={grpc.keepaliveMs ?? 0}
                />
            </SettingsGroup>
            <SettingsGroup title={words('settingsTls')}>
                <SettingRow
                    help={words(editing.values.validateTls ? 'validateTlsHelp' : 'tlsOffHelp')}
                    inherits={editing.inheritanceOf('validateTls')}
                    label={words('validateTls')}
                >
                    <Switch
                        checked={editing.values.validateTls}
                        label={words('validateTls')}
                        onCheckedChange={(validateTls) => {
                            editing.change({ validateTls });
                        }}
                    />
                </SettingRow>
            </SettingsGroup>
        </div>
    );
}
