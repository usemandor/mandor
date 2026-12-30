/** A colour by its three channels, from 0 to 255. */
export type Rgb = readonly [number, number, number];

/** How much of its own colour a lent letter keeps over the ground. */
const TONE = 0.82;
/** The contrast a letter that reads well as written has to keep when lent. */
const READABLE = 4.5;

const HEX = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/iu;
const FUNCTION = /^rgba?\((\d+), (\d+), (\d+)/u;
/** The colour of one token class, as the editor writes it in its sheet. */
const TOKEN = /\.mtk(\d+) \{ color: (#[0-9a-f]{6})/giu;

/** A colour written in hexadecimal or by its channels; nothing for any other writing. */
export function rgbOf(css: string): Rgb | undefined {
    const hex = HEX.exec(css);
    const [, red, green, blue] = hex ?? FUNCTION.exec(css) ?? [];
    const radix = hex === null ? 10 : 16;

    if (red === undefined || green === undefined || blue === undefined) {
        return undefined;
    }

    return [parseInt(red, radix), parseInt(green, radix), parseInt(blue, radix)];
}

function hexOf(color: Rgb): string {
    return `#${color.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function luminance(color: Rgb): number {
    const [red = 0, green = 0, blue = 0] = color.map((channel) => {
        const value = channel / 255;

        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });

    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The contrast of two colours, as accessibility guidelines count it. */
export function contrastOf(one: Rgb, other: Rgb): number {
    const [light = 0, dark = 0] = [luminance(one), luminance(other)].sort((a, b) => b - a);

    return (light + 0.05) / (dark + 0.05);
}

function mixed(color: Rgb, ground: Rgb, share: number): Rgb {
    function channel(at: 0 | 1 | 2): number {
        return Math.round(color[at] * share + ground[at] * (1 - share));
    }

    return [channel(0), channel(1), channel(2)];
}

/**
 * The colour a lent letter takes: quieter than written, and never under what reads well where the
 * written one does. A colour that barely does so keeps nearly all of itself.
 */
export function lentColor(color: Rgb, ground: Rgb): Rgb {
    const reads = contrastOf(color, ground) >= READABLE;
    let share = TONE;

    while (reads && share < 1 && contrastOf(mixed(color, ground, share), ground) < READABLE) {
        share = Math.min(1, share + 0.01);
    }

    return mixed(color, ground, share);
}

/** The rules that tone the letters of lent text, from the sheet the editor colours them with. */
export function lentRules(sheet: string, ground: Rgb): string {
    return [...sheet.matchAll(TOKEN)]
        .map(([, token = '', hex = '']) => {
            const color = lentColor(rgbOf(hex) ?? ground, ground);

            return `.mandor-lent-toned .mtk${token} { color: ${hexOf(color)}; }`;
        })
        .join('\n');
}
