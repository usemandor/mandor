import type { ComponentProps } from 'react';

import { cn } from '../../lib/cn.js';
import { Button } from '../button/Button.js';

type NoticeActionProps = Omit<ComponentProps<typeof Button>, 'size' | 'variant'>;

/**
 * The one way forward a notice offers, at half its height and before the way out. A link and
 * never a filled button: a notice passes by, and nothing in it weighs as much as the work under
 * it. What a primitive wrapping it hands down reaches the button.
 */
export function NoticeAction({ className, ...props }: NoticeActionProps) {
    return <Button {...props} className={cn('self-center', className)} size="sm" variant="link" />;
}
