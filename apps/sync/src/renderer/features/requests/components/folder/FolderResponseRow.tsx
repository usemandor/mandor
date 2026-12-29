import { useMessages } from '@mandor/i18n';
import { DeleteIcon, DuplicateIcon, RenameIcon } from '@mandor/icons';
import type { ResponseExample } from '@mandor/schema';
import {
    cn,
    IconButton,
    InlineNameInput,
    ListRow,
    Menu,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
    RowActions,
    RowLabel,
} from '@mandor/ui';
import { namedRefsIn } from '@mandor/validate';

import { exampleTone } from '../../lib/example-tone.js';
import { useFolderResponsesView } from './folder-responses-context.js';

type FolderResponseRowProps = {
    /** The key of the answer among those of its group. */
    id: string;
    response: ResponseExample;
};

/** One answer of the group: its code, its name and the model its shape calls. */
export function FolderResponseRow({ id, response }: FolderResponseRowProps) {
    const { select, selected } = useFolderResponsesView();
    const model = namedRefsIn(response.schema ?? '')[0];

    return (
        <ListRow
            className="mx-gap-tight rounded-md px-pad-control"
            onSelect={() => {
                select(id);
            }}
            selected={selected === id}
        >
            <span
                className={cn(
                    'w-12 shrink-0 text-xs font-semibold tabular-nums',
                    exampleTone(response.status),
                )}
            >
                {response.status}
            </span>
            <ResponseName id={id} name={response.name} />
            <ResponseModel name={model} />
            <RowActions>
                <ResponseMenu id={id} />
            </RowActions>
        </ListRow>
    );
}

function ResponseName({ id, name }: { id: string; name: string }) {
    const messages = useMessages('requests');
    const { rename, renaming, startRenaming } = useFolderResponsesView();

    if (renaming !== id) {
        return <RowLabel>{name}</RowLabel>;
    }

    return (
        <InlineNameInput
            label={messages('folderResponseNameField')}
            onCancel={() => {
                startRenaming(null);
            }}
            onCommit={(typed) => {
                startRenaming(null);
                rename(id, typed);

                return true;
            }}
            value={name}
        />
    );
}

function ResponseModel({ name }: { name: string | undefined }) {
    if (name === undefined) {
        return null;
    }

    return <span className="ms-auto min-w-0 truncate text-xs text-text-secondary">{name}</span>;
}

function ResponseMenu({ id }: { id: string }) {
    const messages = useMessages('requests');
    const { duplicate, remove, startRenaming } = useFolderResponsesView();

    return (
        <Menu>
            <MenuTrigger>
                <IconButton
                    icon="more-horizontal"
                    label={messages('folderResponseOptions')}
                    size="sm"
                />
            </MenuTrigger>
            <MenuContent>
                <MenuItem
                    onSelect={() => {
                        startRenaming(id);
                    }}
                >
                    <RenameIcon />
                    {messages('folderResponseRename')}
                </MenuItem>
                <MenuItem
                    onSelect={() => {
                        duplicate(id);
                    }}
                >
                    <DuplicateIcon />
                    {messages('folderResponseDuplicate')}
                </MenuItem>
                <MenuSeparator />
                <MenuItem
                    onSelect={() => {
                        remove(id);
                    }}
                >
                    <DeleteIcon />
                    {messages('folderResponseRemove')}
                </MenuItem>
            </MenuContent>
        </Menu>
    );
}
