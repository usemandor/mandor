import { Tooltip } from '@mandor/ui';

type SheetNameProps = {
    name: string;
};

/** The name of the item, whole in its tooltip when the column cuts it. */
export function SheetName({ name }: SheetNameProps) {
    return (
        <Tooltip content={name} whenCut>
            <h2 className="truncate text-xl font-semibold text-text-primary" data-part="sheet-name">
                {name}
            </h2>
        </Tooltip>
    );
}
