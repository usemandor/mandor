import { Button, Tooltip } from '@mandor/ui';
import type { ComponentProps, PropsWithChildren } from 'react';

import { onlyWithoutWord } from './only-without-word.js';

type KeyValueCommandProps = PropsWithChildren<
    ComponentProps<'button'> & {
        /** The name of the command: its tooltip, and what it is called with the word put away. */
        label: string;
    }
>;

/**
 * A command of the head that says its word while the table has room and leaves its glyph alone
 * once it does not. Which of the two shows is the width of the table, read by the classes of what
 * is written inside; the name holds at both, and the tooltip opens where the word is put away.
 */
export function KeyValueCommand({ children, label, ...props }: KeyValueCommandProps) {
    return (
        <Tooltip content={label}>
            <Button
                {...props}
                aria-label={label}
                onFocus={onlyWithoutWord}
                onPointerMove={onlyWithoutWord}
                size="sm"
                variant="ghost"
            >
                {children}
            </Button>
        </Tooltip>
    );
}
