import { describe, expect, it } from 'vitest';

import { contrastOf, lentColor, lentRules, rgbOf, type Rgb } from '../../src/editor/lent-tone.js';

const WHITE: Rgb = [255, 255, 255];
const DARK: Rgb = [25, 25, 25];

describe('the tone of lent text', () => {
    it('keeps 82% of a colour that stays readable that way', () => {
        expect(lentColor([0, 0, 0], WHITE)).toEqual([46, 46, 46]);
        expect(lentColor([255, 255, 255], DARK)).toEqual([214, 214, 214]);
    });

    it('keeps more of a colour that would stop reading well', () => {
        const green: Rgb = [9, 134, 88];
        const lent = lentColor(green, WHITE);

        expect(contrastOf(green, WHITE)).toBeGreaterThanOrEqual(4.5);
        expect(contrastOf(lent, WHITE)).toBeGreaterThanOrEqual(4.5);
    });

    it('tones as usual a colour that did not read well as written', () => {
        expect(lentColor([160, 161, 167], WHITE)).toEqual([177, 178, 183]);
    });

    it('reads colours written in hexadecimal or as a function, and no other', () => {
        expect(rgbOf('#0451a5')).toEqual([4, 81, 165]);
        expect(rgbOf('rgb(25, 25, 25)')).toEqual([25, 25, 25]);
        expect(rgbOf('rgba(1, 2, 3, 0.5)')).toEqual([1, 2, 3]);
        expect(rgbOf('transparent')).toBeUndefined();
    });

    it('writes a rule for each token class of the sheet of the editor', () => {
        const sheet = '.mtk1 { color: #000000; }\n.mtk2 { color: #ffffff; }\n.mtki { x: y; }';

        expect(lentRules(sheet, WHITE)).toBe(
            '.mandor-lent-toned .mtk1 { color: rgb(46, 46, 46); }\n' +
                '.mandor-lent-toned .mtk2 { color: rgb(255, 255, 255); }',
        );
    });
});
