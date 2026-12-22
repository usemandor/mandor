import { useMessages } from '@mandor/i18n';
import { Badge, Tooltip } from '@mandor/ui';
import { useStore } from 'zustand';

import { envStore } from '../../env-store.js';
import { scriptValueAt } from '../../lib/script-variables.js';
import { DropScriptValueButton } from '../commands/DropScriptValueButton.js';
import { useKeyValueTable } from './key-value-context.js';
import type { KeyValueLine } from './key-value-line.js';

type KeyValueOverrideProps = {
    line: KeyValueLine;
};

/**
 * Says that a script set another value under this name, and lets it go. Always there and never
 * waiting for the pointer: without it the row shows a value that is not the one that goes out.
 */
export function KeyValueOverride({ line }: KeyValueOverrideProps) {
    const messages = useMessages('environment');
    const { scripted } = useKeyValueTable();
    const preview = useStore(envStore, ({ scriptVariables }) =>
        scripted === undefined ? undefined : scriptValueAt(scriptVariables, scripted, line.name),
    );

    if (scripted === undefined || preview === undefined) {
        return null;
    }

    const hint =
        line.secret === true
            ? messages('scriptValueSecretHint')
            : messages('scriptValueHint', { value: preview });

    return (
        <span
            className="ms-gap-icon-text flex shrink-0 items-center gap-gap-tight"
            data-part="key-value-override"
        >
            <Tooltip content={hint}>
                <span className="inline-flex">
                    <Badge aria-label={hint} tone="neutral">
                        {messages('scriptValue')}
                    </Badge>
                </span>
            </Tooltip>
            <DropScriptValueButton name={line.name} place={scripted} />
        </span>
    );
}
