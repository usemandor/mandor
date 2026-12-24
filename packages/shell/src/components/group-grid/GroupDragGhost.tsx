import { useMessages } from '@mandor/i18n';

/** The shape of the tab in front, so what is carried reads as the strip it was taken from. */
const GHOST =
    'inline-flex h-grid-tab items-center rounded-xl px-pad-control whitespace-nowrap bg-surface-tab-active text-xs text-text-primary';

type GroupDragGhostProps = { group: { panels: readonly unknown[] } };

/** What goes under the pointer while a whole group is dragged: how many tabs it carries. */
export function GroupDragGhost({ group }: GroupDragGhostProps) {
    const messages = useMessages('shell');

    return (
        <div className={GHOST} data-part="group-drag-ghost">
            {messages('draggedTabs', { count: group.panels.length })}
        </div>
    );
}
