import { DropdownMenu } from 'radix-ui';
import type { PropsWithChildren } from 'react';

/** A line of a menu that holds more lines: a `MenuSubTrigger` and its `MenuSubContent`. */
export function MenuSub({ children }: PropsWithChildren) {
    return <DropdownMenu.Sub>{children}</DropdownMenu.Sub>;
}
