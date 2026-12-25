import { cn } from '../../lib/cn.js';
import { Tooltip } from '../tooltip/Tooltip.js';
import { usePageEntry } from './page-shape.js';

type EntryNoteProps = {
    children: string;
    /** A narrow row drops it: a note of its own says something more pressing there. */
    yields?: boolean | undefined;
};

/** The line under the name of an entry: what it holds or where it lives. */
export function EntryNote({ children, yields = false }: EntryNoteProps) {
    const { shape } = usePageEntry();

    return (
        <Tooltip content={children} whenCut>
            <span
                className={cn(
                    'truncate text-sm text-text-secondary',
                    yields && shape === 'list' && '@max-page-narrow:hidden',
                )}
                data-part="entry-note"
            >
                {children}
            </span>
        </Tooltip>
    );
}
