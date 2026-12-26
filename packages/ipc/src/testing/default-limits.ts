import type { LimitsArea } from '../bridge/limits-area.js';
import { success } from '../result/success.js';

/** The limits area a test gets when it says nothing about limits: main takes what it is told. */
export function defaultLimits(): LimitsArea {
    return { configure: () => Promise.resolve(success({})) };
}
