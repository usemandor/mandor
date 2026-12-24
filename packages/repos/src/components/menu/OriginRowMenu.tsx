import { CloseIcon, ConnectIcon, DeleteIcon, RenameIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { Origin } from '@mandor/schema';
import { IconButton, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@mandor/ui';

import { originDisplayOf } from '../../lib/origin-display.js';

type OriginRowMenuProps = {
    origin: Origin;
    /** The open origin has nothing to open. */
    active: boolean;
    onOpen: () => void;
    onRename: () => void;
    onCheck: () => void;
    onEmpty: () => void;
    onRemove: () => void;
};

/**
 * What one origin of the table offers. The list is the spec's table of actions: everything to a
 * remote origin, and to `Local` only what its floor allows — no rename, no check, no removal.
 * The way into an origin that is not open leads, and what takes things away stands apart.
 */
export function OriginRowMenu({
    origin,
    active,
    onOpen,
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
                <OpenItem active={active} onSelect={onOpen} origin={origin} />
                <RenameItem onSelect={onRename} remote={remote} />
                <CheckItem onSelect={onCheck} remote={remote} />
                <PartingLine shown={remote || !active} />
                <MenuItem onSelect={onEmpty}>
                    <DeleteIcon />
                    {messages('empty')}
                </MenuItem>
                <RemoveItem onSelect={onRemove} remote={remote} />
            </MenuContent>
        </Menu>
    );
}

type OpenItemProps = { active: boolean; onSelect: () => void; origin: Origin };

/** Opens the origin, under its own glyph. */
function OpenItem({ active, onSelect, origin }: OpenItemProps) {
    const messages = useMessages('origins');
    const display = originDisplayOf(origin);
    const Glyph = display.component;

    if (active) {
        return null;
    }

    return (
        <MenuItem onSelect={onSelect}>
            <span
                aria-hidden="true"
                className="flex shrink-0 items-center"
                data-host={display.host}
            >
                <Glyph />
            </span>
            {messages('open')}
        </MenuItem>
    );
}

/** Only where something stands above it: the open `Local` has nothing but emptying. */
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
