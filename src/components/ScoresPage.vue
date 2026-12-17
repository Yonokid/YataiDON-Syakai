<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useSongDisplay } from '../composables/useSongDisplay'
import versionHashes from '../data/versions.json'
import type { UserData } from '../types'
import BestSongs from './BestSongs.vue'
import TabNav from './TabNav.vue'
import CrownIcon from './CrownIcon.vue'
import DifficultyBadge from './DifficultyBadge.vue'
import Pager from './Pager.vue'
import ScoreDetail from './ScoreDetail.vue'
import CrownGauge from './CrownGauge.vue'

interface CatalogSong {
  hash: string
  title: Record<string, string>
  subtitle: Record<string, string>
  difficulty: number
  level: number
  genre: string
  donder_power_max: number
}

const tab = ref<'all' | 'best' | 'stats'>('all')
const tabs = computed(() => [
  { value: 'all' as const, label: t('scores.tabAll') },
  { value: 'best' as const, label: t('scores.bestSongsTitle') },
  { value: 'stats' as const, label: t('scores.statsTitle') },
])

const API_BASE_URL = import.meta.env.NETWORK_URL
const CROWN_TIERS = [
  { tier: 1, labelKey: 'scores.tierClear' },
  { tier: 2, labelKey: 'scores.tierFullCombo' },
  { tier: 3, labelKey: 'scores.tierDonderful' },
] as const
const CROWN_CLASSES = ['crown-none', 'crown-clear', 'crown-fc', 'crown-dfc']
const DIFFICULTY_ONI = 3
const DIFFICULTY_URA = 4
const DIFFICULTY_TOWER = 5
const DIFFICULTY_DAN = 6

const props = defineProps<{ user: UserData; accessCode: string }>()
const { t } = useI18n()
const { songTitle, difficultyLabel } = useSongDisplay()

const jumpingHash = ref<string | null>(null)
const jumpError = ref('')
const search = ref('')

const openScoreId = ref<number | null>(null)

// Links and buttons inside the row keep their own action.
function toggleRow(event: Event, scoreId: number) {
  if ((event.target as Element).closest('a, button')) return
  openScoreId.value = openScoreId.value === scoreId ? null : scoreId
}

const PAGE_SIZE = 10
const page = ref(1)
watch(search, () => (page.value = 1))

const filteredScores = computed(() => {
  const q = search.value.trim().toLowerCase()
  const recent = [...props.user.scores].sort((a, b) => b.score_id - a.score_id)
  if (!q) return recent
  return recent.filter((entry) => songTitle(entry.title).toLowerCase().includes(q))
})

const pagedScores = computed(() => filteredScores.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))

async function sendToGame(hash: string) {
  jumpingHash.value = hash
  jumpError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/request_song_jump?access_code=${encodeURIComponent(props.accessCode)}&hash=${encodeURIComponent(hash)}`,
      { method: 'POST' },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
  } catch {
    jumpError.value = t('diffChart.jumpError')
  } finally {
    jumpingHash.value = null
  }
}

// Crown statistics
const catalog = ref<CatalogSong[]>([])
const catalogStatus = ref<'loading' | 'loaded' | 'error'>('loading')
const selectedVersion = ref('all')
const selectedDifficulty = ref('all')
const SORT_OPTIONS = ['genre', 'levelAsc', 'levelDesc', 'powerAsc', 'powerDesc'] as const
const selectedSort = ref<(typeof SORT_OPTIONS)[number]>('genre')

onMounted(async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/songs`)
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    const data: { songs: CatalogSong[] } = await response.json()
    catalog.value = data.songs
    catalogStatus.value = 'loaded'
  } catch {
    catalogStatus.value = 'error'
  }
})

const versionGroups = computed(() => {
  const groups = new Map<string, string[]>()
  for (const key of Object.keys(versionHashes).sort()) {
    const category = key.split('/')[0]!
    groups.set(category, [...(groups.get(category) ?? []), key])
  }
  return [...groups]
})

function versionLabel(key: string) {
  return key.split('/').slice(1).join('/').replace(/^\d+\s+/, '')
}

const difficultyOptions = computed(() =>
  [...new Set(catalog.value.map((s) => s.difficulty))]
    .filter((d) => d !== DIFFICULTY_TOWER && d !== DIFFICULTY_DAN)
    .sort((a, b) => a - b),
)

function difficultyMatches(d: number): boolean {
  if (selectedDifficulty.value === 'all') return true
  if (selectedDifficulty.value === 'oni_ura') return d === DIFFICULTY_ONI || d === DIFFICULTY_URA
  return d === Number(selectedDifficulty.value)
}

const crownByKey = computed(() => {
  const map = new Map<string, number>()
  for (const entry of props.user.scores) map.set(`${entry.hash}-${entry.difficulty}`, entry.crown)
  return map
})

