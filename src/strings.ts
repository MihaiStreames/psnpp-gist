const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

export const t = {
  config: {
    noGist: "Add a Gist in the Gist Sync settings to get started.",
    noToken: "Add your GitHub PAT in the Gist Sync settings to get started.",
  },

  api: {
    unauthorized: "Token is invalid or expired. Check your GitHub PAT.",
    forbidden: "No write access to this Gist. Check your token permissions.",
    notFound: "Gist not found. Check your Gist ID.",
    httpError: (status: number) => `GitHub API error (${status}). Try again later.`,
    network: "Network error while reaching GitHub. Check your connection.",
    truncated: (file: string) =>
      `"${file}" is larger than 1 MB, which the Gist API does not return in full.`,
    tooManyFiles: "This Gist has more files than the Gist API returns (300).",
    invalidJson: (file: string) => `${file} in the Gist is not valid JSON.`,
    extraScopes: (scopes: string[]) =>
      `Token has extra scopes: ${scopes.join(", ")}. Consider a gist-only PAT.`,
    newGistDescription: "PSNP+ game lists (psnpp-gist)",
  },

  sync: {
    conflict: (name: string) => `Sync conflict on "${name}". Click to resolve.`,
    deferred: (names: string[]) =>
      `Not synced: ${names.map(n => `"${n}"`).join(", ")} changed in both places. Click to resolve.`,
    readOnly: "This Gist is read-only for your token; local changes are not uploaded.",
    corruptLists: "PSNP+'s lists in this browser are unreadable. Syncing is paused.",
    untitled: "Untitled list",
    olderVersion: "Saved by an older script version",
    thisDevice: (device: string) => `${device} (this device)`,
    device: (browser: string, os: string) => `${browser} on ${os}`,
    unknownBrowser: "Browser",
    unknownOs: "unknown OS",
  },

  conflict: {
    title: (name: string) => `Sync conflict: "${name}"`,
    introFirstSync:
      "This list exists both in this browser and in your Gist, and the two versions differ. " +
      "Choose which one to keep.",
    intro:
      "This list changed in this browser and in your Gist since the last sync. " +
      "Choose which version to keep. The other one stays available as a backup: " +
      "the Gist keeps every revision, and this browser keeps its last overwritten copy.",
    local: "This browser",
    remote: "Cloud (Gist)",
    newer: (title: string) => `${title} (newer)`,
    origin: (exists: boolean, when: string, where: string) =>
      `${exists ? "Changed" : "Deleted"} ${when}, in ${where}.`,
    unknownTime: "at an unknown time",
    at: (absolute: string, relative: string) => `on ${absolute} (${relative})`,
    deleted: "The list was deleted.",
    games: (n: number) => `${plural(n, "game")}.`,
    sinceLastSync: (changes: string[]) =>
      changes.length > 0
        ? `Since the last sync: ${changes.join(", ")}.`
        : "No changes since the last sync.",
    added: (n: number) => `${n} added`,
    removed: (n: number) => `${n} removed`,
    reordered: "reordered",
    retagged: (n: number) => `${n} retagged`,
    notes: (n: number) => `${plural(n, "note")} edited`,
    settings: "list settings changed",
    keepLocal: "Keep this browser's version",
    deleteEverywhere: "Delete it everywhere",
    useRemote: "Use the cloud version",
    deleteHere: "Delete it here too",
    later: "Decide later",
  },

  settings: {
    title: "Gist Sync",
    token: "GitHub PAT",
    tokenTip: "Your GitHub personal access token. It requires only the gist scope.",
    tokenSaved: "Saved. Paste a new token to replace it.",
    tokenEmpty: "Paste your token here.",
    tokenInvalid: "That doesn't look like a GitHub token.",
    tokenMissing: "Enter your GitHub PAT first.",

    gist: "Gist",
    gistLinkTip: "Opens this Gist on GitHub.",
    remove: "Remove",
    removeTip: "Stops syncing this Gist in this browser once you Save & Reload.",
    notOnDevice: (uuid: string) => `${uuid.slice(0, 8)}… (not on this device yet)`,
    autoAdd: "Add new lists to this Gist automatically",
    autoAddTip:
      "Lists you create from now on start syncing on their own. Lists you untick here stay unsynced.",

    lastError: (error: string) => ` ${error}`,
    lastGoodSync: (when: string) => ` (last good sync ${when})`,
    lastSynced: (when: string) => ` Last synced ${when}`,
    neverSynced: "Not synced yet. Save & Reload to start.",

    add: "Add Gist",
    addTip: "Paste the ID of an existing Gist. It's the long string at the end of the Gist's URL.",
    fetchTip: "Adds this Gist and loads the lists it contains.",
    badGistId: "That's not a Gist ID. Copy the long hex string at the end of the Gist's URL.",
    duplicate: "This Gist is already added.",
    fetching: "Fetching...",
    added: "Gist added. Tick the lists to sync, then Save & Reload.",

    noGistYet: "No Gist yet? ",
    create: "Create a new secret one",
    createTip:
      "Creates a secret Gist on your GitHub account and selects all your lists for syncing.",
    creating: "Creating Gist...",
    created: "Gist created. Check the lists, then Save & Reload to start syncing.",
  },

  credit: {
    by: (version: string) => ` v${version} by `,
    repo: "GitHub",
    issues: "Report a bug",
  },
} as const;
