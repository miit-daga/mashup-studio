import type { ZodMiniType } from "zod/mini";

/** The one place the app talks to a server. Every call has a timeout. */

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

interface RequestOptions {
  readonly method?: "GET" | "POST";
  readonly body?: string;
  readonly timeoutMs?: number;
}

async function send(url: string, options: RequestOptions): Promise<Response> {
  const init: RequestInit = {
    method: options.method ?? "GET",
    signal: AbortSignal.timeout(options.timeoutMs ?? 15_000),
  };
  if (options.body !== undefined) {
    init.body = options.body;
    init.headers = { "Content-Type": "application/json" };
  }
  const response = await fetch(url, init);
  if (!response.ok) {
    throw new HttpError(response.status, await errorText(response));
  }
  return response;
}

async function errorText(response: Response): Promise<string> {
  const text = await response.text();
  const match = /"detail"\s*:\s*"([^"]+)"/.exec(text);
  return match?.[1] ?? `Request failed (${String(response.status)})`;
}

/** GET or POST, then parse the JSON body with `schema`. */
export async function getJson<T>(
  url: string,
  schema: ZodMiniType<T>,
  options: RequestOptions = {},
): Promise<T> {
  const response = await send(url, options);
  return schema.parse(await response.json());
}

/** GET a binary body. */
export async function getBytes(url: string, options: RequestOptions = {}): Promise<ArrayBuffer> {
  const response = await send(url, options);
  return response.arrayBuffer();
}

/**
 * The service worker's request to the network: the response comes back as it is, error
 * statuses included, so pages see the same 404s they would without the worker.
 */
export function forward(request: Request, timeoutMs = 30_000): Promise<Response> {
  return fetch(request, { signal: AbortSignal.timeout(timeoutMs) });
}
