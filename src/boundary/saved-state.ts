import * as z from "zod/mini";
import { DEFAULT_SETTINGS, fitTransitions, newRow, type Saved } from "../lib/studio/model";
import { projectSchema } from "./messages";

/** The studio's song list and settings in localStorage, validated on the way back in. */

const KEY = "mashup-studio-v3";

export const rowSchema = z.object({
  key: z.string().check(z.minLength(1)),
  source: z.nullable(z.enum(["file", "youtube"])),
  origin: z.string(),
  title: z.string(),
  start: z.string(),
  end: z.string(),
  pitch: z.int().check(z.minimum(-6), z.maximum(6)),
  tempoMult: z.nullable(z.union([z.literal(0.5), z.literal(1), z.literal(2)])),
  barPhase: z.nullable(z.int().check(z.minimum(0), z.maximum(3))),
  keepTempo: z.boolean(),
});

const saved = z.object({
  rows: z.array(rowSchema),
  transitions: projectSchema.shape.transitions,
  settings: projectSchema.shape.settings,
});

const fresh = (): Saved => {
  const rows = [newRow(), newRow()];
  return { rows, transitions: fitTransitions(rows.length, []), settings: DEFAULT_SETTINGS };
};

export function loadSaved(storage: Storage = localStorage): Saved {
  const text = storage.getItem(KEY);
  if (text === null) return fresh();
  try {
    const parsed = saved.safeParse(JSON.parse(text));
    return parsed.success && parsed.data.rows.length > 0 ? parsed.data : fresh();
  } catch {
    return fresh();
  }
}

export function storeSaved(state: Saved, storage: Storage = localStorage): void {
  storage.setItem(KEY, JSON.stringify(state));
}

const HELPER_KEY = "mashup-helper-seen";

/** True once the local helper has answered on this computer; only then is it checked on load. */
export function helperRemembered(storage: Storage = localStorage): boolean {
  return storage.getItem(HELPER_KEY) === "1";
}

export function rememberHelper(storage: Storage = localStorage): void {
  storage.setItem(HELPER_KEY, "1");
}

export function clearSaved(storage: Storage = localStorage): void {
  storage.removeItem(KEY);
}
