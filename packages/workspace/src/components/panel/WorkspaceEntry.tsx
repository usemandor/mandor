import { FolderIcon } from '@mandor/icons';
import { useLanguage, useMessages } from '@mandor/i18n';
import type { ListedWorkspace } from '@mandor/ipc';
import {
    EntryDatum,
    EntryIcon,
    EntryMenu,
    EntryName,
    EntryNote,
    EntryOpen,
    EntryText,
    InlineNameInput,
    PageEntry,
} from '@mandor/ui';

import { contentsParts } from '../../lib/contents-parts.js';
import { formatModified } from '../../lib/format-modified.js';
import { WorkspaceRowMenu } from '../menu/WorkspaceRowMenu.js';

type WorkspaceEntryProps = {
    workspace: ListedWorkspace;
    active: boolean;
    renaming: boolean;
    onOpen: () => void;
    onRenameRequest: () => void;
    /** Answers whether the name was worth asking main about; the input stays otherwise. */
    onRenameCommit: (name: string) => boolean;
    onRenameCancel: () => void;
    onDelete: () => void;
};

/**
 * One workspace of the page: its name over what it holds, when it last changed, the way into it
 * and its menu. The only writing it does is the rename, in place.
 */
export function WorkspaceEntry({
    workspace,
    active,
    renaming,
    onOpen,
    onRenameRequest,
    onRenameCommit,
    onRenameCancel,
    onDelete,
}: WorkspaceEntryProps) {
    const messages = useMessages('workspace');

    return (
        <PageEntry active={active} part="workspace-row">
            <EntryIcon tone={active ? 'accent' : 'quiet'}>
                <FolderIcon size="lg" />
            </EntryIcon>
            <EntryText>
                <WorkspaceName
                    onRenameCancel={onRenameCancel}
                    onRenameCommit={onRenameCommit}
                    renaming={renaming}
                    workspace={workspace}
                />
                <WorkspaceContents contents={workspace.contents} />
            </EntryText>
            <EntryDatum column="date">
                <WorkspaceModified when={workspace.modifiedAt} />
            </EntryDatum>
            <EntryOpen
                onOpen={onOpen}
                open={active}
                openedLabel={messages('opened')}
                openLabel={messages('open')}
            />
            <EntryMenu>
                <WorkspaceRowMenu active={active} onDelete={onDelete} onRename={onRenameRequest} />
            </EntryMenu>
        </PageEntry>
    );
}

type WorkspaceNameProps = Pick<
    WorkspaceEntryProps,
    'onRenameCancel' | 'onRenameCommit' | 'renaming' | 'workspace'
>;

function WorkspaceName({
    onRenameCancel,
    onRenameCommit,
    renaming,
    workspace,
}: WorkspaceNameProps) {
    const messages = useMessages('workspace');

    if (renaming) {
        return (
            <span className="flex min-w-0 items-center text-md font-semibold">
                <InlineNameInput
                    label={messages('nameLabel')}
                    onCancel={onRenameCancel}
                    onCommit={onRenameCommit}
                    value={workspace.name}
                />
            </span>
        );
    }

    return <EntryName>{workspace.name}</EntryName>;
}

/** What it holds in one line; a workspace that could not be counted says nothing. */
function WorkspaceContents({ contents }: Pick<ListedWorkspace, 'contents'>) {
    const messages = useMessages('workspace');
    const language = useLanguage();

    if (contents === null) {
        return null;
    }

    const parts = contentsParts(contents).map(({ key, count }) => messages(key, { count }));

    if (parts.length === 0) {
        return <EntryNote>{messages('contentsEmpty')}</EntryNote>;
    }

    return <EntryNote>{new Intl.ListFormat(language).format(parts)}</EntryNote>;
}

function WorkspaceModified({ when }: { when: string | null }) {
    const messages = useMessages('workspace');
    const language = useLanguage();

    if (when === null) {
        return null;
    }

    const { key, date } = formatModified(when, language);

    return <span className="truncate">{messages(key, { date })}</span>;
}
