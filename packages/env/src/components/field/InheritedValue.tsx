import { useMessages } from '@mandor/i18n';
import type { Environment } from '@mandor/schema';
import { useShellStore } from '@mandor/shell';
import { Input } from '@mandor/ui';
import type { VariableTrace as Trace } from '@mandor/vars';

import { DropScriptValueButton } from '../commands/DropScriptValueButton.js';
import { VariableTrace } from './VariableTrace.js';

type InheritedValueProps = {
    environment: Environment | undefined;
    name: string;
    trace: Trace;
};

/**
 * The value some level other than the environment gives, read here and written where it lives. One
 * a script set is in no list a person can open, so its way out is right beside it.
 */
export function InheritedValue({ environment, name, trace }: InheritedValueProps) {
    const messages = useMessages('environment');

    return (
        <div className="flex flex-col gap-gap-control" data-part="inherited-value">
            <div className="flex items-center gap-gap-tight">
                <Input
                    className="min-w-0 flex-1"
                    disabled
                    label={messages('variableValue')}
                    onValueChange={() => undefined}
                    value={trace.winner.value}
                />
                <ScriptValueWayBack environment={environment} name={name} trace={trace} />
            </div>
            <VariableTrace environment={environment} trace={trace} />
        </div>
    );
}

/** Lets go of what a script set, when it is a script that gives the value; other levels stand. */
function ScriptValueWayBack({ environment, name, trace }: InheritedValueProps) {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);

    if (trace.winner.level !== 'script' || workspaceId === null) {
        return null;
    }

    return (
        <DropScriptValueButton
            name={name}
            place={{ workspaceId, environmentId: environment?.id ?? null }}
        />
    );
}
