import { DocProse } from '@mandor/docs';

type SheetDescriptionProps = {
    text: string;
};

/** What the description says beyond its first paragraph. */
export function SheetDescription({ text }: SheetDescriptionProps) {
    return (
        <div className="h-full overflow-auto" data-part="sheet-description">
            <DocProse value={text} />
        </div>
    );
}
