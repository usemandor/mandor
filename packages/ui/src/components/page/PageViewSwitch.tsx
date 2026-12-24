import { IconButton } from '../button/IconButton.js';
import type { PageShape } from './page-shape.js';

/** What the button offers from each shape: the glyph and the shape it leads to. */
const OTHER = {
    list: { icon: 'view-grid', shape: 'grid' },
    grid: { icon: 'view-list', shape: 'list' },
} as const;

type PageViewSwitchProps = {
    shape: PageShape;
    /** What the button is called while the other shape is the grid, and while it is the list. */
    labels: Record<PageShape, string>;
    onShapeChange: (shape: PageShape) => void;
};

/** One button that shows only the shape the entries are not in, and puts them in it. */
export function PageViewSwitch({ shape, labels, onShapeChange }: PageViewSwitchProps) {
    const other = OTHER[shape];

    return (
        <IconButton
            icon={other.icon}
            label={labels[other.shape]}
            onClick={() => {
                onShapeChange(other.shape);
            }}
            size="md"
        />
    );
}
