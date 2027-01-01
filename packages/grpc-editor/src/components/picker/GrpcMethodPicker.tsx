import { useMessages } from '@mandor/i18n';
import { ChevronDownIcon, WarningIcon } from '@mandor/icons';
import { Button, Menu, MenuContent, MenuTrigger } from '@mandor/ui';
import { useLayoutEffect, useRef, useState } from 'react';

import type { GrpcContractAsk } from '../../hooks/useGrpcContract.js';
import { useGrpcDefinitions } from '../../hooks/useGrpcDefinitions.js';
import { shortNameOf, wholeNameOf } from '../../lib/grpc-method-said.js';
import { grpcMethodIn } from '../../lib/grpc-methods.js';
import type { GrpcPick } from '../../lib/grpc-pick.js';
import { GrpcDefinitionDelete } from '../definition/GrpcDefinitionDelete.js';
import { GrpcDefinitionName } from '../definition/GrpcDefinitionName.js';
import { GrpcMethodMenu } from './GrpcMethodMenu.js';

type GrpcMethodPickerProps = {
    block: GrpcPick;
    contract: GrpcContractAsk;
    workspaceId: string;
    /** What changed, and only that: the owner decides how and when it is written. */
    onChange: (changes: Partial<GrpcPick>) => void;
};

/** What is asked about the definition in use, over the bar. */
type Asked = 'delete' | 'rename' | null;

/**
 * The method a call goes to: a button that says it, and a menu with the methods of the contract
 * by service, searched by typing, and where the contract comes from. A method the contract no
 * longer has is kept as written and told with a mark: nothing is blocked.
 */
export function GrpcMethodPicker({
    block,
    contract,
    onChange,
    workspaceId,
}: GrpcMethodPickerProps) {
    const labels = useMessages('grpc');
    const definitions = useGrpcDefinitions(workspaceId);
    const [asked, setAsked] = useState<Asked>(null);
    const { definition, method } = block;
    const chosen = definitions.find((entry) => entry.id === definition);
    const renaming = asked === 'rename';
    const deleting = asked === 'delete';
    const gone =
        method !== '' &&
        contract.facts.contract !== null &&
        grpcMethodIn(contract.facts.contract, method) === undefined;

    // Adding and deleting a definition answer late: what they choose goes over the block as it is
    // by then, never over the one whose menu was opened.
    const latest = useRef(onChange);

    useLayoutEffect(() => {
        latest.current = onChange;
    });

    function choose(changes: Partial<GrpcPick>): void {
        latest.current(changes);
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
                        block={block}
                        contract={contract}
                        definitions={definitions}
                        onAsk={setAsked}
                        onChoose={choose}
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
