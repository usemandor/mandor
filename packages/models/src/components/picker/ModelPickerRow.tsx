import { ModelIcon } from '@mandor/icons';
import { ListRow, RowLabel } from '@mandor/ui';

import type { ModelPlace } from '../../lib/model-index.js';
import { modelSummary } from '../../lib/model-summary.js';

type ModelPickerRowProps = {
    id: string;
    model: ModelPlace;
    selected: boolean;
    onPick: (name: string) => void;
};

/** One model to choose: its name, the first line of what it says of itself and its folder. */
export function ModelPickerRow({ id, model, onPick, selected }: ModelPickerRowProps) {
    return (
        <ListRow
            id={id}
            onSelect={() => {
                onPick(model.name);
            }}
            selected={selected}
            tabIndex={-1}
        >
            <ModelIcon />
            <RowLabel className="w-28 flex-none">{model.name}</RowLabel>
            <span className="min-w-0 flex-1 truncate text-xs text-text-secondary">
                {modelSummary(model.description)}
            </span>
            <span className="shrink-0 text-xs text-text-secondary">{model.folder}</span>
        </ListRow>
    );
}
