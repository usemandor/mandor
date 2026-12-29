import { useEffect, useRef } from 'react';

import { SearchInput } from '../input/SearchInput.js';
import { keepTyped } from './menu-filter-keys.js';

type MenuFilterProps = {
    label: string;
    onValueChange: (value: string) => void;
    value: string;
};

/** The field that narrows the lines of a long menu as one types. */
export function MenuFilter({ label, onValueChange, value }: MenuFilterProps) {
    const field = useRef<HTMLSpanElement>(null);

    // Takes the focus as it shows: who opened a long list types before reading it.
    useEffect(() => {
        field.current?.focus();
    }, []);

    return (
        <div className="flex items-center p-1" data-part="menu-filter">
            <SearchInput
                editableRef={field}
                label={label}
                onKeyDown={keepTyped}
                onValueChange={onValueChange}
                placeholder={label}
                value={value}
            />
        </div>
    );
}
