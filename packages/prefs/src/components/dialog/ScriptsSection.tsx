import { useTranslator } from '@mandor/i18n';
import { SettingsGroup } from '@mandor/ui';

import { ForgetApprovalsRow } from './ForgetApprovalsRow.js';
import { RunScriptsRow } from './RunScriptsRow.js';
import { SectionPreferenceRows } from './SectionPreferenceRows.js';

/**
 * The scripts of this machine: whether they run, how much they may take before they are stopped,
 * and the way to forget what was approved.
 */
export function ScriptsSection() {
    const translate = useTranslator();

    return (
        <SettingsGroup title={translate('preferences:scriptsGroup')}>
            <RunScriptsRow />
            <SectionPreferenceRows section="scripts" />
            <ForgetApprovalsRow />
        </SettingsGroup>
    );
}
