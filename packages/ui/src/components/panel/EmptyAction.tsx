import { Icon, type IconName } from '@mandor/icons';
import type { ComponentProps } from 'react';

import { Button } from '../button/Button.js';
import { EmptyKeys } from './EmptyKeys.js';

type EmptyActionProps = Omit<ComponentProps<typeof Button>, 'className' | 'size' | 'variant'> & {
    icon: IconName;
    /** The keys that do the same, written as the platform writes them: "Ctrl+Enter". */
    shortcut?: string | undefined;
};

/**
 * One thing to do from an empty region: a quiet line with its glyph, its words and the keys that
 * do the same. It is a button, and looks like one only under the pointer.
 */
export function EmptyAction({ children, icon, shortcut, ...button }: EmptyActionProps) {
    return (
        <Button
            {...button}
            className="justify-start px-pad-control text-text-secondary enabled:hover:text-text-primary"
            variant="ghost"
        >
            <Icon name={icon} size="sm" />
            <span className="min-w-0 truncate">{children}</span>
            <span aria-hidden className="contents">
                <EmptyKeys shortcut={shortcut} />
            </span>
        </Button>
    );
}
