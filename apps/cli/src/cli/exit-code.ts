/**
 * What the process exits with: the run passed, failed, was written wrong, was refused by the
 * tool that was to do it, or was cut.
 */
export const EXIT_CODE = { passed: 0, failed: 1, usage: 2, refused: 3, cancelled: 130 } as const;
