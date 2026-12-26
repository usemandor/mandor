import { DocProse } from '@mandor/docs';

type SheetLeadProps = {
    text: string;
};

/** The first paragraph of the description, under the name; two lines at most. */
export function SheetLead({ text }: SheetLeadProps) {
    if (text === '') {
        return null;
    }

    return (
        <div className="shrink-0" data-part="sheet-lead">
            <DocProse value={text} />
        </div>
    );
}
