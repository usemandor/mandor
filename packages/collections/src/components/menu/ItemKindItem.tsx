import { useTranslator } from '@mandor/i18n';
import { MenuItem } from '@mandor/ui';

import { useItemLeaf } from '../../hooks/useItemLeaf.js';

type ItemKindItemProps = {
    kind: string;
    /** Told the word of the kind, which is what the new one is called. */
    onSelect: (name: string) => void;
};

/** The line of a menu that makes one item of a kind: its glyph in its hue, and its word. */
export function ItemKindItem({ kind, onSelect }: ItemKindItemProps) {
    const translate = useTranslator();
    const leaf = useItemLeaf(kind);

    if (leaf === undefined) {
        return null;
    }

    const Glyph = leaf.component;
    const name = translate(leaf.newLabel);

    return (
        <MenuItem
            onSelect={() => {
                onSelect(name);
            }}
        >
            <span
                className="inline-flex shrink-0"
                data-part="item-kind-glyph"
                data-transport={leaf.transport}
            >
                <Glyph />
            </span>
            {name}
        </MenuItem>
    );
}
