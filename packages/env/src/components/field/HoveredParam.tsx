import type { PropsWithChildren } from 'react';

import type { VariableHover } from '../../hooks/useVariableHover.js';
import type { PathField } from '../../lib/path-field.js';
import { PathParamPopover } from './PathParamPopover.js';

type HoveredParamProps = PropsWithChildren<{
    hover: VariableHover;
    /** The field stands for something else now, or has no path to speak of. */
    quiet: boolean;
    onLeave: () => void;
    path: PathField | undefined;
}>;

/** The popover of the path param a field was asked about, with the field of its value inside. */
export function HoveredParam({ children, hover, quiet, onLeave, path }: HoveredParamProps) {
    if (quiet || path === undefined || hover.token?.param !== true) {
        return null;
    }

    return (
        <PathParamPopover
            hover={hover}
            key={hover.token.name}
            name={hover.token.name}
            onLeave={onLeave}
            path={path}
        >
            {children}
        </PathParamPopover>
    );
}
