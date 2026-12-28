/**
 * One hop of a redirect chain. `from` and `to` are the full URLs; `strippedHeaders` names the
 * headers the transport dropped before following, because the hop left the origin and the
 * credentials of one origin are not the business of the next.
 */
export type RedirectHop = {
    status: number;
    from: string;
    to: string;
    /** The method the hop to `to` went with: a status may have turned a POST into a GET. */
    method: string;
    strippedHeaders: string[];
};
