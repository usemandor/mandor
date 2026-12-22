import { useMessages } from '@mandor/i18n';
import { fireAndForget, useFailureToast } from '@mandor/shell';
import { IconButton, Tooltip } from '@mandor/ui';

import { envStore } from '../../env-store.js';
import type { ScriptValuesPlace } from '../../lib/script-variables.js';

type DropScriptValueButtonProps = {
    name: string;
    place: ScriptValuesPlace;
};

/**
 * The way back from what a script set under one name to the value written for it. A refusal is
 * told, and the mark stays: main still sends the value of the script.
 */
export function DropScriptValueButton({ name, place }: DropScriptValueButtonProps) {
    const messages = useMessages('environment');
    const notifyFailure = useFailureToast();

    return (
        <Tooltip content={messages('scriptValueDrop')}>
            <IconButton
                className="text-text-secondary"
                icon="discard"
                label={messages('scriptValueDrop')}
                onClick={() => {
                    fireAndForget(
                        envStore
                            .getState()
                            .dropScriptVariable(place, name)
                            .then((code) => {
                                if (code !== null) {
                                    notifyFailure(code);
                                }
                            }),
                    );
                }}
                size="sm"
            />
        </Tooltip>
    );
}
