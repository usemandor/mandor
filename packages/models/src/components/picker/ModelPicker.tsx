import { useMessages } from '@mandor/i18n';
import { SearchInput } from '@mandor/ui';
import { useId, useState } from 'react';
import { useStore } from 'zustand';

import { useListWalk } from '../../hooks/useListWalk.js';
import { matchingModels } from '../../lib/matching-models.js';
import { modelIndex } from '../../lib/model-index.js';
import { modelsStore } from '../../models-store.js';
import { ModelPickerRow } from './ModelPickerRow.js';
import { SaveAsModelRow } from './SaveAsModelRow.js';

type ModelPickerProps = {
    /** Whether there is a schema that could become a model. */
    saveable: boolean;
    onPick: (name: string) => void;
    onSave: () => void;
};

/**
 * The models to choose from, narrowed by what is written, and last the way to make one of the
 * schema on screen. The field keeps the focus and the arrows walk the lines.
 */
export function ModelPicker({ onPick, onSave, saveable }: ModelPickerProps) {
    const messages = useMessages('models');
    const nodes = useStore(modelsStore, (state) => state.nodes);
    const [query, setQuery] = useState('');
    const listId = useId();
    const models = modelIndex(nodes);
    const matches = matchingModels(models, query);
    const length = matches.length + (saveable ? 1 : 0);
    const walk = useListWalk(listId, length, (index) => {
        const model = matches[index];

        if (model === undefined) {
            onSave();

            return;
        }

        onPick(model.name);
    });

    return (
        <div className="flex flex-col gap-gap-control" data-part="model-picker">
            <SearchInput
                activeDescendant={walk.active < 0 ? undefined : walk.rowId(walk.active)}
                controls={listId}
                label={messages('searchModels')}
                onKeyDown={walk.onKeyDown}
                onValueChange={(next) => {
                    setQuery(next);
                    walk.restart();
                }}
                placeholder={messages('searchModels')}
                value={query}
            />
            <div aria-label={messages('heading')} id={listId} role="listbox">
                <div className="max-h-72 overflow-y-auto" role="presentation">
                    {matches.map((model, index) => (
                        <ModelPickerRow
                            id={walk.rowId(index)}
                            key={model.name}
                            model={model}
                            onPick={onPick}
                            selected={index === walk.active}
                        />
                    ))}
                    <NoModel matches={matches.length} models={models.size} />
                </div>
                <SaveAsModelRow
                    id={walk.rowId(matches.length)}
                    onSelect={onSave}
                    selected={walk.active === matches.length}
                    shown={saveable}
                />
            </div>
        </div>
    );
}

/** Why the list has no model: there is none yet, or none of them matches. */
function NoModel({ matches, models }: { matches: number; models: number }) {
    const messages = useMessages('models');

    if (matches > 0) {
        return null;
    }

    return (
        <p className="px-pad-control py-1 text-text-secondary">
            {messages(models === 0 ? 'noModels' : 'noMatchingModel')}
        </p>
    );
}
