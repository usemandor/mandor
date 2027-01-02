import { useMessages } from '@mandor/i18n';
import { SettingRow, Switch, type SettingsEditing } from '@mandor/ui';

type VerifyCertificateRowProps = {
    editing: SettingsEditing<{ verifyCertificate: boolean }>;
    /** The encrypted scheme this connection dials, the only one a certificate is read on. */
    scheme: string;
};

/** Whether a connection checks the certificate of the server that answers it. */
export function VerifyCertificateRow({ editing, scheme }: VerifyCertificateRowProps) {
    const messages = useMessages('connections');
    const { change, inheritanceOf, values } = editing;

    return (
        <SettingRow
            help={messages('verifyCertificateHelp', { scheme })}
            inherits={inheritanceOf('verifyCertificate')}
            label={messages('verifyCertificate')}
        >
            <Switch
                checked={values.verifyCertificate}
                label={messages('verifyCertificate')}
                onCheckedChange={(verifyCertificate) => {
                    change({ verifyCertificate });
                }}
            />
        </SettingRow>
    );
}
