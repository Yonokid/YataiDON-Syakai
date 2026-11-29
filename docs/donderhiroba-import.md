# Donder Hiroba import: what the backend needs

The web app can read a player's scores from Donder Hiroba and match them to charts on this server. The backend only has
to accept the matched scores. Until it does, the page previews the import and then says the server does not support it.

## How it works

1. The player drags the "Hiroba → YataiDON" bookmark from `/import/donderhiroba` to the bookmarks bar.
2. On a logged-in donderhiroba.jp tab it loads `hiroba_sync.js` from the web app. The script reads the player's score
   pages with GET requests only. The Donder Hiroba login never leaves the browser, and the script has no access code.
3. "Send to YataiDON" opens `/import/donderhiroba` and passes the scores with `postMessage` (both sides check the other
   side's origin). Pasting the copied data works too.
4. The page matches titles to `GET /songs`, compares with `scores` from `GET /user`, and shows what would be imported.
5. On "Import" it calls the endpoint below.

## `POST /import_donderhiroba?access_code=<access code>`

`multipart/form-data` (like `/import_t14_password`, so no CORS preflight) with one field, `scores`: a JSON array.

```json
[
  {"hash": "<course chart hash>", "difficulty": 3, "crown": 2, "score": 972600,
   "good": 774, "ok": 57, "bad": 0, "drumroll": 96, "max_combo": 831}
]
```

| Field | Meaning |
| --- | --- |
| `difficulty` | 0 easy, 1 normal, 2 hard, 3 oni, 4 ura |
| `crown` | 0 none, 1 clear, 2 full combo, 3 donderful combo |
| `score` | 0 to 9,999,999 |

The array is about 140 bytes per chart: roughly 200 KB for a heavy player.

Response `200`:

```json
{"imported": 1200, "skipped": 30, "rejected": 4}
```

- `404` / `405`: the page reports "not supported yet".
- `429`: too many imports; the page asks to try later.
- Anything else that is not 2xx: a generic error.

## Rules for the server

The page filters too, but the server must not trust it.

1. Reject a row with a value out of range, an unknown `(hash, difficulty)`, or, when the chart's note count is known,
   `good + ok + bad` that differs from it.
2. Keep the best: insert a row only if it beats the account's best for that chart (crown first, then score). Never
   replace or delete an existing score. Importing the same data again then adds nothing.
3. Compute `rank` from `score` on the server (the game's `rank_for_score`).
4. There is no replay and no play date: store no input log, and no played-at time (or the import time).
5. Limit the size of the field and the number of rows, and rate-limit per account.

## Trust: decide this before shipping

**The data cannot be verified.** It comes from the player's own browser, so anyone can send made-up scores with any HTTP
client. The T14 password import is different, since the server decodes the password itself. Suggested:

- Mark imported rows (for example `source = 'donderhiroba'`) so they can be shown, filtered or removed.
- Keep them out of song leaderboards and rating, or show them as imported there.
- Do not grant Don points, medals, titles, campaign progress or unlocks for them.
- Let them go through the existing suspicious-score checks.

The privacy page should say that Donder Hiroba scores can be imported and what is stored.

## Recommended: send `notes` in `GET /songs`

Different songs share titles (for example "ALIVE" / "ALiVE", or a cover and the original), and Donder Hiroba gives only
the title. If each entry of `GET /songs` also has `notes` (the chart's note count, as `good + ok + bad` of a full play),
the page tells them apart and refuses a play that belongs to a different chart. The page already uses the field when it
is there; nothing else is needed. Without it, such titles are left out and listed.

Measured on one real account (1,305 played charts) against an ESE-based song list:

| `GET /songs` | Course charts matched | Several charts, left out | Different note count, left out | Not on the server |
| --- | --- | --- | --- | --- |
| without `notes` | 1,208 | 42 titles | — | 13 titles |
| with `notes` | 1,245 | 15 titles | 9 titles | 13 titles |

Without `notes`, a title that has one chart here is trusted. In the same data about 5 of 1,152 such plays had a note
count that did not fit the chart, so a few of them would land on a chart that is not quite the one played.

Picking by "newest arcade version" (`data/versions.json`) was tried and dropped: for 16 to 21 % of the picks that could
be checked, the chart's note count did not fit the play.

## Reference

Framework-free Python for the checks and the keep-best merge:

```python
MAX_ROWS = 20_000
LIMITS = {"difficulty": 4, "crown": 3, "score": 9_999_999, "good": 100_000, "ok": 100_000, "bad": 100_000,
          "drumroll": 100_000, "max_combo": 100_000}


def rank_for_score(score):
    """The game's rank: 1 white .. 7 rainbow."""
    for limit, rank in ((1_000_000, 7), (950_000, 6), (900_000, 5), (800_000, 4), (700_000, 3), (600_000, 2)):
        if score >= limit:
            return rank
    return 1


def plan_import(rows, charts, best):
    """rows: the decoded `scores` array.
    charts: {(hash, difficulty): note count, or None if unknown} for the charts this server has.
    best: {(hash, difficulty): (crown, score)}, the account's best.
    Returns (rows to insert, number skipped as not better, number rejected)."""
    if not isinstance(rows, list) or len(rows) > MAX_ROWS:
        raise ValueError("bad scores")
    chosen, rejected = {}, 0
    for row in rows:
        if not (isinstance(row, dict) and isinstance(row.get("hash"), str)
                and all(type(row.get(k)) is int and 0 <= row[k] <= top for k, top in LIMITS.items())):
            rejected += 1
            continue
        key = (row["hash"], row["difficulty"])
        if key not in charts or (charts[key] is not None and row["good"] + row["ok"] + row["bad"] != charts[key]):
            rejected += 1
            continue
        old = chosen.get(key)
        if old is None or (row["crown"], row["score"]) > (old["crown"], old["score"]):
            chosen[key] = {k: row[k] for k in ("hash", *LIMITS)} | {"rank": rank_for_score(row["score"])}
    new = [row for key, row in chosen.items() if key not in best or (row["crown"], row["score"]) > best[key]]
    return new, len(chosen) - len(new), rejected
```
