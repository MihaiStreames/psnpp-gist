import type { IGistEntry, IList } from "../src/types.ts";

export const GIST_ID = "0123456789abcdef0123";

export const makeList = (id: string, name: string): IList => ({
  id,
  name,
  timestamp: 1,
  tags: [],
  orderBy: "",
  direction: "",
  removeGames: "never",
  removeStartedGames: false,
  note: "",
  games: [],
});

export const makeEntry = (overrides: Partial<IGistEntry> = {}): IGistEntry => ({
  id: GIST_ID,
  files: [],
  readOnly: false,
  autoAdd: false,
  ignored: [],
  ...overrides,
});
