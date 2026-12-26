import { SheetName } from './SheetName.js';
import { SheetNameField } from './SheetNameField.js';

type SheetTitleProps = {
    name: string;
    resource: string;
    writing: boolean;
};

/** The name of the item, read or written. */
export function SheetTitle({ name, resource, writing }: SheetTitleProps) {
    if (writing) {
        return <SheetNameField name={name} resource={resource} />;
    }

    return <SheetName name={name} />;
}
