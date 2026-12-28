import { CloseIcon, ConnectIcon, DeleteIcon, HistoryIcon, RenameIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { Origin } from '@mandor/schema';
import { openChanges } from '@mandor/shell';
import { IconButton, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@mandor/ui';

type OriginRowMenuProps = {
    origin: Origin;
    onRename: () => void;
    onCheck: () => void;
    onEmpty: () => void;
    onRemove: () => void;
};

/**
 * What one origin offers besides being opened. Everything to a remote origin, and to `Local` only
 * what its floor allows: no rename, no check, no removal. What takes things away stands apart.
 */
export function OriginRowMenu({
    origin,
    onRename,
    onCheck,
    onEmpty,
    onRemove,
}: OriginRowMenuProps) {
    const messages = useMessages('origins');
    const remote = origin.kind !== 'local';

    return (
        <Menu>
            <MenuTrigger>
                <IconButton icon="more-horizontal" label={messages('rowOptions')} size="sm" />
            </MenuTrigger>
            <MenuContent>
                <MenuItem
                    onSelect={() => {
                        openChanges(origin.id);
                    }}
                >
                    <HistoryIcon />
                    {messages('changes')}
                </MenuItem>
                <MenuSeparator />
                <RenameItem onSelect={onRename} remote={remote} />
                <CheckItem onSelect={onCheck} remote={remote} />
                <PartingLine shown={remote} />
                <MenuItem onSelect={onEmpty}>
                    <DeleteIcon />
                    {messages('empty')}
                </MenuItem>
                <RemoveItem onSelect={onRemove} remote={remote} />
            </MenuContent>
        </Menu>
    );
}

/** Only where something stands above it: `Local` has nothing but emptying. */
function PartingLine({ shown }: { shown: boolean }) {
    if (!shown) {
        return null;
    }

    return <MenuSeparator />;
}

type RemoteItemProps = { onSelect: () => void; remote: boolean };

function RenameItem({ onSelect, remote }: RemoteItemProps) {
    const messages = useMessages('origins');

    if (!remote) {
        return null;
    }

    return (
        <MenuItem onSelect={onSelect}>
            <RenameIcon />
            {messages('rename')}
        </MenuItem>
    );
}

function CheckItem({ onSelect, remote }: RemoteItemProps) {
    const messages = useMessages('origins');

    if (!remote) {
        return null;
    }

    return (
        <MenuItem onSelect={onSelect}>
            <ConnectIcon />
            {messages('check')}
        </MenuItem>
    );
}

function RemoveItem({ onSelect, remote }: RemoteItemProps) {
    const messages = useMessages('origins');

    if (!remote) {
        return null;
    }

    return (
        <MenuItem onSelect={onSelect}>
            <CloseIcon />
            {messages('remove')}
        </MenuItem>
    );
}
