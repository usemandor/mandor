import { useMessages } from '@mandor/i18n';
import { CARD_LINE_HEIGHT } from '@mandor/ui';

import { CardList } from '../../../card/components/card/CardList.js';
import type { ExportRun } from '../../export-run-store.js';
import { ExportDocumentRow } from './ExportDocumentRow.js';

type ExportDocumentListProps = {
    run: ExportRun;
};

/** The documents of an export in the order main writes them; nothing to press on them. */
export function ExportDocumentList({ run: { documents } }: ExportDocumentListProps) {
    const messages = useMessages('export');
    // Two documents may share a name: a row is its place in the order, which never changes.
    const ids = documents.map((_document, index) => String(index));

    return (
        <CardList
            ids={ids}
            label={messages('run.list')}
            rowHeight={CARD_LINE_HEIGHT}
            running={documents.findIndex(({ state }) => state === 'running')}
        >
            {ids.map((id, index) => (
                <ExportDocumentRow index={index} key={id} />
            ))}
        </CardList>
    );
}
