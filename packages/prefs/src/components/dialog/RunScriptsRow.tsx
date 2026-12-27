import { useTranslator } from '@mandor/i18n';
import type { Result } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { useCallback } from 'react';

import { MainSwitchRow } from './MainSwitchRow.js';

/**
 * Whether scripts run on this machine at all. Main reads it as it builds each chain. Turning it
 * back is one click, so it asks nothing; off, nothing is deleted and nothing loses its approval.
 */
export function RunScriptsRow() {
    const translate = useTranslator();
    const read = useCallback(async (): Promise<Result<{ on: boolean }>> => {
        const result = await bridge.scripts.readSwitch();

        return result.ok ? { ok: true, value: { on: result.value.enabled } } : result;
    }, []);

    return (
        <MainSwitchRow
            help={translate('preferences:runScriptsHelp')}
            label={translate('preferences:runScripts')}
            read={read}
            write={(enabled) => bridge.scripts.writeSwitch(enabled)}
        />
    );
}
