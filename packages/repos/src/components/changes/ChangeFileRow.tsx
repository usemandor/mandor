import { useMessages } from '@mandor/i18n';
import { Icon, type IconName } from '@mandor/icons';
import type { ChangeFile } from '@mandor/ipc';
import { ListRow, MethodMark, RowLabel } from '@mandor/ui';

import { changesPageStore } from '../../lib/changes-page-store.js';
import { ChangeMark } from './ChangeMark.js';

/** What stands for a file with no method: the glyph its kind wears in the sidebar. */
const KINDS: Readonly<Record<ChangeFile['kind'], IconName>> = {
    workspace: 'folder',
    collection: 'collection',
    folder: 'folder',
    docFolder: 'folder',
    model: 'model',
    modelFolder: 'folder',
    response: 'arrow-inbound',
    request: 'collection',
    connection: 'connection',
    environment: 'environment',
    doc: 'markdown',
    globals: 'globe',
    schema: 'graphql',
    definition: 'transport-grpc',
    order: 'collection',
    file: 'file',
};

type ChangeFileRowProps = { file: ChangeFile; at: number; selected: boolean };

/** One changed file: what it is, its name and what was done to it. */
export function ChangeFileRow({ file, at, selected }: ChangeFileRowProps) {
    const messages = useMessages('changes');

    return (
        <ListRow
            onSelect={() => {
                changesPageStore.getState().selectFile(at);
            }}
            selected={selected}
        >
            <FileKind kind={file.kind} method={file.method} />
            <RowLabel>{file.name === '' ? messages('unnamed') : file.name}</RowLabel>
            <ChangeMark mark={file.mark} />
        </ListRow>
    );
}

function FileKind({ kind, method }: Pick<ChangeFile, 'kind' | 'method'>) {
    if (method === undefined) {
        return <Icon name={KINDS[kind]} size="sm" />;
    }

    return <MethodMark compact method={method} />;
}
