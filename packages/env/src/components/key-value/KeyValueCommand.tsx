import { Button, Tooltip } from '@mandor/ui';
import type { ComponentProps, PropsWithChildren } from 'react';

type KeyValueCommandProps = PropsWithChildren<
    ComponentProps<'button'> & {
        /** The name of the command: its tooltip, and what it is called with the word put away. */
        label: string;
    }
>;

/**
 * A command of the head that says its word while the table has room and leaves its glyph alone
 * once it does not. Which of the two shows is the width of the table, read by the classes of what
 * is written inside; the name and the tooltip hold at both.
 */
export function KeyValueCommand({ children, label, ...props }: KeyValueCommandProps) {
    return (
        <Tooltip content={label}>
            <Button {...props} aria-label={label} size="sm" variant="ghost">
                {children}
            </Button>
        </Tooltip>
    );
}
