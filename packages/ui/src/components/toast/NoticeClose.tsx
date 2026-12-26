import type { ComponentProps } from 'react';

import { IconButton } from '../button/IconButton.js';

type NoticeCloseProps = Omit<ComponentProps<typeof IconButton>, 'icon' | 'size'>;

/** The way out of a notice, as tall as its action. What a primitive hands down reaches it. */
export function NoticeClose(props: NoticeCloseProps) {
    return <IconButton {...props} icon="close" size="sm" />;
}
