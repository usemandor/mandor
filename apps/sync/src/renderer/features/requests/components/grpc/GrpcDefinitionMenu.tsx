import { useMessages } from '@mandor/i18n';
import type { GrpcBlock, GrpcDefinitionEntry } from '@mandor/schema';
import { MenuItem, MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger } from '@mandor/ui';

import { GrpcDefinitionActions } from './GrpcDefinitionActions.js';
import { GrpcDefinitionAdd } from './GrpcDefinitionAdd.js';

type GrpcDefinitionMenuProps = {
    /** The definition the request reads; with none, it asks its server. */
    definition: string | undefined;
    definitions: readonly GrpcDefinitionEntry[];
    workspaceId: string;
    onAsk: (asked: 'delete' | 'rename') => void;
    onAskServer: () => void;
    onChoose: (changes: Partial<GrpcBlock>) => void;
};

/**
 * Where the contract of a request comes from: its server, or a definition of the workspace, made
 * of .proto files. The one read is read again, renamed or deleted from here.
 */
export function GrpcDefinitionMenu({
    definition,
    definitions,
    onAsk,
    onAskServer,
    onChoose,
    workspaceId,
}: GrpcDefinitionMenuProps) {
    const labels = useMessages('grpc');
    const chosen = definitions.find((entry) => entry.id === definition);
    const name =
        definition === undefined
            ? labels('fromServer')
            : (chosen?.name ?? labels('definitionMissing'));

    return (
        <MenuSub>
            <MenuSubTrigger>
                <span className="min-w-0 truncate">{labels('definitionNamed', { name })}</span>
            </MenuSubTrigger>
            <MenuSubContent>
                <MenuItem
                    checked={definition === undefined}
                    onSelect={() => {
                        onChoose({ definition: undefined });
                    }}
                >
                    {labels('fromServer')}
                </MenuItem>
                {definitions.map((entry) => (
                    <MenuItem
                        checked={entry.id === definition}
                        key={entry.id}
                        onSelect={() => {
                            onChoose({ definition: entry.id });
                        }}
                    >
                        <span className="max-w-menu-name truncate">{entry.name}</span>
                    </MenuItem>
                ))}
                <MenuSeparator />
                <GrpcDefinitionAdd
                    onAdded={(id) => {
                        onChoose({ definition: id });
                    }}
                    workspaceId={workspaceId}
                />
                <MenuSeparator />
                <GrpcDefinitionActions
                    chosen={chosen}
                    onAsk={onAsk}
                    onAskServer={onAskServer}
                    server={definition === undefined}
                    workspaceId={workspaceId}
                />
            </MenuSubContent>
        </MenuSub>
    );
}
