import type { SubscriptionColor } from '@mandor/schema';

/** The ink each color of a subscription is drawn with, the same hues that name the methods. */
export const SUBSCRIPTION_TONES: Readonly<Record<SubscriptionColor, string>> = {
    blue: 'text-text-method-put',
    green: 'text-text-method-get',
    orange: 'text-text-method-post',
    red: 'text-text-method-delete',
    violet: 'text-text-method-patch',
};

/** The name of each color in the messages. */
export const SUBSCRIPTION_COLOR_NAMES = {
    blue: 'colorBlue',
    green: 'colorGreen',
    orange: 'colorOrange',
    red: 'colorRed',
    violet: 'colorViolet',
} as const satisfies Record<SubscriptionColor, string>;
