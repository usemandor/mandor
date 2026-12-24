import type { ComponentProps } from 'react';

import { Button } from '../button/Button.js';

type NoticeActionProps = Omit<ComponentProps<typeof Button>, 'size' | 'variant'>;

/**
 * The one way forward a notice offers, on the line of the title and before the way out. What a
 * primitive wrapping it hands down reaches the button.
 */
export function NoticeAction(props: NoticeActionProps) {
    return <Button {...props} size="sm" variant="secondary" />;
}
