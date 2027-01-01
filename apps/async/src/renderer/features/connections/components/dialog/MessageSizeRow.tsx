import { useMessages } from '@mandor/i18n';
import { CONNECTION_MAXIMA } from '@mandor/schema';
import { NumberInput, SettingRow, type SettingsEditing } from '@mandor/ui';

/** What the cap is a cap of: a frame of a socket, a message of a call or an event of a stream. */
const WORDS = {
    call: { help: 'maximumCallMessageSizeHelp', label: 'maximumMessageSize' },
    event: { help: 'maximumEventSizeHelp', label: 'maximumEventSize' },
    message: { help: 'maximumMessageSizeHelp', label: 'maximumMessageSize' },
} as const;

type MessageSizeRowProps = {
    editing: SettingsEditing<{ maximumMessageSizeKiB: number }>;
    of?: keyof typeof WORDS | undefined;
};

/** How big a message a connection takes before it hangs up, whichever protocol carries it. */
export function MessageSizeRow({ editing, of = 'message' }: MessageSizeRowProps) {
    const messages = useMessages('connections');
    const { change, inheritanceOf, values } = editing;
    const { help, label } = WORDS[of];

    return (
        <SettingRow
            help={messages(help)}
            inherits={inheritanceOf('maximumMessageSizeKiB')}
            label={messages(label)}
        >
            <NumberInput
                label={messages(label)}
                max={CONNECTION_MAXIMA.websocket.maximumMessageSizeKiB}
                min={1}
                onNumber={(maximumMessageSizeKiB) => {
                    change({ maximumMessageSizeKiB });
                }}
                unit={messages('unitKib')}
                value={values.maximumMessageSizeKiB}
            />
        </SettingRow>
    );
}
