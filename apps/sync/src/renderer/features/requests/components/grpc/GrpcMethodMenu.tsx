import { useMessages } from '@mandor/i18n';
import type { GrpcDefinitionEntry, GrpcBlock, SendableOf } from '@mandor/schema';
import { MenuFilter, MenuSeparator } from '@mandor/ui';
import { useEffect, useEffectEvent, useState } from 'react';

import type { GrpcContractAsk } from '../../hooks/useGrpcContract.js';
import { GrpcDefinitionMenu } from './GrpcDefinitionMenu.js';
import { GrpcMethodList } from './GrpcMethodList.js';
import { GrpcMethodStatus } from './GrpcMethodStatus.js';

type GrpcMethodMenuProps = {
    contract: GrpcContractAsk;
    definitions: readonly GrpcDefinitionEntry[];
    request: SendableOf<'grpc'>;
    workspaceId: string;
    onAsk: (asked: 'delete' | 'rename') => void;
    onChoose: (changes: Partial<GrpcBlock>) => void;
};

/**
 * What the menu of the method holds. It is drawn only while the menu is open, which is when a
 * contract not read yet is asked for: a server is never asked behind the back of the person.
 */
export function GrpcMethodMenu({
    contract,
    definitions,
    onAsk,
    onChoose,
    request,
    workspaceId,
}: GrpcMethodMenuProps) {
    const labels = useMessages('grpc');
    const [typed, setTyped] = useState('');
    const { ask, facts } = contract;

    const askUnread = useEffectEvent(() => {
        if (facts.contract === null && !facts.loading) {
            ask();
        }
    });

    // Once per opening: a read that failed is tried again by opening the menu again.
    useEffect(() => {
        askUnread();
    }, []);

    return (
        <div className="w-96" data-part="grpc-method-menu">
            <MenuFilter label={labels('searchMethods')} onValueChange={setTyped} value={typed} />
            <GrpcMethodStatus facts={facts} method={request.grpc.method} />
            <GrpcMethodList
                block={request.grpc}
                contract={facts.contract}
                onChoose={onChoose}
                query={typed}
            />
            <MenuSeparator />
            <GrpcDefinitionMenu
                definition={request.grpc.definition}
                definitions={definitions}
                onAsk={onAsk}
                onAskServer={ask}
                onChoose={onChoose}
                workspaceId={workspaceId}
            />
        </div>
    );
}
