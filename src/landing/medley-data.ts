import * as z from "zod/mini";
import { getJson } from "../boundary/http";

/** The sample medley the landing page plays as you scroll (built from a real render). */

const medley = z.object({
  duration: z.number().check(z.positive()),
  points: z.int().check(z.minimum(2)),
  songs: z.readonly(
    z.array(
      z.object({
        title: z.string(),
        on: z.number(),
        off: z.number(),
        start: z.number(),
        end: z.number(),
        bpm: z.number(),
        key: z.string(),
        amp: z.readonly(z.array(z.number())),
        gain: z.readonly(z.array(z.number())),
      }),
    ),
  ),
  transitions: z.readonly(
    z.array(
      z.object({ at: z.number(), type: z.string(), fade_out: z.number(), fade_in: z.number() }),
    ),
  ),
});

export type Medley = z.infer<typeof medley>;

export function loadMedley(url: string): Promise<Medley> {
  return getJson(url, medley);
}
