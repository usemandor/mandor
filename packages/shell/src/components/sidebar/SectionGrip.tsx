import { useMessages } from '@mandor/i18n';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '@mandor/ui';
import type { KeyboardEvent, PropsWithChildren } from 'react';

import { nudgeSection, resetSectionOrder } from '../../sidebar/section-layout.js';

/** What a dragged title carries, so nothing else dragged over the lateral is taken for one. */
export const SECTION_DRAG_TYPE = 'application/x-mandor-section';

/** Which way Alt and an arrow move a section. */
const NUDGES: Partial<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

type SectionGripProps = PropsWithChildren<{
    id: string;
    /** Where the section stands, to say which moves lead somewhere. */
    place: { at: number; count: number };
    title: string;
}>;

/**
 * The title of a section, taken hold of to move it: dragged, moved with Alt and an arrow, or from
 * its menu. A click that does not travel still folds, and Escape lets a drag go.
 */
export function SectionGrip({ children, id, place, title }: SectionGripProps) {
    function onKeyDown(event: KeyboardEvent<HTMLElement>): void {
        const by = NUDGES[event.key];

        if (!event.altKey || by === undefined) {
            return;
        }

        const title = event.target;

        event.preventDefault();
        nudgeSection(id, by);

        // The section is carried to its new place, and the browser drops the focus on the way.
        requestAnimationFrame(() => {
            if (title instanceof HTMLElement) {
                title.focus();
            }
        });
    }

    return (
        <ContextMenu>
            <ContextMenuTrigger>
                <div
                    aria-label={title}
                    className="flex shrink-0 flex-col"
                    data-part="section-grip"
                    draggable
                    onDragStart={(event) => {
                        event.dataTransfer.setData(SECTION_DRAG_TYPE, id);
                        event.dataTransfer.effectAllowed = 'move';
                    }}
                    onKeyDown={onKeyDown}
                    role="group"
                >
                    {children}
                </div>
            </ContextMenuTrigger>
            <ContextMenuContent>
                <NudgeItem by={-1} id={id} shown={place.at > 0} />
                <NudgeItem by={1} id={id} shown={place.at < place.count - 1} />
                <ResetOrderItem />
            </ContextMenuContent>
        </ContextMenu>
    );
}

const NUDGE_LABELS = { [-1]: 'moveSectionUp', [1]: 'moveSectionDown' } as const;

function NudgeItem({ by, id, shown }: { by: -1 | 1; id: string; shown: boolean }) {
    const messages = useMessages('shell');

    if (!shown) {
        return null;
    }

    return (
        <ContextMenuItem
            onSelect={() => {
                nudgeSection(id, by);
            }}
        >
            {messages(NUDGE_LABELS[by])}
        </ContextMenuItem>
    );
}

function ResetOrderItem() {
    const messages = useMessages('shell');

    return (
        <ContextMenuItem onSelect={resetSectionOrder}>
            {messages('resetSectionOrder')}
        </ContextMenuItem>
    );
}
