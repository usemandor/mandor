import type { ConflictDetail } from '@mandor/ipc';
import { useMessages } from '@mandor/i18n';

import { useConflictLines } from '../../hooks/useConflictLines.js';
import { ConflictFileContext } from '../../lib/conflict-file-context.js';
import { ConflictFlatRow } from './ConflictFlatRow.js';

type ConflictLinesProps = { detail: ConflictDetail; waiting: boolean };

/** The file line by line, opened on its first place to answer. Only the lines in view are drawn. */
export function ConflictLines({ detail, waiting }: ConflictLinesProps) {
    const messages = useMessages('conflicts');
    const { rows, view, scroller, scope, open, keep } = useConflictLines(detail, waiting);

    return (
        <ConflictFileContext value={scope}>
            <div
                className="min-h-0 flex-1 overflow-y-auto"
                data-part="conflict-lines-scroller"
                ref={scroller}
            >
                <div
                    data-part="conflict-lines-viewport"
                    data-total-size={`${String(view.total)}px`}
                >
                    <ul
                        aria-label={messages('section.content')}
                        data-offset={`${String(view.drawn[0]?.start ?? 0)}px`}
                        data-part="conflict-lines-window"
                        onFocus={(event) => {
                            const item = event.target.closest('[data-index]');

                            keep(Number(item?.getAttribute('data-index') ?? 0));
                        }}
                    >
                        {view.drawn.map(({ index, key }) => (
                            <li
                                data-index={index}
                                data-part="conflict-line"
                                data-row={key}
                                key={key}
                                ref={view.measure}
                            >
                                <ConflictFlatRow onOpen={open} row={rows[index]} />
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </ConflictFileContext>
    );
}
