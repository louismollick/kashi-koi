# Kashi server

Creates and serves song analyses (ADR 0003). One process runs the HTTP API and a worker that analyses one song at a time with `codex exec` (default) or `claude -p`, on the owner's ChatGPT or Claude subscription. Analyses are keyed by a fingerprint of the lyrics. The worker requires English analysis text and retains the source lines for on-demand sentence breakdowns. Breakdowns contain Japanese chunks and readings. Completed job lines are cleared; the analysis row keeps them.

Node 24, port 8787. Commands run from the repository root.

## Environment

| Variable | Default | |
| --- | --- | --- |
| `KASHI_ADMIN_TOKEN` | required | Bearer token for creating analyses and breakdowns |
| `KASHI_DATA_DIR` | `./data` (`/data` in Docker) | SQLite database |
| `KASHI_PROVIDER` | `codex` | `codex` or `claude` |
| `KASHI_MODEL` | `gpt-6.1-sol` (Codex), `claude-opus-5-5` (Claude) | |
| `KASHI_EFFORT` | `medium` | Analysis reasoning effort |
| `KASHI_BREAKDOWN_EFFORT` | `low` | Breakdown reasoning effort |
| `PORT` | `8787` | |
| `CODEX_HOME` | `~/.codex` (`/data/codex` in Docker) | Codex login |
| `CLAUDE_CODE_OAUTH_TOKEN` | Claude in Docker | Claude login from `claude setup-token`. Locally, an existing `claude` login also works |
| `NAVIDROME_URL`, `NAVIDROME_USER`, `NAVIDROME_PASSWORD` | | Backfill only |

## Local

```sh
npm ci
codex login   # or: claude auth login, with KASHI_PROVIDER=claude
KASHI_ADMIN_TOKEN=dev npm start -w @kashi-koi/server
```

npm runs workspace scripts in `apps/server`, so the database lands in `apps/server/data`.

## Docker

`apps/server/compose.yaml` is the VPS example. Put the environment in `apps/server/.env`, log Codex in once, then start it. Logging in first keeps queued jobs from failing while there is no login. The login is saved in the data volume and survives image updates. Codex refuses to start if `CODEX_HOME` doesn't exist, and an existing volume doesn't get it from the image, hence the `mkdir`:

```sh
cd apps/server
docker compose run --rm server sh -c 'mkdir -p "$CODEX_HOME" && codex login --device-auth'
docker compose up -d
docker compose exec server codex login status
```

For Claude instead, set `KASHI_PROVIDER=claude` and `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token` on any machine).

For a local eval in the image on Claude, build from the repository root and pass the token:

```sh
docker build -f apps/server/Dockerfile -t kashi-koi-server:local .
docker run --rm -e KASHI_PROVIDER=claude -e CLAUDE_CODE_OAUTH_TOKEN \
  kashi-koi-server:local node --import tsx apps/server/src/eval.ts kaeru
```

The image pins Codex 0.179.0 and Claude Code 2.1.337, and turns off Claude Code's autoupdater and nonessential traffic.

## API

- `GET /health`
- `GET /v1/analyses/:fingerprint`: public, no listing, `Cache-Control: no-store`.
  - `202 {status: "queued" | "running"}` while a job is in progress, even when an older analysis exists
  - `202 {status: "failed", error}` when the last job failed and is newer than the stored analysis, or there is none. An older failure leaves the analysis served
  - `200` the analysis
  - `404` otherwise
- `POST /v1/analyses` with `Authorization: Bearer $KASHI_ADMIN_TOKEN` and `{title, artist?, lines, force?}`. Returns `200` with the existing analysis, or queues a job and returns `202 {fingerprint, status}`. `force` re-analyses a song that already has one. If that fails, `GET` returns the failure until a forced retry succeeds. The previous analysis stays in the database but isn't served in the meantime.

