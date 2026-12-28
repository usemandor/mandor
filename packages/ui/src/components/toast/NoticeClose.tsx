import type { ComponentProps } from 'react';

import { cn } from '../../lib/cn.js';
import { IconButton } from '../button/IconButton.js';

type NoticeCloseProps = Omit<ComponentProps<typeof IconButton>, 'icon' | 'size'>;

/** The way out of a notice, as tall as its action and beside it at half the height. What a primitive hands down reaches it. */
export function NoticeClose({ className, ...props }: NoticeCloseProps) {
    return (
        <IconButton {...props} className={cn('self-center', className)} icon="close" size="sm" />
    );
}
