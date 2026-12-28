import type { ChangeFile, ChangeTitle } from '@mandor/ipc';

/** Whether going back brings something back or takes what was written out. */
export type Way = 'restore' | 'revert';

const WAYS: Readonly<Record<ChangeTitle['verb'], Way>> = {
    create: 'revert',
    edit: 'revert',
    delete: 'restore',
    move: 'revert',
    mixed: 'revert',
    rename: 'revert',
    empty: 'restore',
};

export function wayOfChange({ verb }: ChangeTitle): Way {
    return WAYS[verb];
}

const FILE_WAYS: Readonly<Record<ChangeFile['mark'], Way>> = {
    added: 'revert',
    modified: 'revert',
    deleted: 'restore',
    moved: 'revert',
};

export function wayOfFile({ mark }: ChangeFile): Way {
    return FILE_WAYS[mark];
}
