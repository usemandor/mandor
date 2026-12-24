import type { ComponentType, CSSProperties } from 'react';

/** The steps of the scale, named after the tokens they map to: 10, 12, 14, 16, 24 and 32 px. */
export type IconSizeName = '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export const ICON_SIZE_PX = {
    '2xs': 10,
    lg: 24,
    md: 16,
    sm: 14,
    xl: 32,
    xs: 12,
} as const satisfies Record<IconSizeName, number>;

/** A generated icon component: appearance only, resolvable from a data name. */
export type IconComponent = ComponentType<IconAppearanceProps>;

/** What every icon component takes: appearance only, never geometry, weight or behavior. */
export type IconAppearanceProps = {
    size?: IconSizeName | undefined;
    color?: CSSProperties['color'] | undefined;
    className?: string | undefined;
};
