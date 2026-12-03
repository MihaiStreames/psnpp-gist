export interface IGame {
  id: string;
  scrapetime: number;
  title: string;
  image: string;
  url: string;
  points: number;
  platforms: {
    ps5: boolean;
    ps4: boolean;
    ps3: boolean;
    psvita: boolean;
    psvr: boolean;
    pc: boolean;
  };
  trophies: {
    platinum: number;
    gold: number;
    silver: number;
    bronze: number;
  };
  region?: string;
  dlccount: number;
  platinumpct?: number;
  completepct?: number;
  timestamp: number;
  psplus: boolean;
  tags: string[];
  note: string;
}

export interface IList {
  id: string;
  name: string;
  timestamp: number;
  tags: string[];
  orderBy: string;
  direction: string;
  removeGames: "started" | "completed" | "platinum" | "never";
  removeStartedGames: boolean;
  note: string;
  url?: string;
  games: IGame[];
}

export interface IGistEntry {
  id: string;
  files: string[];
  readOnly: boolean;
  autoAdd: boolean;
  ignored: string[];
}

export interface IGistConfig {
  token: string;
  gists: IGistEntry[];
}

export type GistConfigState =
  | { status: "none" }
  | { status: "partial"; message: string }
  | { status: "ok"; config: IGistConfig };

export type SyncState =
  | { status: "syncing" }
  | { status: "synced"; warning: string | null }
  | { status: "error"; message: string }
  | { status: "conflict"; message: string };

export type GistStatus =
  | { status: "never" }
  | { status: "ok"; lastSync: string }
  | { status: "error"; error: string; lastSync: string | null };

export interface IRemoteMeta {
  rev: number;
  at: string;
  device: string;
  deviceId: string;
}

export type TSyncFile = Record<string, IRemoteMeta>;
export type TManifest = Record<string, string>;
