import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/** One press of the zoom: a step either way, or back to the size the app draws itself at. */
export type WindowZoomStep = 'in' | 'out' | 'reset';

/** Without a step it only asks where the window stands. */
export type WindowZoomRequest = { step?: WindowZoomStep | undefined };

export const windowZoomRequestSchema = z
    .object({ step: z.enum(['in', 'out', 'reset']).optional() })
    .strict() satisfies z.ZodType<WindowZoomRequest>;

/** How large the window is drawn, as a percentage of the size of the app. */
export type WindowZoom = { percent: number };

const windowZoomSchema = z.object({ percent: z.number() }).strict() satisfies z.ZodType<WindowZoom>;

export const windowZoomResultSchema = resultSchema(windowZoomSchema);

/** Main pushes one for each press; `reset` also takes back whatever was enlarged inside. */
export type WindowZoomedPush = { percent: number; reset: boolean };

export const windowZoomedPushSchema = z
    .object({ percent: z.number(), reset: z.boolean() })
    .strict() satisfies z.ZodType<WindowZoomedPush>;
