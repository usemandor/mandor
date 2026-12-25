import { createContext, useContext } from 'react';

/** What a `Field` hands the control it wraps: its id and its message. */
export type FieldWiring = {
    describedBy: string | undefined;
    id: string | undefined;
};

/** The wiring a control holds of its own, which wins over the field it stands in. */
export type FieldHanded = {
    id?: string | undefined;
    invalid?: boolean | undefined;
};

const FieldWiringContext = createContext<FieldWiring | undefined>(undefined);

export const FieldWiringProvider = FieldWiringContext.Provider;

/**
 * The wiring a control runs with: what the surrounding `Field` asks for, with whatever the
 * control was handed directly winning over it. Outside a `Field` the handed values stand alone.
 */
export function useFieldWiring(handed: FieldHanded): FieldWiring & { invalid: boolean } {
    const field = useContext(FieldWiringContext);

    return {
        describedBy: field?.describedBy,
        id: handed.id ?? field?.id,
        invalid: handed.invalid ?? false,
    };
}
