/*
 * How long a list one call takes.
 *
 * The host stops a call after 90 seconds, and the sky is a lot of arithmetic for the runtime it is
 * done in. Each of these was measured under 45 seconds on a busy machine, so one half as fast still
 * finishes. A NASA check also waits about two seconds for each of ten bodies, and a reading waits for
 * the model, so those go one chart to a call.
 * A longer list is refused at once, with the number, instead of being stopped half way with
 * nothing said. The producers in producers/astrology.yml carry the same numbers as
 * `maxKeysPerCall`, so a query over more charts than this makes several calls.
 */
export const MOST_PER_CALL = {
  natalChart: 15,
  houseCusps: 40,
  placements: 4,
  aspects: 4,
  transits: 2,
  skyAt: 4,
  verifyAgainstNasa: 1,
  readChart: 1,
} as const;

export function listFor<T>(verb: keyof typeof MOST_PER_CALL, items: T[] | undefined): T[] {
  const list = items ?? [];
  const most = MOST_PER_CALL[verb];
  if (list.length > most) {
    throw new Error(`${verb} takes at most ${most} in one call and was given ${list.length}. More would run out of time: ask in lists of ${most} or fewer.`);
  }
  return list;
}
