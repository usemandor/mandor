import { cn, Tooltip } from '@mandor/ui';
import { use, type PropsWithChildren } from 'react';

import { RowPointerContext } from '../../row-pointer.js';

type ActivityHintProps = PropsWithChildren<{
    className: string;
    content: string;
}>;

/**
 * A cell of a row with more to say. A tooltip is several parts around its trigger and this list
 * takes hundreds of rows a second, so only the row under the pointer mounts one.
 */
export function ActivityHint({ children, className, content }: ActivityHintProps) {
    const { pointed } = use(RowPointerContext);
    const cell = <span className={cn(className)}>{children}</span>;

    if (!pointed) {
        return cell;
    }

    return <Tooltip content={content}>{cell}</Tooltip>;
}
