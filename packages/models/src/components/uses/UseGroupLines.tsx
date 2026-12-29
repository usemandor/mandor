import { useMessages } from '@mandor/i18n';
import { CollectionIcon, ConnectionIcon, ModelIcon, ResponseIcon } from '@mandor/icons';

import type { UseGroup } from '../../lib/model-use-groups.js';
import { UseRow } from './UseRow.js';

const GLYPHS = {
    collection: CollectionIcon,
    connections: ConnectionIcon,
    models: ModelIcon,
    responses: ResponseIcon,
};

type UseGroupLinesProps = { group: UseGroup };

/** The name of one group of uses, and a row for each thing in it. */
export function UseGroupLines({ group }: UseGroupLinesProps) {
    const messages = useMessages('models');
    const Glyph = GLYPHS[group.kind];
    const titles = {
        collection: group.title,
        connections: messages('groupConnections'),
        models: messages('groupModels'),
        responses: messages('groupResponses'),
    };

    return (
        <div data-part="model-use-group">
            <h3 className="flex h-row items-center gap-gap-icon-text px-pad-panel text-xs font-semibold text-text-secondary">
                <Glyph size="sm" />
                <span className="min-w-0 truncate">{titles[group.kind]}</span>
            </h3>
            {group.lines.map((line) => (
                <UseRow key={line.key} line={line} />
            ))}
        </div>
    );
}
