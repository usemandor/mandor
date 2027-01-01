import { useMessages } from '@mandor/i18n';
import { ChevronDownIcon, WarningIcon } from '@mandor/icons';
import type { GrpcBlock, SendableOf } from '@mandor/schema';
import { Button, Menu, MenuContent, MenuTrigger } from '@mandor/ui';
import { useLayoutEffect, useRef, useState } from 'react';

import { useGrpcContract } from '../../hooks/useGrpcContract.js';
import { useGrpcDefinitions } from '../../hooks/useGrpcDefinitions.js';
import { shortNameOf, wholeNameOf } from '../../lib/grpc-method-said.js';
import { grpcMethodIn } from '../../lib/grpc-methods.js';
import { requestPartsOf } from '../../lib/request-parts.js';
import { GrpcDefinitionDelete } from './GrpcDefinitionDelete.js';
import { GrpcDefinitionName } from './GrpcDefinitionName.js';
import { GrpcMethodMenu } from './GrpcMethodMenu.js';

export type GrpcMethodPickerProps = {
    request: SendableOf<'grpc'>;
    resource: string;
    /** What changed in the gRPC block, whole: the owner decides how and when it is written. */
    onChange: (changes: { grpc: GrpcBlock }) => void;
};

/** What is asked about the definition the request reads, over the bar. */
type Asked = 'delete' | 'rename' | null;

/**
 * The method a gRPC request calls: a button in the bar that says it, and a menu with the methods
 * of the contract by service, searched by typing, and where the contract comes from. A method the
 * contract no longer has is kept as written and told with a mark: nothing is blocked.
 */
export function GrpcMethodPicker({ onChange, request, resource }: GrpcMethodPickerProps) {
    const labels = useMessages('grpc');
    const workspaceId = requestPartsOf(resource)?.workspaceId ?? '';
    const contract = useGrpcContract(resource, request);
    const definitions = useGrpcDefinitions(workspaceId);
    const [asked, setAsked] = useState<Asked>(null);
    const { definition, method } = request.grpc;
    const chosen = definitions.find((entry) => entry.id === definition);
    const renaming = asked === 'rename';
    const deleting = asked === 'delete';
    const gone =
        method !== '' &&
        contract.facts.contract !== null &&
        grpcMethodIn(contract.facts.contract, method) === undefined;

    // Adding and deleting a definition answer late: what they choose goes over the request as it
    // is by then, never over the one whose menu was opened.
    const latest = useRef({ onChange, request });

    useLayoutEffect(() => {
        latest.current = { onChange, request };
    });

    function choose(changes: Partial<GrpcBlock>): void {
        const now = latest.current;

        now.onChange({ grpc: { ...now.request.grpc, ...changes } });
    }

    function done(): void {
        setAsked(null);
    }

    return (
        <div className="flex shrink-0 items-center" data-part="grpc-method">
            <GrpcDefinitionName
                chosen={renaming ? chosen : undefined}
                onDone={done}
                workspaceId={workspaceId}
            />
            <Menu checkable>
                <MenuTrigger tooltip={wholeNameOf(method)}>
                    <Button
                        className="h-field max-w-menu-name rounded-e-none border-0 px-pad-control font-semibold"
                        variant="ghost"
                    >
                        <GoneMark gone={gone} label={labels('methodGone', { method })} />
                        <span className="min-w-0 truncate">
                            {shortNameOf(method, labels('chooseMethod'))}
                        </span>
                        <ChevronDownIcon size="sm" />
                    </Button>
                </MenuTrigger>
                <MenuContent fitTrigger="start">
                    <GrpcMethodMenu
                        contract={contract}
                        definitions={definitions}
                        onAsk={setAsked}
                        onChoose={choose}
                        request={request}
                        workspaceId={workspaceId}
                    />
                </MenuContent>
            </Menu>
            <GrpcDefinitionDelete
                chosen={deleting ? chosen : undefined}
                onDeleted={() => {
                    choose({ definition: undefined });
                }}
                onDone={done}
                workspaceId={workspaceId}
            />
        </div>
    );
}

/** A mark beside a method the contract does not have: gray, it blocks nothing. */

function GoneMark({ gone, label }: { gone: boolean; label: string }) {
    if (!gone) {
        return null;
    }

    return (
        <span className="flex shrink-0 items-center text-text-secondary">
            <WarningIcon size="sm" />
            <span className="sr-only">{label}</span>
        </span>
    );
}
