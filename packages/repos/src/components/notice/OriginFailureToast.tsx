import { useOriginFailureToast } from '../../hooks/useOriginFailureToast.js';

/** Speaks an origin that would not open. Mounted once by the window, inside its toast provider. */
export function OriginFailureToast() {
    useOriginFailureToast();

    return null;
}
