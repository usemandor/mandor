import type { ComponentProps } from 'react';

import { VariablePopover } from './VariablePopover.js';

type HoveredVariableProps = ComponentProps<typeof VariablePopover> & {
    /** The list of suggestions and the popover of a variable never stand over the field at once. */
    quiet: boolean;
};

/** The popover of the variable a field was asked about. */
export function HoveredVariable({
    environment,
    hover,
    onLeave,
    onVariablesChange,
    quiet,
    scope,
}: HoveredVariableProps) {
    if (quiet || hover.token?.param === true) {
        return null;
    }

    return (
        <VariablePopover
            environment={environment}
            hover={hover}
            onLeave={onLeave}
            onVariablesChange={onVariablesChange}
            scope={scope}
        />
    );
}
