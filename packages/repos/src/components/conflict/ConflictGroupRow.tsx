import { useMessages } from '@mandor/i18n';
import type { IconName } from '@mandor/icons';

import type { ConflictGroupArea } from '../../lib/file-entries.js';
import { PlaceRow } from '../list/PlaceRow.js';

type ConflictGroupRowProps = {
    area: ConflictGroupArea;
    collection: string;
    workspace: string;
};

type GroupLook = {
    icon: IconName;
    /** What the place is called; none for a collection, which has a name of its own. */
    label?:
        | 'group.connections'
        | 'group.definitions'
        | 'group.docs'
        | 'group.environments'
        | 'group.globals'
        | 'group.models'
        | 'group.origin'
        | 'group.schemas'
        | 'group.workspace';
};

const GROUPS: Readonly<Record<ConflictGroupArea, GroupLook>> = {
    collections: { icon: 'collection' },
    connection: { icon: 'connection', label: 'group.connections' },
    doc: { icon: 'doc', label: 'group.docs' },
    environment: { icon: 'environment', label: 'group.environments' },
    globals: { icon: 'globe', label: 'group.globals' },
    model: { icon: 'model', label: 'group.models' },
    'graphql-schema': { icon: 'graphql', label: 'group.schemas' },
    'grpc-definition': { icon: 'transport-grpc', label: 'group.definitions' },
    origins: { icon: 'cloud', label: 'group.origin' },
    repo: { icon: 'cloud', label: 'group.origin' },
    workspace: { icon: 'folder', label: 'group.workspace' },
};

/** Where the files under it sit: the workspace, and the collection or the kind of thing. */
export function ConflictGroupRow({ area, collection, workspace }: ConflictGroupRowProps) {
    const messages = useMessages('conflicts');
    const { icon, label } = GROUPS[area];
    const place = label === undefined ? collection : messages(label);

    return (
        <PlaceRow icon={icon} place={[workspace, place].filter((each) => each !== '').join(', ')} />
    );
}
