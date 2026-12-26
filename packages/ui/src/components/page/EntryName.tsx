import { Tooltip } from '../tooltip/Tooltip.js';
import { usePageEntry } from './page-shape.js';

type EntryNameProps = {
    children: string;
};

/** The name the entry goes by, cut at the end of its line and said whole under the pointer. */
export function EntryName({ children }: EntryNameProps) {
    const { nameId } = usePageEntry();

    return (
        <Tooltip content={children} whenCut>
            <span
                className="truncate text-md font-semibold text-text-primary"
                data-part="entry-name"
                id={nameId}
            >
                {children}
            </span>
        </Tooltip>
    );
}
