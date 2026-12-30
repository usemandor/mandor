import { useMessages } from '@mandor/i18n';
import { AddIcon } from '@mandor/icons';
import { ListRow, RowLabel } from '@mandor/ui';

type SaveAsModelRowProps = {
    id: string;
    selected: boolean;
    /** Whether there is a schema to save; with none the line is not there. */
    shown: boolean;
    onSelect: () => void;
};

/** The last line of the list: the schema on screen becomes a model. */
export function SaveAsModelRow({ id, onSelect, selected, shown }: SaveAsModelRowProps) {
    const messages = useMessages('models');

    if (!shown) {
        return null;
    }

    return (
        <div
            className="mt-1 border-t border-border-subtle pt-1"
            data-part="save-as-model-row"
            role="presentation"
        >
            <ListRow id={id} onSelect={onSelect} selected={selected} tabIndex={-1}>
                <AddIcon />
                <RowLabel>{messages('saveAsModel')}</RowLabel>
            </ListRow>
        </div>
    );
}
