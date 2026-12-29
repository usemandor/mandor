/**
 * The one permission any page of the session has: writing text to the clipboard, for the copy
 * buttons. Camera, microphone, location, notifications, devices and the rest are never asked
 * for, so a page that asks is not the app.
 */
const GRANTED = new Set(['clipboard-sanitized-write']);

/**
 * What only the window of the app has: the names of the installed fonts, for the lists of the
 * settings. They say something of the machine, so no other page gets them.
 */
const GRANTED_TO_WINDOW = new Set(['local-fonts']);

/** The two handlers of a session that decide permissions, named by what they take. */
export type PermissionTarget = {
    setPermissionRequestHandler: (
        handler:
            | ((
                  contents: unknown,
                  permission: string,
                  callback: (granted: boolean) => void,
              ) => void)
            | null,
    ) => void;
    setPermissionCheckHandler: (
        handler: ((contents: unknown, permission: string) => boolean) | null,
    ) => void;
};

/**
 * Electron grants every permission a page asks for unless the app says otherwise. This says
 * no to all but the two above, both when a page asks and when it checks before asking, and
 * answers how to hand the decision back to Electron. `isWindow` tells the contents of the
 * window of the app from any other.
 */
export function denyUnusedPermissions(
    target: PermissionTarget,
    isWindow: (contents: unknown) => boolean,
): () => void {
    const grants = (contents: unknown, permission: string): boolean =>
        GRANTED.has(permission) || (GRANTED_TO_WINDOW.has(permission) && isWindow(contents));

    target.setPermissionRequestHandler((contents, permission, callback) => {
        callback(grants(contents, permission));
    });
    target.setPermissionCheckHandler((contents, permission) => grants(contents, permission));

    return () => {
        target.setPermissionRequestHandler(null);
        target.setPermissionCheckHandler(null);
    };
}
