import { useMessages } from '@mandor/i18n';
import { EmptyState, RowList } from '@mandor/ui';

import type { UseGroup } from '../../lib/model-use-groups.js';
import { UseGroupLines } from './UseGroupLines.js';

type ModelUsesListProps = { groups: readonly UseGroup[] };

/** Everything that uses a model, under the collection, the connections or the models it is in. */
export function ModelUsesList({ groups }: ModelUsesListProps) {
    const messages = useMessages('models');

    if (groups.length === 0) {
        return (
            <EmptyState description={messages('noUses')} icon="model" title={messages('uses')} />
        );
    }

    return (
        <div className="h-full min-h-0 overflow-y-auto pb-pad-panel" data-part="model-uses">
            <RowList label={messages('uses')}>
                {groups.map((group) => (
                    <UseGroupLines group={group} key={group.key} />
                ))}
            </RowList>
        </div>
    );
}
