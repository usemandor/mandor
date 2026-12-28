import { useMessages } from '@mandor/i18n';
import { ListRow, MethodMark, RowLabel } from '@mandor/ui';

import { useOpenUse } from '../../hooks/useOpenUse.js';
import type { UseLine } from '../../lib/model-use-groups.js';

type UseRowProps = { line: UseLine };

/** One thing that uses the model: its verb, its name and where in it; pressing it opens it. */
export function UseRow({ line }: UseRowProps) {
    const open = useOpenUse();

    return (
        <ListRow
            className="mx-gap-tight rounded-md px-pad-control"
            onSelect={(activation) => {
                open(line.target, activation.altKey);
            }}
            selected={false}
        >
            <UseVerb mark={line.mark} />
            <RowLabel>{line.name}</RowLabel>
            <UseWhere line={line} />
        </ListRow>
    );
}

function UseVerb({ mark }: { mark: string | undefined }) {
    if (mark === undefined) {
        return null;
    }

    return <MethodMark compact method={mark} />;
}

/** The parts of the thing that call the model, or the fields of another model that do. */
function UseWhere({ line }: UseRowProps) {
    const messages = useMessages('models');
    const places = line.places.flatMap(({ word, name }) =>
        word === undefined ? [] : [messages(word, { name })],
    );
    const where = [...new Set([...places, ...line.fields])].join(', ');

    return <span className="ms-auto min-w-0 truncate text-xs text-text-secondary">{where}</span>;
}
