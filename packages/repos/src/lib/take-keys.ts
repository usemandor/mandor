import type { ClashSide, SideDeed } from './flat-row.js';

/** The words of the button that takes a side: what it shows and what it is called aloud. */
export function takeKeys(side: ClashSide, deed: SideDeed, whole: boolean, unnamed: boolean) {
    if (deed === 'deleted') {
        return ['deleteIt', 'deleteItIn'] as const;
    }

    if (whole) {
        return ['keepIt', 'keepItIn'] as const;
    }

    if (side === 'ours') {
        return ['useMine', 'useMineIn'] as const;
    }

    return unnamed
        ? (['useTheirsUnnamed', 'useTheirsUnnamedIn'] as const)
        : (['useTheirs', 'useTheirsIn'] as const);
}
