import { useMessages } from '@mandor/i18n';
import { EmptyState, Table, TableHead, TableHeaderCell, type TableColumn } from '@mandor/ui';

import { useModelFields } from '../../hooks/useModelFields.js';
import { FieldRowLine } from './FieldRowLine.js';

const COLUMNS: readonly TableColumn[] = [
    { id: 'field', kind: 'fluid', min: 'sm', weight: 14 },
    { id: 'type', kind: 'fluid', min: 'sm', weight: 9 },
    { id: 'about', kind: 'fluid', min: 'sm', weight: 11 },
];

type ModelStructureProps = { resource: string };

/** The fields of a model as a table, each one that holds fields opened where it stands. */
export function ModelStructure({ resource }: ModelStructureProps) {
    const messages = useMessages('models');
    const { rows, readable, toggle } = useModelFields(resource);

    if (rows.length === 0) {
        return (
            <EmptyState
                description={messages(readable ? 'noFields' : 'unreadable')}
                icon="model"
                title={messages('structure')}
            />
        );
    }

    return (
        <div className="h-full min-h-0 overflow-y-auto" data-part="model-structure">
            <Table columns={COLUMNS} label={messages('structure')}>
                <TableHead>
                    <TableHeaderCell column="field">{messages('field')}</TableHeaderCell>
                    <TableHeaderCell column="type">{messages('type')}</TableHeaderCell>
                    <TableHeaderCell column="about">{messages('about')}</TableHeaderCell>
                </TableHead>
                <tbody>
                    {rows.map((row) => (
                        <FieldRowLine key={row.id} onToggle={toggle} row={row} />
                    ))}
                </tbody>
            </Table>
        </div>
    );
}
