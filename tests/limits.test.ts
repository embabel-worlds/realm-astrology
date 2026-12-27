/* How many keys one call takes: the function, the producer and the message say the same number. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import * as handlers from "../wasm/handlers.ts";
import { MOST_PER_CALL } from "../wasm/lib/limits.ts";

const verbs = handlers as unknown as Record<string, (args: unknown, ctx: { gateway: object }) => Promise<unknown>>;
const producers = parse(readFileSync("producers/astrology.yml", "utf8")) as { operation: string; maxKeysPerCall?: number }[];

describe.each(Object.entries(MOST_PER_CALL))("%s, %i in one call", (verb, most) => {
  it("refuses one more at once, and says how many it takes", async () => {
    const keys = Array.from({ length: most + 1 }, () => "not even a key");
    await expect(verbs[verb]!(verb === "skyAt" ? { instants: keys } : { specs: keys }, { gateway: {} }))
      .rejects.toThrow(`${verb} takes at most ${most} in one call and was given ${most + 1}`);
  });

  it("is never sent more by its producer", () => {
    const producer = producers.find((p) => p.operation === verb)!;
    expect(producer.maxKeysPerCall).toBeGreaterThan(0);
    expect(producer.maxKeysPerCall).toBeLessThanOrEqual(most);
  });
});
