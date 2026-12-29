import { useMessages } from '@mandor/i18n';
import { FolderIcon } from '@mandor/icons';
import { MenuItem, MenuSeparator } from '@mandor/ui';

type AddFolderItemProps = { onSelect: () => void };

/** The last line of every add menu: a folder, set apart from what the folder would hold. */
export function AddFolderItem({ onSelect }: AddFolderItemProps) {
    const messages = useMessages('shell');

    return (
        <>
            <MenuSeparator />
            <MenuItem onSelect={onSelect}>
                <FolderIcon />
                {messages('folder')}
            </MenuItem>
        </>
    );
}