- `GET /v1/analyses/:fingerprint/breakdowns/:start`: public, `Cache-Control: no-store`. Returns `200` with a cached breakdown or `404` when none exists. `start` is the sentence's zero-based first line index.
- `POST /v1/analyses/:fingerprint/breakdowns/:start` with the same admin bearer token, no body required. Returns a cached breakdown or generates, validates and stores one synchronously, with one retry on validation failure. Returns `200` on success, `404` for a missing analysis or invalid sentence start, `429` for usage limits, `503` when the waiting queue is full, and `502` for generation failures. Concurrent requests for one key share the result; at most two breakdown generations run at once, with two waiting requests. Each attempt has a 60 second timeout and at most two attempts, bounding queue wait plus generation at 240 seconds.

Song analyses use `schemaVersion: 3`, with `{title, about, lines, sentences}` plus server metadata. Each sentence is `{start, end, translation, quiz}`. A quiz is `{phrase, decoys: [{phrase, reason}]}` or `null`; both decoys replace the first occurrence of the same phrase. Quizzes on English-only lyrics or phrases already shown in the lyrics are rejected. Reasons may quote Japanese. The final attempt drops invalid quizzes to `null` while structural errors still fail. Long sentences are advice sent back on the first attempt only.

A breakdown contains `{fingerprint, start, model, createdAt, chunks}`; each chunk has `{text, reading, english, steps, note}`, and each step has `{japanese, reading, english}`. Coverage compares only Japanese characters. Chunk and step readings must be hiragana, and kanji requires a reading. Chunk `english` is empty or an exact substring of the sentence translation. Replacing an analysis deletes its cached breakdowns.

The initial migration was regenerated for a fresh database. Wipe the existing VPS database before deploying this schema.

`lines` are the song's lyric lines as `lyricLines` from `@kashi-koi/shared/lyrics` returns them, so the fingerprint matches the app's.

## Backfill

Queues every synced Japanese song in the owner's Navidrome library that has no analysis, at low priority, then prints how many songs it queued, skipped or already had.

```sh
npm run backfill -w @kashi-koi/server
docker compose exec server node --import tsx apps/server/src/backfill.ts
```

## Eval

Runs the same two-attempt validation and quiz dropping as the worker on the original lyrics in `apps/server/eval/` and prints each analysis next to its lines, with About, gap phrases and decoy reasons, first-attempt advice, dropped quizzes, timings and fixture checks. It uses the real `KASHI_PROVIDER` login and spends subscription usage. Pass a fixture name to run only that one, or a path (containing `/`) to run any fixture file. Paths are relative to where you run the command.

```sh
npm run eval -w @kashi-koi/server
npm run eval -w @kashi-koi/server -- kaeru
npm run eval -w @kashi-koi/server -- ./my-song.json
docker compose exec server node --import tsx apps/server/src/eval.ts kaeru
```

A fixture is `{title, artist?, lines, checks?}`. `checks` is only printed in the report, never sent to the model.

## Codex and Claude

Codex runs `codex exec` in a fresh empty temp directory with the prompt on stdin, the JSON schema in `--output-schema` and the answer read from `-o`. It is ephemeral and read-only, ignores the host's config, rules, apps and plugins, and has shell and web search off.

Claude runs `claude -p` in a fresh empty temp directory, with the prompt on stdin and the JSON schema in `--json-schema`; the answer is the result's `structured_output`. A short `--system-prompt` replaces Claude Code's coding-agent prompt, `--tools ""` turns every tool off, and `--safe-mode` with `--strict-mcp-config` keeps the host's CLAUDE.md, skills, plugins, hooks and MCP servers out of analyses, while the login still works. Sessions are not saved.

With either, analyses have a 5 minute timeout per attempt; breakdowns have 60 seconds. Switching provider or model does not redo existing analyses: they are keyed by lyrics, and the model is only recorded.

Usage and rate limits pause the queue instead of failing the job.

Other analyzer failures retry up to three attempts. The final job error includes the last error message, with Japanese script removed and the message length bounded. Boot recovery preserves the previous error if the final attempt was interrupted.
