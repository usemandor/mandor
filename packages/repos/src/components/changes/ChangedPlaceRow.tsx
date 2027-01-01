import { useMessages } from '@mandor/i18n';
import type { IconName } from '@mandor/icons';

import type { ChangedArea, ChangedEntry } from '../../lib/changed-entries.js';
import { PlaceRow } from '../list/PlaceRow.js';

type AreaLook = {
    icon: IconName;
    /** What the place is called; none for a collection, which has a name of its own. */
    label?:
        | 'group.connections'
        | 'group.definitions'
        | 'group.docs'
        | 'group.environments'
        | 'group.globals'
        | 'group.models'
        | 'group.schemas'
        | 'group.workspace';
};

const AREAS: Readonly<Record<ChangedArea, AreaLook>> = {
    collections: { icon: 'collection' },
    connections: { icon: 'connection', label: 'group.connections' },
    docs: { icon: 'doc', label: 'group.docs' },
    environments: { icon: 'environment', label: 'group.environments' },
    globals: { icon: 'globe', label: 'group.globals' },
    models: { icon: 'model', label: 'group.models' },
    schemas: { icon: 'graphql', label: 'group.schemas' },
    definitions: { icon: 'transport-grpc', label: 'group.definitions' },
    workspace: { icon: 'folder', label: 'group.workspace' },
};

type ChangedPlaceRowProps = { entry: Extract<ChangedEntry, { kind: 'place' }> };

/** The place of the changed files under it, said as a clash says its own. */
export function ChangedPlaceRow({ entry }: ChangedPlaceRowProps) {
    const messages = useMessages('conflicts');
    const { icon, label } = AREAS[entry.area];
    const where = label === undefined ? entry.collection : messages(label);

    return (
        <PlaceRow
            icon={icon}
            place={[entry.workspace, where].filter((each) => each !== '').join(', ')}
        />
    );
}
