import { useMessages } from '@mandor/i18n';
import { InlineNameInput } from '@mandor/ui';
import { useStore } from 'zustand';

import { freeModelName } from '../../lib/free-model-name.js';
import { modelNames } from '../../lib/model-nodes.js';
import { nameRefusal } from '../../lib/name-refusal.js';
import { modelsStore } from '../../models-store.js';

type ModelNameFieldProps = {
    onCancel: () => void;
    onName: (name: string) => void;
};

/**
 * The name of the model about to be made, asked where the list was; a free one comes written.
 * Only Enter takes it: the schema on screen is replaced, and a click elsewhere must not do that.
 */
export function ModelNameField({ onCancel, onName }: ModelNameFieldProps) {
    const messages = useMessages('models');
    const nodes = useStore(modelsStore, (state) => state.nodes);

    return (
        <div className="flex flex-col gap-gap-icon-text p-2" data-part="model-name-field">
            <span className="text-xs text-text-secondary">{messages('newModelField')}</span>
            <div className="flex min-w-0 items-center">
                <InlineNameInput
                    label={messages('newModelField')}
                    onCancel={onCancel}
                    onLeave={onCancel}
                    onCommit={(name) => {
                        if (name === '') {
                            return false;
                        }

                        onName(name);

                        return true;
                    }}
                    refusal={(draft) => {
                        const refusal = nameRefusal(nodes, '', draft);

                        return refusal === undefined ? undefined : messages(refusal);
                    }}
                    value={freeModelName(messages('modelName'), modelNames(nodes))}
                />
            </div>
        </div>
    );
}
