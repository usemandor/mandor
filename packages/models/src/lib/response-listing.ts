/**
 * Whether the window lists the shared responses filed with the models. Only an app that has a tab
 * for them does: in the other the section holds models alone.
 */
let listed = 0;

/** Says the responses are listed while the section that shows them is mounted. */
export function listResponses(): () => void {
    listed += 1;

    return () => {
        listed -= 1;
    };
}

export function responsesListed(): boolean {
    return listed > 0;
}
