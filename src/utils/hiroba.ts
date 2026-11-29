// Donder Hiroba scores -> YataiDON charts, for the import page.
//
// Donder Hiroba knows a play by its Japanese title and course; the server knows a chart by its course hash. GET /songs
// lists every chart with its titles, so the two are joined here: titles are reduced to letters and digits after NFKC and
// lower case ("‐" and "-", "Ⅱ" and "II", full and half width all agree).
//
// A score put on the wrong chart is worse than one left out, so nothing is guessed. Different songs share titles; when
// the server sends a chart's note count (`notes`, optional), a play only goes to a chart whose count equals its
// good + ok + bad, which also tells those songs apart. Without it, a title with several charts is listed, not imported.

export interface CatalogChart {
  hash: string
  title: Record<string, string>
  subtitle: Record<string, string>
  difficulty: number
  // good + ok + bad of a full play
  notes?: number
}

export interface ImportScore {
  hash: string
  difficulty: number
  crown: number
  score: number
  good: number
  ok: number
  bad: number
  drumroll: number
  max_combo: number
}

export interface ImportRow extends ImportScore {
  title: Record<string, string>
  // the best score on this server before the import, if there is one
  before: number | null
}

export interface ImportPlan {
  // plays that beat what the account has
  rows: ImportRow[]
  // charts matched but not better than what the account has
  notBetter: number
  matched: number
  unknown: string[]
  ambiguous: string[]
  // the title is there, but no chart of it has the play's note count
  differs: string[]
}

export interface HirobaPlay {
  title: string
  difficulty: number
  crown: number
  score: number
  good: number
  ok: number
  bad: number
  drumroll: number
  max_combo: number
}

const MAX_PLAYS = 20000

export function normalizeTitle(title: string) {
  return title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}

function count(value: unknown, max: number) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : null
}

// The data from the bookmarklet (postMessage or pasted). Throws on anything that is not it; a chart with a value out of
// range is left out.
export function parseHirobaData(input: unknown): HirobaPlay[] {
  const data = typeof input === 'string' ? (JSON.parse(input) as unknown) : input
  const scores = (data as { scores?: unknown } | null)?.scores
  if (!scores || typeof scores !== 'object') throw new Error('not Donder Hiroba data')

  const plays: HirobaPlay[] = []
  for (const song of Object.values(scores as Record<string, unknown>)) {
    const { title, levels } = (song ?? {}) as { title?: unknown; levels?: unknown }
    if (typeof title !== 'string' || !title || !levels || typeof levels !== 'object') continue
    for (const [level, value] of Object.entries(levels as Record<string, unknown>)) {
      // Donder Hiroba's courses: 1 easy .. 4 oni, 5 ura
      const difficulty = Number(level) - 1
      if (!Number.isInteger(difficulty) || difficulty < 0 || difficulty > 4 || plays.length >= MAX_PLAYS) continue
      const play = (value ?? {}) as Record<string, unknown>
      const crown = count(play.crown ?? 0, 3)
      const score = count(play.score, 9_999_999)
      const good = count(play.good ?? 0, 100_000)
      const ok = count(play.ok ?? 0, 100_000)
      const bad = count(play.bad ?? 0, 100_000)
      const drumroll = count(play.roll ?? 0, 100_000)
      const maxCombo = count(play.maxCombo ?? 0, 100_000)
      if (
        crown === null ||
        score === null ||
        good === null ||
        ok === null ||
        bad === null ||
        drumroll === null ||
        maxCombo === null
      )
        continue
      plays.push({ title, difficulty, crown, score, good, ok, bad, drumroll, max_combo: maxCombo })
    }
  }
  if (!plays.length) throw new Error('no scores')
  return plays
}

interface Best {
  hash: string
  difficulty: number
  crown: number
  score: number
}

// crown first, then score: the game's own rule for keeping the best
function beats(a: { crown: number; score: number }, b: { crown: number; score: number }) {
  return a.crown !== b.crown ? a.crown > b.crown : a.score > b.score
}

export function planImport(plays: HirobaPlay[], catalog: CatalogChart[], mine: Best[]): ImportPlan {
  const byTitle = new Map<string, Map<string, CatalogChart>>()
  for (const chart of catalog) {
    for (const title of new Set(Object.values(chart.title).map(normalizeTitle))) {
      if (!title) continue
      const key = `${chart.difficulty}:${title}`
      let charts = byTitle.get(key)
      if (!charts) byTitle.set(key, (charts = new Map()))
      charts.set(chart.hash, chart)
    }
  }

  const best = new Map<string, Best>()
  for (const score of mine) {
    const key = `${score.difficulty}:${score.hash}`
    const old = best.get(key)
    if (!old || beats(score, old)) best.set(key, score)
  }

  const chosen = new Map<string, { play: HirobaPlay; chart: CatalogChart }>()
  const unknown = new Set<string>()
  const ambiguous = new Set<string>()
  const differs = new Set<string>()
  for (const play of plays) {
    const titled = [...(byTitle.get(`${play.difficulty}:${normalizeTitle(play.title)}`)?.values() ?? [])]
    const judged = play.good + play.ok + play.bad
    const candidates = titled.filter((chart) => chart.notes === undefined || chart.notes === judged)
    const chart = candidates[0]
    if (!titled.length) unknown.add(play.title)
    else if (!chart) differs.add(play.title)
    else if (candidates.length > 1) ambiguous.add(play.title)
    else {
      const key = `${play.difficulty}:${chart.hash}`
      const old = chosen.get(key)
      if (!old || beats(play, old.play)) chosen.set(key, { play, chart })
    }
  }

  const rows: ImportRow[] = []
  let notBetter = 0
  for (const [key, { play, chart }] of chosen) {
    const old = best.get(key)
    if (old && !beats(play, old)) {
      notBetter++
      continue
    }
    const { title: _, ...values } = play
    rows.push({ ...values, hash: chart.hash, title: chart.title, before: old?.score ?? null })
  }
  rows.sort((a, b) => b.difficulty - a.difficulty || b.score - a.score)

  return {
    rows,
    notBetter,
    matched: chosen.size,
    unknown: [...unknown],
    ambiguous: [...ambiguous],
    differs: [...differs],
  }
}

// what the server gets for a row
export function toImportScore(row: ImportRow): ImportScore {
  const { hash, difficulty, crown, score, good, ok, bad, drumroll, max_combo } = row
  return { hash, difficulty, crown, score, good, ok, bad, drumroll, max_combo }
}