const selectedHashes = computed(() =>
  selectedVersion.value === 'all'
    ? null
    : new Set((versionHashes as Record<string, string[]>)[selectedVersion.value] ?? []),
)

function inSelection(hash: string, difficulty: number) {
  return (selectedHashes.value === null || selectedHashes.value.has(hash)) && difficultyMatches(difficulty)
}

const possibleCharts = computed(() => catalog.value.filter((s) => inSelection(s.hash, s.difficulty)))

function sumBestPerSong<T extends { title: Record<string, string>; subtitle: Record<string, string> }>(
  items: T[],
  value: (item: T) => number,
) {
  const best = new Map<string, number>()
  for (const item of items) {
    const key = songKey(item)
    best.set(key, Math.max(best.get(key) ?? 0, value(item)))
  }
  let total = 0
  for (const v of best.values()) total += v
  return total
}

const donderPower = computed(() => {
  const selected = new Set(possibleCharts.value.map((s) => s.hash))
  return sumBestPerSong(
    props.user.scores.filter((s) => selected.has(s.hash)),
    (s) => s.donder_power,
  )
})
const donderPowerMax = computed(() => sumBestPerSong(possibleCharts.value, (s) => s.donder_power_max))
const donderPowerPercent = computed(() =>
  donderPowerMax.value === 0 ? 0 : (donderPower.value / donderPowerMax.value) * 100,
)

const crownStats = computed(() =>
  CROWN_TIERS.map(({ tier, labelKey }) => {
    const possible = possibleCharts.value.length
    const obtained = possibleCharts.value.filter(
      (s) => (crownByKey.value.get(`${s.hash}-${s.difficulty}`) ?? 0) >= tier,
    ).length
    return { labelKey, obtained, possible, percent: possible === 0 ? 0 : (obtained / possible) * 100 }
  }),
)

const judgeTotals = computed(() => {
  const s = props.user.scores
  const sum = (k: 'good' | 'ok' | 'bad' | 'drumroll') => s.reduce((n, e) => n + e[k], 0)
  return [
    { labelKey: 'scores.good', value: sum('good') },
    { labelKey: 'scores.ok', value: sum('ok') },
    { labelKey: 'scores.bad', value: sum('bad') },
    { labelKey: 'common.maxCombo', value: Math.max(0, ...s.map((e) => e.max_combo)) },
    { labelKey: 'scores.drumroll', value: sum('drumroll') },
  ]
})

function crownClass(crown: number) {
  return CROWN_CLASSES[crown] ?? CROWN_CLASSES[0]
}

// Same song, different difficulties, share the same TITLE/SUBTITLE (populate_songs.py parses
// them once per file, outside the per-difficulty loop) -- there's no other field tying charts
// of one song together, so that pair is the grouping key.
function songKey(s: Pick<CatalogSong, 'title' | 'subtitle'>) {
  return `${JSON.stringify(s.title)}|${JSON.stringify(s.subtitle)}`
}

interface GenreRow {
  key: string
  title: Record<string, string>
  hash: string
  rowCrown: number | null
  badges: { difficulty: number; crown: number; hash: string }[]
  genre: string
  level: number
  powerPercent: number
}

const powerByKey = computed(() => new Map(props.user.scores.map((s) => [`${s.hash}-${s.difficulty}`, s.donder_power])))

// Per-song crown breakdown -- only meaningful for one version at a time
// (the catalog has thousands of songs; "all versions" would produce an unusable wall).
const songRows = computed(() => {
  if (selectedVersion.value === 'all') return []
  const hashSet = new Set((versionHashes as Record<string, string[]>)[selectedVersion.value] ?? [])
  const inVersion = catalog.value.filter((s) => hashSet.has(s.hash))

  const bySong = new Map<string, CatalogSong[]>()
  for (const s of inVersion) {
    const key = songKey(s)
    if (!bySong.has(key)) bySong.set(key, [])
    bySong.get(key)!.push(s)
  }

  const rows: GenreRow[] = []
  for (const group of bySong.values()) {
    const charts = group.filter((s) => difficultyMatches(s.difficulty))
    if (charts.length === 0) continue
    const sorted = [...charts].sort((a, b) => a.difficulty - b.difficulty)
    const badges = sorted.map((s) => ({
      difficulty: s.difficulty,
      crown: crownByKey.value.get(`${s.hash}-${s.difficulty}`) ?? 0,
      hash: s.hash,
    }))
    const lowest = Math.min(...badges.map((b) => b.crown))
    const allCrowned = lowest > 0
    const power = Math.max(...sorted.map((s) => powerByKey.value.get(`${s.hash}-${s.difficulty}`) ?? 0))
    const powerMax = Math.max(...sorted.map((s) => s.donder_power_max))
    rows.push({
      key: songKey(sorted[0]!),
      title: sorted[0]!.title,
      hash: sorted[sorted.length - 1]!.hash,
      rowCrown: allCrowned || badges.every((b) => b.crown === lowest) ? lowest : null,
      badges,
      genre: sorted[0]!.genre,
      level: Math.max(...sorted.map((s) => s.level)),
      powerPercent: powerMax === 0 ? 0 : (power / powerMax) * 100,
    })
  }
  return rows
})

