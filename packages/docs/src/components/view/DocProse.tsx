import { useDocLinks } from '../../hooks/useDocLinks.js';
import { DocView } from './DocView.js';

type DocProseProps = {
    value: string;
};

/** A passage of markdown read inside a sheet, its links followed as those of a doc. */
export function DocProse({ value }: DocProseProps) {
    const openResource = useDocLinks();

    return <DocView layout="sheet" onOpenResource={openResource} value={value} />;
}
