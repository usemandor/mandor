import type { IconName } from '@mandor/icons';
import { Toolbar } from 'radix-ui';
import type { ComponentProps } from 'react';

import { EditorRailFace } from './EditorRailFace.js';
import { EditorRailTip } from './EditorRailTip.js';

type EditorRailButtonProps = Omit<ComponentProps<'button'>, 'aria-label' | 'title'> & {
    /** Pressed in: the action is on or its layer is open. Without it the button carries no state. */
    active?: boolean | undefined;
    /** What the action does right now, in the tooltip under the name. */
    detail?: string | undefined;
    icon: IconName;
    label: string;
    /** Why there is nothing to act on right now: the button is off and its tooltip says this. */
    off?: string | undefined;
    /** The keys that run the same action, said in the tooltip and never in the name. */
    shortcut?: string | undefined;
};

/**
 * One action of a rail: an icon, the name it is read by and a tooltip that says the rest. A button
 * that does not apply to what is edited is not drawn at all; one that applies and has nothing to
 * act on stays in its place, off. Off is not the native `disabled`, which would take away the
 * keyboard of the rail and the tooltip that says why. It passes `ref` and every other prop to the
 * button, so it can be the trigger of a layer.
 */
export function EditorRailButton({
    active,
    detail,
    icon,
    label,
    off,
    onClick,
    shortcut,
    ...props
}: EditorRailButtonProps) {
    const idle = off !== undefined;

    return (
        <EditorRailTip detail={off ?? detail} label={label} shortcut={shortcut}>
            <Toolbar.Button asChild>
                <EditorRailFace
                    {...props}
                    active={active}
                    aria-disabled={idle || undefined}
                    icon={icon}
                    label={label}
                    onClick={idle ? undefined : onClick}
                />
            </Toolbar.Button>
        </EditorRailTip>
    );
}
