import { SearchInput } from '../input/SearchInput.js';

type PageFilterProps = {
    label: string;
    value: string;
    onValueChange: (value: string) => void;
};

/** The field that narrows the entries of a page as it is typed; Escape empties it. */
export function PageFilter({ label, value, onValueChange }: PageFilterProps) {
    return (
        <div className="flex min-w-0 flex-1 items-center" data-part="page-filter">
            <SearchInput
                className="h-control w-full max-w-75 @max-page-narrow:max-w-none"
                label={label}
                onKeyDown={(event) => {
                    if (event.key !== 'Escape') {
                        return;
                    }

                    // The line keeps its own text while it holds the focus: it is emptied here.
                    event.preventDefault();
                    event.currentTarget.textContent = '';
                    onValueChange('');
                }}
                onValueChange={onValueChange}
                placeholder={label}
                value={value}
            />
        </div>
    );
}
