import { Tabs as TabsPrimitive } from 'radix-ui';
import type { PropsWithChildren } from 'react';

import { TabsMark } from './TabsMark.js';

/** The children are what the section says at its end, after its name: a figure of its own, a spinner. */
type TabsTabProps = PropsWithChildren<{
    /** The section holds something that is wrong, like a value that breaks its schema. */
    broken?: boolean | undefined;
    /** The section holds changes that were neither sent nor saved yet. */
    dirty?: boolean | undefined;
    /** The section has something in it, like headers, a body or an auth: how much is not said. */
    filled?: boolean | undefined;
    label: string;
    /** What the section holds is set aside, like a script switched off: its name reads dimmed. */
    muted?: boolean | undefined;
    value: string;
}>;

/**
 * A section carries no shape of its own: no fill, no border, no line under the strip. What
 * fills is the state — pointed at, or open — and `runtime.css` says which fill goes with which,
 * where one selector can say it for every strip of the window at once.
 *
 * It is cut like the tabs of the window it sits inside: the same height, the same rounding, the
 * same air on both sides of what it says, and a width that is the name's. A floor under that
 * width would put air around short names and leave the strip looking padded at random.
 */
const TAB =
    'relative flex h-tab max-w-60 shrink-0 cursor-pointer items-center gap-gap-icon-text rounded-md border border-transparent px-pad-control text-sm transition-colors duration-fast';

/**
 * One section of the strip. After the name comes what the section has to say and nothing more —
 * a section is not closed from the strip. One dot follows the name: the dot of something wrong,
 * the dot of unsent work, or the quiet dot of a section with content, in that priority: what is wrong matters more than what is unsent, and that
 * more than what is there. The dot only points: what is wrong is told inside the section. A
 * section with nothing to say keeps no room for it, so the strip spends its width on names.
 */
export function TabsTab({ broken, children, dirty, filled, label, muted, value }: TabsTabProps) {
    return (
        <TabsPrimitive.Trigger
            className={TAB}
            data-broken={broken === true ? '' : undefined}
            data-dirty={dirty === true ? '' : undefined}
            data-filled={filled === true ? '' : undefined}
            data-label={label}
            data-muted={muted === true ? '' : undefined}
            data-part="tabs-trigger"
            data-value={value}
            value={value}
        >
            <span className="min-w-0" data-fade-overflow="">
                {label}
            </span>
            <TabsMark broken={broken} dirty={dirty} filled={filled} />
            <TabEnd>{children}</TabEnd>
        </TabsPrimitive.Trigger>
    );
}

/** The mark a section brings of its own, kept in a slot so the strip can find it. */
function TabEnd({ children }: Pick<TabsTabProps, 'children'>) {
    if (children === undefined || children === null || children === false) {
        return null;
    }

    return (
        <span className="flex shrink-0 items-center" data-part="tabs-tab-mark">
            {children}
        </span>
    );
}
