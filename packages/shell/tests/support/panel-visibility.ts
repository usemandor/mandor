/** What dockview says of a panel being on screen, moved by the test. */
export function panelVisibility(start: boolean) {
    const heard = new Set<(event: { isVisible: boolean }) => void>();
    const api = {
        isVisible: start,
        onDidVisibilityChange: (listener: (event: { isVisible: boolean }) => void) => {
            heard.add(listener);

            return {
                dispose: () => {
                    heard.delete(listener);
                },
            };
        },
    };

    return {
        api,
        listeners: () => heard.size,
        show: (next: boolean) => {
            api.isVisible = next;
            heard.forEach((listener) => {
                listener({ isVisible: next });
            });
        },
    };
}
