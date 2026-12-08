# <img src="https://github.com/MihaiStreames/psnpp-gist/raw/master/assets/icon.png?raw=true" alt="psnpp-gist icon" height="28" width="28"> psnpp-gist

`psnpp-gist` is a companion userscript for [PSNP+](https://psnp-plus.huskycode.dev/) that syncs your game lists to GitHub Gists, keeping them in sync across browsers and devices.

[![TypeScript](https://img.shields.io/badge/6-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Release](https://img.shields.io/github/v/release/MihaiStreames/psnpp-gist?label=release)](https://github.com/MihaiStreames/psnpp-gist/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/MihaiStreames/psnpp-gist/test.yml?branch=master&label=ci)](https://github.com/MihaiStreames/psnpp-gist/actions/workflows/test.yml)
[![License](https://img.shields.io/github/license/MihaiStreames/psnpp-gist?label=license)](LICENSE)

## Install

> [!IMPORTANT]
> [PSNP+](https://psnp-plus.huskycode.dev/) must be installed first.

1. Install [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/)
2. **[Click here to install the script](https://github.com/MihaiStreames/psnpp-gist/releases/latest/download/psnpp-gist-sync.user.js)**
3. Confirm the install prompt

> [!WARNING]
> **GitHub Releases is the only official source.** Each release includes a `.sha256` file. Verify it matches before trusting the script:
>
> ```sh
> sha256sum psnpp-gist-sync.user.js
> cat psnpp-gist-sync.user.js.sha256
> ```

## Setup

You need a GitHub account. **GitHub Gist is the only storage option for now.**

### 1. Create a personal access token

GitHub -> Settings -> Developer settings -> Personal access tokens -> Tokens (classic) -> Generate new token (classic). **Enable only the `gist` scope.** Copy it.

Fine-grained tokens work too (account permission **Gists: read and write**). If your token has more scopes than it needs, the cloud button's tooltip will tell you.

### 2. Configure the script

Open PSNP+ settings and go to the **Gist Sync** tab:

1. Paste your token in the **GitHub PAT** field
2. Either click **Create a new secret one** to make a fresh Gist, or paste the ID of an existing Gist (the long hash at the end of its URL) in **Add Gist** and click the download button
3. Tick the lists you want to sync, then **Save & Reload**

That's it!

![Gist Sync settings panel](assets/settings.png)

Tick **Add new lists to this Gist automatically** and lists you create later start syncing on their own. You can add more than one Gist and sync different lists to each.

## Usage

On the game lists page, a cloud button appears next to the delete button for synced lists:

![Sync status button](assets/button.png)

| State        | Meaning                                        |
| ------------ | ---------------------------------------------- |
| Spinning     | Sync in progress                               |
| Blue cloud   | Up to date                                     |
| Red circle   | Error -- hover to see why                      |
| Red triangle | Conflict -- click to choose which version wins |

Synced lists get a ☁ suffix in the dropdown:

![Dropdown with cloud icon](assets/dropdown-icon.png)

Changes push shortly after you save a list, and right away if you close or leave the tab. On page load, and whenever you switch back to the tab, the script pulls anything that changed elsewhere and reloads the page to show it.

### Conflicts

If a list changed both here and in the Gist since the last sync, nothing is overwritten. A dialog shows what changed on each side (games added, removed, reordered, retagged...) and when, and you pick which version to keep. Choose **Decide later** to leave both untouched; the button turns into a red triangle you can click to bring the dialog back.

Nothing is lost either way: the Gist keeps every revision in its history, and before a pull overwrites a list, the local version is backed up in `localStorage` under `psnpp-gist-backup:<list id>`.

### What's in the Gist

| File                  | Contents                                                       |
| --------------------- | -------------------------------------------------------------- |
| `<list id>.json`      | One file per synced list                                       |
| `psnpp-manifest.json` | List IDs mapped to their names                                 |
| `psnpp-sync.json`     | Per-list revision, plus when and from which browser it changed |

Sync activity is logged to the browser console under `[psnpp-gist]`.

### Upgrading from `v0.1.x`

`v0.2.0` changed the storage format. After updating, make sure to add your Gist back in settings. Your lists will still be there, the config needs a refresh.

## Development

Requires [Bun](https://bun.sh/).

```sh
bun install
bun run build   # writes dist/psnpp-gist-sync.user.js and .meta.js
bun run test    # sync and settings tests, with the browser and GitHub faked
```

Checks (whitespace, prettier, `tsc`, ESLint, zizmor) run through [prek](https://github.com/j178/prek): `prek install` once, or `prek run --all-files` by hand.

| Path               | What it does                                                        |
| ------------------ | ------------------------------------------------------------------- |
| `src/index.ts`     | Entry point                                                         |
| `src/strings.ts`   | Every user-facing string                                            |
| `src/api.ts`       | GitHub Gist API calls                                               |
| `src/storage.ts`   | `localStorage` access and hooks into PSNP+'s own writes             |
| `src/sync/engine/` | 3-way sync: `plan.ts` decides, `pass.ts` applies, `index.ts` drives |
| `src/sync/`        | Sync state kept in the browser, change summaries, device info       |
| `src/settings/`    | The Gist Sync settings section                                      |
| `src/lists.ts`     | The cloud button on the lists page                                  |
| `src/ui/`          | DOM helpers, PSNP+-styled panels, the conflict dialog               |

## Bugs

Found a bug? Open an issue on [GitHub](https://github.com/MihaiStreames/psnpp-gist/issues)! Including any `[psnpp-gist]` errors from the browser console will help me fix it faster.

## Acknowledgments

Built on top of [PSNP+](https://psnp-plus.huskycode.dev/) by [huskydev](https://forum.psnprofiles.com/profile/229685-husky/). None of this would work without it!

## License

MIT. See [LICENSE](LICENSE).

<div align="center">
  Made with ❤️
</div>
