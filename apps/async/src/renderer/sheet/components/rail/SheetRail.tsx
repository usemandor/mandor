import type { IconName } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { EditorRail, EditorRailButton } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

/** What the first button offers from each side: never the side being looked at. */
const WAYS = {
    read: { icon: 'edit-code', label: 'edit' },
    write: { icon: 'preview', label: 'view' },
} as const satisfies Readonly<Record<string, { icon: IconName; label: 'edit' | 'view' }>>;

/** Its children are what the open part does to its text. */
type SheetRailProps = PropsWithChildren<{
    onToggle: () => void;
    writing: boolean;
}>;

/**
 * The rail of the sheet: the way between reading and writing, one button on both sides so that it
 * stays under the hand and keeps the focus, and under it what the open part offers.
 */
export function SheetRail({ children, onToggle, writing }: SheetRailProps) {
    const sheet = useMessages('sheet');
    const editorWords = useMessages('editor');
    const way = WAYS[writing ? 'write' : 'read'];

    return (
        <EditorRail label={editorWords('rail')}>
            <EditorRailButton icon={way.icon} label={sheet(way.label)} onClick={onToggle} />
            {children}
        </EditorRail>
    );
}
