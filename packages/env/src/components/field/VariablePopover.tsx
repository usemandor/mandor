import { useMessages } from '@mandor/i18n';
import { shellStore } from '@mandor/shell';
import type { Environment, Variable } from '@mandor/schema';
import type { VariableScope } from '@mandor/vars';
import type { ReactNode } from 'react';

import type { HoverGrace } from '../../hooks/useHoverGrace.js';
import { openManagedEnvironments } from '../../managed-environments.js';
import { TokenPopover } from './TokenPopover.js';
import { VariablePopoverBody } from './VariablePopoverBody.js';

type VariablePopoverProps = {
    environment: Environment | undefined;
    hover: HoverGrace;
    onVariablesChange: (variables: readonly Variable[]) => void;
    /** What the field resolves against: the popover says which level gives the value. */
    scope: VariableScope;
    /** The panel was left from the keyboard: the field takes the focus back. */
    onLeave?: (() => void) | undefined;
};

/**
 * The popover of one variable: it reads and edits the variable in place, and offers the
 * declaration it is missing right there. The way into every variable of the workspace is
 * its own.
 */
export function VariablePopover({
    environment,
    hover,
    onLeave,
    onVariablesChange,
    scope,
}: VariablePopoverProps): ReactNode {
    const messages = useMessages('environment');
    const { token } = hover;

    if (token === null) {
        return null;
    }

    return (
        <TokenPopover
            hover={hover}
            key={token.name}
            label={messages('popover', { name: `{{${token.name}}}` })}
            onLeave={onLeave}
        >
            <VariablePopoverBody
                environment={environment}
                name={token.name}
                onSeeAll={() => {
                    const workspaceId = shellStore.getState().activeWorkspaceId;

                    if (workspaceId !== null) {
                        openManagedEnvironments(workspaceId, environment?.id ?? null);
                    }

                    hover.close();
                }}
                onVariablesChange={onVariablesChange}
                scope={scope}
            />
        </TokenPopover>
    );
}
