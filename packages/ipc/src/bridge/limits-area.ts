import type { LimitsConfigureRequest } from '../limits/limits-configure.js';
import type { Empty, Result } from '../result/result.js';

/** The limits of the settings that main holds to on its own. */
export type LimitsArea = {
    configure: (input: LimitsConfigureRequest) => Promise<Result<Empty>>;
};
