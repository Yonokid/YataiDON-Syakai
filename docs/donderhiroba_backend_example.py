"""Example backend for POST /import_donderhiroba (see donderhiroba-import.md).

The table and column names are made up: replace the SQL with your own. Everything that matters is import_scores(),
which needs only sqlite3. The FastAPI route (at the bottom, commented out) is the thin part.

Changes to the database:
    ALTER TABLE scores ADD COLUMN source TEXT;                      -- NULL = played in the game
    CREATE TABLE import_log (access_code TEXT NOT NULL, at INTEGER NOT NULL);
Leaderboards, rating, points and titles then count only  WHERE source IS NULL.
"""
import json
import time

MAX_BYTES = 4 * 1024 * 1024
MAX_ROWS = 20_000
IMPORTS_PER_HOUR = 5
LIMITS = {"difficulty": 4, "crown": 3, "score": 9_999_999, "good": 100_000, "ok": 100_000, "bad": 100_000,
          "drumroll": 100_000, "max_combo": 100_000}
# A chart's note count, learnt from plays made in the game: a finished play judges every note. Skipped plays have
# rank 0, and imported rows must not vouch for themselves.
NOTES_SQL = """SELECT hash, difficulty, MAX(good + ok + bad) FROM scores
               WHERE source IS NULL AND rank > 0 GROUP BY hash, difficulty"""


class TooMany(Exception):
    pass


def rank_for_score(score):
    """The game's rank: 1 white .. 7 rainbow."""
    for limit, rank in ((1_000_000, 7), (950_000, 6), (900_000, 5), (800_000, 4), (700_000, 3), (600_000, 2)):
        if score >= limit:
            return rank
    return 1


def plan_import(rows, charts, best):
    """charts: {(hash, difficulty): note count or None}; best: {(hash, difficulty): (crown, score)}.
    Returns (rows to insert, number skipped as not better, number rejected)."""
    if not isinstance(rows, list) or len(rows) > MAX_ROWS:
        raise ValueError("bad scores")
    chosen, rejected = {}, 0
    for row in rows:
        # type(...) is int: JSON true/false must not pass as a number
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
            # only the known fields are copied: whatever else the client sent is dropped
            chosen[key] = {k: row[k] for k in ("hash", *LIMITS)} | {"rank": rank_for_score(row["score"])}
    new = [row for key, row in chosen.items() if key not in best or (row["crown"], row["score"]) > best[key]]
    return new, len(chosen) - len(new), rejected


def import_scores(con, access_code, raw, now=None):
    """The endpoint without the web framework. con: sqlite3 with isolation_level=None; raw: the `scores` form field.
    Returns the response body. Raises TooMany, or ValueError for bad data."""
    now = int(now or time.time())
    if len(raw) > MAX_BYTES:
        raise ValueError("too large")
    rows = json.loads(raw)
    con.execute("BEGIN IMMEDIATE")  # two clicks at once must not insert everything twice
    try:
        recent = con.execute("SELECT COUNT(*) FROM import_log WHERE access_code=? AND at>?",
                             (access_code, now - 3600)).fetchone()[0]
        if recent >= IMPORTS_PER_HOUR:
            raise TooMany
        charts = {(h, d): None for h, d in con.execute("SELECT hash, difficulty FROM songs")}
        for h, d, notes in con.execute(NOTES_SQL):
            if (h, d) in charts:
                charts[h, d] = notes
        best = {}
        for h, d, crown, score in con.execute(
                "SELECT hash, difficulty, crown, score FROM scores WHERE access_code=?", (access_code,)):
            best[h, d] = max(best.get((h, d), (0, 0)), (crown, score))
        new, skipped, rejected = plan_import(rows, charts, best)
        con.executemany(
            """INSERT INTO scores(access_code, hash, difficulty, score, good, ok, bad, drumroll, max_combo, crown, rank,
                                  source)
               VALUES (:access_code, :hash, :difficulty, :score, :good, :ok, :bad, :drumroll, :max_combo, :crown, :rank,
                       'donderhiroba')""",
            [dict(row, access_code=access_code) for row in new])
        con.execute("INSERT INTO import_log VALUES (?, ?)", (access_code, now))
        con.execute("COMMIT")
    except BaseException:
        con.execute("ROLLBACK")
        raise
    return {"imported": len(new), "skipped": skipped, "rejected": rejected}


# --- FastAPI (needs python-multipart for Form) ------------------------------------------------------------------
#
# from fastapi import APIRouter, Form, HTTPException
#
# router = APIRouter()
#
# @router.post("/import_donderhiroba")
# def import_donderhiroba(access_code: str, scores: str = Form()):
#     con = open_db()                              # yours, with isolation_level=None
#     try:
#         if not user_exists(con, access_code):    # yours; not 404, the page reads that as "not supported"
#             raise HTTPException(401, "unknown access code")
#         try:
#             return import_scores(con, access_code, scores)
#         except TooMany:
#             raise HTTPException(429, "too many imports")
#         except ValueError:
#             raise HTTPException(400, "bad scores")
#     finally:
#         con.close()
#
# Optional, and it makes matching much better: add "notes" to each entry of GET /songs
#     notes = {(h, d): n for h, d, n in con.execute(NOTES_SQL)}
#     if (song_hash, difficulty) in notes: entry["notes"] = notes[song_hash, difficulty]
