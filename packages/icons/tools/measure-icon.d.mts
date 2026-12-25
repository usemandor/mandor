import type { NormalizedIconPath } from './normalize-icon-svg.mjs';

export type IconMeasure = {
    box: [number, number, number, number];
    offGrid: { axis: 'x' | 'y'; at: number }[];
    flatCaps: [number, number][];
    strokeWidth: number;
};

export function measureIcon(paths: NormalizedIconPath[]): IconMeasure;
