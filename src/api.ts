import { MANIFEST_FILENAME } from "./constants.ts";
import { t } from "./strings.ts";
import type { TManifest } from "./types.ts";

const GIST_API = "https://api.github.com/gists";

type GistError =
  | { kind: "unauthorized" }
  | { kind: "forbidden" }
  | { kind: "not-found" }
  | { kind: "http-error"; status: number };

export class GistApiError extends Error {
  constructor(public readonly error: GistError) {
    super(GistApiError.message(error));
  }

  static message(e: GistError): string {
    switch (e.kind) {
      case "unauthorized":
        return t.api.unauthorized;
      case "forbidden":
        return t.api.forbidden;
      case "not-found":
        return t.api.notFound;
      case "http-error":
        return t.api.httpError(e.status);
    }
  }
}

function toGistError(status: number): GistError {
  if (status === 401) return { kind: "unauthorized" };
  if (status === 403) return { kind: "forbidden" };
  if (status === 404) return { kind: "not-found" };
  return { kind: "http-error", status };
}

interface IResponse {
  body: string;
  headers: string;
}

function request(
  method: "GET" | "POST" | "PATCH",
  url: string,
  token: string,
  ok: number,
  body?: unknown,
): Promise<IResponse> {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      // @ts-expect-error: @types/tampermonkey omits PATCH
      method,
      url,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Cache-Control": "no-cache",
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      nocache: true,
      data: body !== undefined ? JSON.stringify(body) : undefined,

      onload: (res: Tampermonkey.Response<never>) => {
        if (res.status === ok) resolve({ body: res.responseText, headers: res.responseHeaders });
        else reject(new GistApiError(toGistError(res.status)));
      },

      onerror: () => {
        reject(new Error(t.api.network));
      },
    });
  });
}

function header(headers: string, name: string): string {
  for (const line of headers.split("\r\n")) {
    const colon = line.indexOf(":");
    if (colon !== -1 && line.slice(0, colon).trim().toLowerCase() === name) {
      return line.slice(colon + 1).trim();
    }
  }
  return "";
}

// classic PATs expose their scopes; fine-grained PATs send an empty header
function checkScopes(headers: string): string | null {
  const extra = header(headers, "x-oauth-scopes")
    .split(",")
    .map(s => s.trim())
    .filter(s => s !== "" && s !== "gist");

  return extra.length > 0 ? t.api.extraScopes(extra) : null;
}

export interface IGistState {
  files: Record<string, string>; // filename -> content
  scopeWarning: string | null;
}

export async function fetchGist(gistId: string, token: string): Promise<IGistState> {
  const res = await request("GET", `${GIST_API}/${gistId}?t=${Date.now()}`, token, 200);
  const gist = JSON.parse(res.body) as {
    files: Record<string, { content: string; truncated?: boolean } | undefined>;
    truncated?: boolean;
  };

  // files left out of the response would look like remote deletions
  if (gist.truncated === true) throw new Error(t.api.tooManyFiles);

  const files: Record<string, string> = {};
  for (const [name, file] of Object.entries(gist.files)) {
    if (file === undefined) continue;
    if (file.truncated === true) throw new Error(t.api.truncated(name));
    files[name] = file.content;
  }

  return { files, scopeWarning: checkScopes(res.headers) };
}

export async function fetchManifest(gistId: string, token: string): Promise<TManifest> {
  const raw = (await fetchGist(gistId, token)).files[MANIFEST_FILENAME];
  return raw !== undefined ? (JSON.parse(raw) as TManifest) : {};
}

// content null = delete the file
export async function writeFiles(
  gistId: string,
  token: string,
  files: Record<string, string | null>,
): Promise<void> {
  const payload = Object.fromEntries(
    Object.entries(files).map(([name, content]) => [name, content === null ? null : { content }]),
  );
  await request("PATCH", `${GIST_API}/${gistId}`, token, 200, { files: payload });
}

// creates a secret Gist holding an empty manifest, returns its id
export async function createGist(token: string): Promise<string> {
  const res = await request("POST", GIST_API, token, 201, {
    description: t.api.newGistDescription,
    public: false,
    files: { [MANIFEST_FILENAME]: { content: "{}" } },
  });
  return (JSON.parse(res.body) as { id: string }).id;
}
