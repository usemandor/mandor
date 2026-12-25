import { useTranslator } from '@mandor/i18n';
import { fireAndForget } from '@mandor/shell';
import { Button, IconButton, SettingDependents, SettingRow } from '@mandor/ui';

import { fileName } from '../../lib/file-name.js';
import type { NetworkEditing } from '../../network/useNetworkSettings.js';

type CertificateAuthoritiesProps = { editing: NetworkEditing };

/**
 * The authorities trusted beside the ones Mandor ships with: the root of a company, or of a
 * server on this machine that signs its own certificate. Adding one never drops the others.
 */
export function CertificateAuthorities({ editing }: CertificateAuthoritiesProps) {
    const translate = useTranslator();
    const { settings } = editing.state;

    return (
        <>
            <SettingRow
                help={translate('preferences:caFilesHelp')}
                label={translate('preferences:caFiles')}
            >
                <Button
                    onClick={() => {
                        fireAndForget(
                            editing.chooseFile('ca').then((picked) => {
                                if (picked !== null && !settings.caPaths.includes(picked)) {
                                    editing.write({
                                        ...settings,
                                        caPaths: [...settings.caPaths, picked],
                                    });
                                }
                            }),
                        );
                    }}
                    variant="secondary"
                >
                    {translate('preferences:caAdd')}
                </Button>
            </SettingRow>
            <AuthorityFiles editing={editing} />
        </>
    );
}

/** One line per file, by its name alone, hanging from the row that adds them. */
function AuthorityFiles({ editing }: CertificateAuthoritiesProps) {
    const translate = useTranslator();
    const { settings } = editing.state;

    if (settings.caPaths.length === 0) {
        return null;
    }

    return (
        <SettingDependents>
            {settings.caPaths.map((path) => (
                <SettingRow key={path} label={fileName(path)}>
                    <IconButton
                        icon="delete"
                        label={translate('preferences:fileRemove', { name: fileName(path) })}
                        onClick={() => {
                            editing.write({
                                ...settings,
                                caPaths: settings.caPaths.filter((kept) => kept !== path),
                            });
                        }}
                    />
                </SettingRow>
            ))}
        </SettingDependents>
    );
}
