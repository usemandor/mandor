/** Something owed once things go quiet: `mark` asks for it and `stir` puts it off. */
export type Calm = {
    mark: () => void;
    stir: () => void;
    dispose: () => void;
};

/**
 * Runs `run` once, after `quietMs` with nothing happening, however many marks arrived meanwhile.
 * With nothing marked there is no timer at all.
 */
export function afterCalm(quietMs: number, run: () => void): Calm {
    let timer: NodeJS.Timeout | undefined;
    let marked = false;

    function wait(): void {
        clearTimeout(timer);
        timer = setTimeout(() => {
            marked = false;
            run();
        }, quietMs);
    }

    return {
        mark: () => {
            marked = true;
            wait();
        },
        stir: () => {
            if (marked) {
                wait();
            }
        },
        dispose: () => {
            marked = false;
            clearTimeout(timer);
        },
    };
}