const sections = computed(() => {
  const sort = selectedSort.value
  const direction = sort.endsWith('Desc') ? -1 : 1
  const value = (row: GenreRow) => (sort.startsWith('level') ? row.level : sort.startsWith('power') ? row.powerPercent : 0)
  const rows = [...songRows.value].sort(
    (a, b) => direction * (value(a) - value(b)) || songTitle(a.title).localeCompare(songTitle(b.title)),
  )
  if (sort !== 'genre') return rows.length ? [{ genre: '', rows }] : []

  const byGenre = new Map<string, GenreRow[]>()
  for (const row of rows) {
    if (!byGenre.has(row.genre)) byGenre.set(row.genre, [])
    byGenre.get(row.genre)!.push(row)
  }
  return [...byGenre.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([genre, rows]) => ({ genre, rows }))
})
</script>

<template>
  <div class="flex w-full max-w-3xl flex-col gap-4">
    <TabNav v-model="tab" :tabs="tabs" />

    <section v-show="tab === 'all'" class="flex w-full flex-col gap-2">
      <input v-model="search" type="text" :placeholder="$t('scores.searchPlaceholder')" class="field w-full" />
      <p v-if="user.scores.length === 0" class="muted">{{ $t('common.noScoresYet') }}</p>
      <p v-else-if="filteredScores.length === 0" class="muted">{{ $t('scores.noResults') }}</p>
      <div v-else class="card w-full overflow-x-auto p-0">
        <table class="w-full border-collapse text-xs whitespace-nowrap">
          <thead>
            <tr>
              <th class="th-cell">{{ $t('common.song') }}</th>
              <th class="th-cell">{{ $t('common.difficulty') }}</th>
              <th class="th-cell">{{ $t('common.level') }}</th>
              <th class="th-cell">{{ $t('common.score') }}</th>
              <th class="th-cell">{{ $t('common.crown') }}</th>
              <th class="th-cell">{{ $t('common.rank') }}</th>
              <th class="th-cell">{{ $t('common.maxCombo') }}</th>
              <th class="th-cell"></th>
            </tr>
          </thead>
          <tbody>
            <template v-for="entry in pagedScores" :key="`${entry.hash}-${entry.difficulty}`">
            <tr
              class="cursor-pointer"
              tabindex="0"
              :aria-expanded="openScoreId === entry.score_id"
              :title="$t('scores.details')"
              @click="toggleRow($event, entry.score_id)"
              @keydown.enter="toggleRow($event, entry.score_id)"
            >
              <td class="td-cell">
                <router-link :to="`/songs/${entry.hash}`" class="row-link">{{ songTitle(entry.title) }}</router-link>
              </td>
              <td class="td-cell"><DifficultyBadge :difficulty="entry.difficulty" /></td>
              <td class="td-cell">{{ entry.level }}</td>
              <td class="td-cell">{{ entry.score.toLocaleString() }}</td>
              <td class="td-cell"><CrownIcon :crown="entry.crown" /></td>
              <td class="td-cell">{{ entry.rank }}</td>
              <td class="td-cell">{{ entry.max_combo }}</td>
              <td class="td-cell">
                <button
                  type="button"
                  class="btn"
                  :disabled="jumpingHash === entry.hash"
                  @click="sendToGame(entry.hash)"
                >
                  {{ jumpingHash === entry.hash ? $t('common.sending') : $t('common.sendToGame') }}
                </button>
                <a
                  v-if="entry.has_replay"
                  :href="`/play/?replay=${entry.score_id}`"
                  target="_blank"
                  rel="noopener"
                  class="btn"
                >
                  {{ $t('common.watchReplay') }}
                </a>
                <button v-else type="button" class="btn" disabled>{{ $t('common.watchReplay') }}</button>
              </td>
            </tr>
            <tr v-if="openScoreId === entry.score_id">
              <td class="td-cell whitespace-normal" colspan="8">
                <ScoreDetail :entry="entry" :access-code="accessCode" />
              </td>
            </tr>
            </template>
          </tbody>
        </table>
      </div>
      <Pager v-model="page" :total="filteredScores.length" :page-size="PAGE_SIZE" />
      <p v-if="jumpError" class="error-text text-sm">{{ jumpError }}</p>
    </section>

    <div v-show="tab === 'best'"><BestSongs :scores="user.scores" /></div>

    <section v-show="tab === 'stats'" class="card flex w-full flex-col gap-2">
      <h2 class="text-lg font-bold">{{ $t('scores.totalsTitle') }}</h2>
      <dl class="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div v-for="stat in judgeTotals" :key="stat.labelKey" class="flex flex-col">
          <dt class="muted text-xs">{{ $t(stat.labelKey) }}</dt>
          <dd class="text-lg font-bold">{{ stat.value.toLocaleString() }}</dd>
        </div>
      </dl>
    </section>

    <section v-show="tab === 'stats'" class="card flex w-full flex-col gap-2">
      <h2 class="text-lg font-bold">{{ $t('scores.statsTitle') }}</h2>
      <div class="flex flex-wrap gap-2">
        <select v-model="selectedVersion" class="field">
          <option value="all">{{ $t('scores.allVersions') }}</option>
          <optgroup v-for="[category, keys] in versionGroups" :key="category" :label="category">
            <option v-for="key in keys" :key="key" :value="key">{{ versionLabel(key) }}</option>
          </optgroup>
        </select>
        <select v-model="selectedDifficulty" class="field">
          <option value="all">{{ $t('scores.allDifficulties') }}</option>
          <option v-for="d in difficultyOptions" :key="d" :value="d">{{ difficultyLabel(d) }}</option>
          <option value="oni_ura">{{ $t('scores.oniUra') }}</option>
        </select>
        <select v-if="selectedVersion !== 'all'" v-model="selectedSort" class="field">
          <option v-for="option in SORT_OPTIONS" :key="option" :value="option">{{ $t(`scores.sort.${option}`) }}</option>
        </select>
      </div>
      <p v-if="catalogStatus === 'loading'">{{ $t('common.loading') }}</p>
      <p v-else-if="catalogStatus === 'error'" class="error-text">{{ $t('common.serverError') }}</p>
      <CrownGauge
        v-else
        :possible="crownStats[0]!.possible"
        :clear="crownStats[0]!.obtained"
        :fc="crownStats[1]!.obtained"
        :dfc="crownStats[2]!.obtained"
      />
      <p v-if="catalogStatus === 'loaded'" class="text-sm tabular-nums">
        <span class="muted">{{ $t('scores.donderPower') }}</span>
        <span class="ml-2 text-lg font-bold">{{ donderPower.toFixed(2) }}</span>
        <span class="muted"> / {{ donderPowerMax.toFixed(2) }} ({{ donderPowerPercent.toFixed(2) }}%)</span>
      </p>

      <p v-if="selectedVersion === 'all'" class="muted">{{ $t('scores.selectVersionForBreakdown') }}</p>
      <template v-else>
        <div v-for="section in sections" :key="section.genre" class="flex flex-col gap-2">
          <h3 v-if="section.genre" class="font-bold">{{ section.genre }}</h3>
          <table class="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th class="th-cell">{{ $t('common.song') }}</th>
                <th class="th-cell">{{ $t('common.difficulty') }}</th>
                <th class="th-cell">{{ $t('common.level') }}</th>
                <th class="th-cell">{{ $t('scores.donderPower') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in section.rows"
                :key="row.key"
                :class="row.rowCrown !== null ? crownClass(row.rowCrown) : ''"
              >
                <td class="td-cell">
                  <router-link :to="`/songs/${row.hash}`" class="row-link">{{ songTitle(row.title) }}</router-link>
                </td>
                <td class="td-cell">
                  <span class="flex flex-wrap gap-1">
                    <button
                      v-for="badge in row.badges"
                      :key="badge.difficulty"
                      type="button"
                      class="rounded-chip px-1.5 py-0.5 text-xs"
                      :class="row.rowCrown === null ? crownClass(badge.crown) : ''"
                      :disabled="jumpingHash === badge.hash"
                      :title="$t('common.sendToGame')"
                      @click="sendToGame(badge.hash)"
                    >
                      <template v-if="jumpingHash === badge.hash">{{ $t('common.sending') }}</template>
                      <DifficultyBadge v-else :difficulty="badge.difficulty" />
                    </button>
                  </span>
                </td>
                <td class="td-cell tabular-nums">{{ row.level }}</td>
                <td class="td-cell tabular-nums">{{ row.powerPercent.toFixed(2) }}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      <p v-if="jumpError" class="error-text text-sm">{{ jumpError }}</p>
    </section>
  </div>
</template>

<style scoped>
.crown-clear {
  background-color: rgba(192, 192, 192, 0.35);
}

.crown-fc {
  background-color: rgba(255, 215, 0, 0.35);
}

.crown-dfc {
  background: linear-gradient(
    90deg,
    rgba(255, 0, 0, 0.35),
    rgba(255, 165, 0, 0.35),
    rgba(255, 255, 0, 0.35),
    rgba(0, 255, 0, 0.35),
    rgba(0, 191, 255, 0.35),
    rgba(148, 0, 211, 0.35)
  );
}
</style>
