import { useMessages } from '@mandor/i18n';
import { EmptyState, RowList } from '@mandor/ui';

import type { ComponentKind } from '../../lib/model-nodes.js';
import type { UseGroup } from '../../lib/model-use-groups.js';
import { UseGroupLines } from './UseGroupLines.js';

type ModelUsesListProps = {
    groups: readonly UseGroup[];
    /** Whose uses these are, which the empty list is drawn after. */
    of: ComponentKind;
};

/** Everything that uses a component, under the collection or the kind of thing it is in. */
export function ModelUsesList({ groups, of }: ModelUsesListProps) {
    const messages = useMessages('models');

    if (groups.length === 0) {
        return <EmptyState description={messages('noUses')} icon={of} title={messages('uses')} />;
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
