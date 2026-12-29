import { z } from 'zod';

/** What the menu of a text asks the window to do with whatever holds the focus. */
export const TEXT_COMMANDS = ['cut', 'copy', 'paste', 'selectAll'] as const;

export type TextCommand = (typeof TEXT_COMMANDS)[number];

/**
 * The command and nothing else: main runs it over the window that sent the message, so the
 * renderer never reads the clipboard and never hands over what goes into it.
 */
export const windowTextCommandRequestSchema = z.object({ command: z.enum(TEXT_COMMANDS) }).strict();

export type WindowTextCommandRequest = z.infer<typeof windowTextCommandRequestSchema>;
