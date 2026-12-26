import { useTranslator } from '@mandor/i18n';
import { SettingsGroup } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { SectionPreferenceRows } from './SectionPreferenceRows.js';

type PreferenceRowsProps = PropsWithChildren<{
    section: string;
    /** The message that names the group the rows stand in, apart from the name of the section. */
    titleKey: string;
}>;

/**
 * The preferences of one section of the settings under one group. What a section carries beside its
 * preferences goes in as children, inside the group and after them.
 */
export function PreferenceRows({ children, section, titleKey }: PreferenceRowsProps) {
    const translate = useTranslator();

    return (
        <SettingsGroup title={translate(titleKey)}>
            <SectionPreferenceRows section={section} />
            {children}
        </SettingsGroup>
    );
}
