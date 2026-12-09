import * as z from "zod/mini";
import type { Saved } from "../lib/studio/model";
import { projectSchema } from "./messages";
import { rowSchema } from "./saved-state";

/**
 * A medley recipe carried in a link: song names, YouTube links, file names, times and settings,
 * never audio. JSON, deflated when the browser can, base64url encoded; the first character
 * says which ("z" deflated, "j" plain).
 */

const HASH = "#mix=";
const MAX_PAYLOAD = 16_000;
/** Inflated size limit, so a small link cannot unpack into something huge. */
const MAX_JSON = 64_000;
const MAX_ROWS = 40;
const YOUTUBE = /^https:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//;

const LINK_TOO_LONG = "This medley link is too long to open.";
const LINK_DAMAGED = "This medley link is damaged or incomplete, so it was not opened.";
const LINK_UNSUPPORTED =
  "This browser can't unpack medley links. Open the link in a current browser.";

const time = z.string().check(z.maxLength(16), z.regex(/^(\d+(:\d+)*(\.\d+)?)?$/));

const recipeRow = z
  .object({
    ...z.pick(rowSchema, {
      source: true,
      pitch: true,
      tempoMult: true,
      barPhase: true,
      keepTempo: true,
    }).shape,
    title: z.string().check(z.maxLength(300)),
    origin: z.string().check(z.maxLength(2048)),
    start: time,
    end: time,
  })
  .check(
    z.refine((row) => row.source !== "youtube" || YOUTUBE.test(row.origin), "Not a YouTube link"),
  );

const recipeSchema = z
  .object({
    version: z.literal(1),
    rows: z.array(recipeRow).check(z.minLength(1), z.maxLength(MAX_ROWS)),
    transitions: projectSchema.shape.transitions,
    settings: projectSchema.shape.settings,
  })
  .check(z.refine((recipe) => recipe.transitions.length < MAX_ROWS, "Too many transitions"));

export type Recipe = z.infer<typeof recipeSchema>;

/** What a link carries of a saved medley: everything but the audio. */
export function recipeOf(saved: Saved): Recipe {
  return {
    version: 1,
    rows: saved.rows.map((row) => ({
      title: row.title,
      source: row.source,
      origin: row.origin,
      start: row.start,
      end: row.end,
      pitch: row.pitch,
      tempoMult: row.tempoMult,
      barPhase: row.barPhase,
      keepTempo: row.keepTempo,
    })),
    transitions: saved.transitions,
    settings: saved.settings,
  };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(text: string): Uint8Array {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/** Everything `stream` yields, joined; throws once it passes `limit` bytes. */
async function readAll(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error("Recipe too large");
    }
    chunks.push(part.value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function through(bytes: Uint8Array, transform: CompressionStream | DecompressionStream) {
  return new Blob([new Uint8Array(bytes)]).stream().pipeThrough(transform);
}

/** The part of a share link after "#mix=". */
export async function encodeRecipe(recipe: Recipe): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(recipe));
  if (typeof CompressionStream !== "function") return `j${toBase64Url(json)}`;
  const packed = await readAll(through(json, new CompressionStream("deflate-raw")), Infinity);
  return `z${toBase64Url(packed)}`;
}

export function shareUrl(origin: string, payload: string): string {
  return `${origin}/studio/${HASH}${payload}`;
}

/** The recipe part of a location hash, or null when the hash is not a medley link. */
export function recipePayload(hash: string): string | null {
  return hash.startsWith(HASH) ? hash.slice(HASH.length) : null;
}

async function unpack(payload: string): Promise<Uint8Array> {
  const bytes = fromBase64Url(payload.slice(1));
  if (payload.startsWith("j")) return bytes;
  return readAll(through(bytes, new DecompressionStream("deflate-raw")), MAX_JSON);
}

export type Decoded = { readonly recipe: Recipe } | { readonly error: string };

/** Reads a payload made by `encodeRecipe`, checking everything in it. */
export async function decodeRecipe(payload: string): Promise<Decoded> {
  if (payload.length > MAX_PAYLOAD) return { error: LINK_TOO_LONG };
  if (!/^[zj][\w-]+$/.test(payload)) return { error: LINK_DAMAGED };
  if (payload.startsWith("z") && typeof DecompressionStream !== "function")
    return { error: LINK_UNSUPPORTED };
  try {
    const text = new TextDecoder().decode(await unpack(payload));
    const parsed = recipeSchema.safeParse(JSON.parse(text));
    return parsed.success ? { recipe: parsed.data } : { error: LINK_DAMAGED };
  } catch {
    return { error: LINK_DAMAGED };
  }
}
