import { describe, expectTypeOf, it } from 'vitest';

import type {
    ChoicePreference,
    FontPreference,
    PreferenceDefinition,
} from '../../src/preference/preference-definition.js';
import type { PreferenceScope } from '../../src/preference/preference-scope.js';

describe('the shape of a preference definition', () => {
    it('is a choice from a list or a font picked by name', () => {
        expectTypeOf<PreferenceDefinition>().toEqualTypeOf<ChoicePreference | FontPreference>();
    });

    it('takes a choice as a select or a switch, its options read by name or as an amount', () => {
        expectTypeOf<ChoicePreference['type']>().toEqualTypeOf<'select' | 'switch'>();
        expectTypeOf<ChoicePreference['values']>().toEqualTypeOf<readonly string[]>();
        expectTypeOf<ChoicePreference['unitKey']>().toEqualTypeOf<string | undefined>();
    });

    it('bounds a font name by its length and says whether fixed widths come first', () => {
        expectTypeOf<FontPreference['type']>().toEqualTypeOf<'font'>();
        expectTypeOf<FontPreference['maxLength']>().toEqualTypeOf<number>();
        expectTypeOf<FontPreference['fixedFirst']>().toEqualTypeOf<boolean>();
    });

    it('keeps the scope as the level it is kept at', () => {
        expectTypeOf<PreferenceDefinition['scope']>().toEqualTypeOf<PreferenceScope>();
    });
});
