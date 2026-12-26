import { useMessages } from '@mandor/i18n';
import { SettingRow, Switch, type SettingsEditing } from '@mandor/ui';

import type { ResolvedHandshake } from '@mandor/schema';

type EncodeUrlRowProps = {
    editing: SettingsEditing<ResolvedHandshake>;
};

/** Whether the params of the connection leave encoded, or as they are typed. */
export function EncodeUrlRow({ editing }: EncodeUrlRowProps) {
    const messages = useMessages('connections');
    const { change, inheritanceOf, values } = editing;

    return (
        <SettingRow
            help={messages('encodeUrlHelp')}
            inherits={inheritanceOf('encodeUrl')}
            label={messages('encodeUrl')}
        >
            <Switch
                checked={values.encodeUrl}
                label={messages('encodeUrl')}
                onCheckedChange={(encodeUrl) => {
                    change({ encodeUrl });
                }}
            />
        </SettingRow>
    );
}
