/*
 * How long a list one call takes.
 *
 * The host stops a call after 90 seconds, and the sky is a lot of arithmetic for the runtime it is
 * done in. Each of these takes about a quarter of that, because a busy machine can take more than
 * twice as long; a reading also has to wait for the model, so readings go one to a call.
 * A longer list is refused at once, with the number, instead of being stopped half way with
 * nothing said. The producers in producers/astrology.yml carry the same numbers as
 * `maxKeysPerCall`, so a query over more charts than this makes several calls.
 */
export const MOST_PER_CALL = {
  natalChart: 20,
  houseCusps: 40,
  placements: 4,
  aspects: 4,
  transits: 2,
  skyAt: 4,
  verifyAgainstNasa: 2,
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
