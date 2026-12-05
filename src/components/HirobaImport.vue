<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useSongDisplay } from '../composables/useSongDisplay'
import { login } from '../stores/auth'
import type { Score, UserData } from '../types'
import CrownIcon from './CrownIcon.vue'
import DifficultyBadge from './DifficultyBadge.vue'

interface CatalogChart {
  hash: string
  title: Record<string, string>
  difficulty: number
  note_count?: number | null
}
interface Play {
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
interface Row extends Omit<Play, 'title'> {
  hash: string
  title: Record<string, string>
  before: number | null
}

const API_BASE_URL = import.meta.env.NETWORK_URL
const HIROBA_ORIGIN = 'https://donderhiroba.jp'
const SHOWN_ROWS = 100

const props = defineProps<{ catalog: CatalogChart[]; scores: Score[]; accessCode: string }>()

const { t } = useI18n()
const { songTitle } = useSongDisplay()

const scriptUrl = new URL(`${import.meta.env.BASE_URL}hiroba_sync.js`, window.location.origin).href
const bookmarklet =
  `javascript:(function(){var s=document.createElement('script');s.src='${scriptUrl}?t='+Date.now();` +
  `s.onerror=function(){alert('Could not load the YataiDON import script.')};document.head.appendChild(s)})()`

const plays = ref<Play[] | null>(null)
const dataError = ref(false)
const pasted = ref('')
const isImporting = ref(false)
const importMessage = ref('')
const importError = ref('')

// "‐"/"-", "Ⅱ"/"II" and full/half width all agree
const normalizeTitle = (title: string) =>
  title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')

function count(value: unknown, max: number) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : null
}

// The bookmarklet's data: { scores: { [song_no]: { title, levels: { [1..5]: {...} } } } }
function parse(input: unknown): Play[] {
  const data = typeof input === 'string' ? (JSON.parse(input) as unknown) : input
  const scores = (data as { scores?: unknown } | null)?.scores
  if (!scores || typeof scores !== 'object') throw new Error('not Donder Hiroba data')
  const result: Play[] = []
  for (const song of Object.values(scores as Record<string, unknown>)) {
    const { title, levels } = (song ?? {}) as { title?: unknown; levels?: unknown }
    if (typeof title !== 'string' || !title || !levels || typeof levels !== 'object') continue
    for (const [level, value] of Object.entries(levels as Record<string, unknown>)) {
      const difficulty = Number(level) - 1
      if (!Number.isInteger(difficulty) || difficulty < 0 || difficulty > 4) continue
      const p = (value ?? {}) as Record<string, unknown>
      const play = {
        title,
        difficulty,
        crown: count(p.crown ?? 0, 3),
        score: count(p.score, 9_999_999),
        good: count(p.good ?? 0, 100_000),
        ok: count(p.ok ?? 0, 100_000),
        bad: count(p.bad ?? 0, 100_000),
        drumroll: count(p.roll ?? 0, 100_000),
        max_combo: count(p.maxCombo ?? 0, 100_000),
      }
      if (Object.values(play).every((v) => v !== null)) result.push(play as Play)
    }
  }
  if (!result.length) throw new Error('no scores')
  return result
}

// Hiroba gives only the title, so a play goes to a chart only when the title and note count agree. A score on the
// wrong chart is worse than one left out. Same rules as the server's pick_rows.
const plan = computed(() => {
  if (!plays.value || !props.catalog.length) return null
  const byTitle = new Map<string, CatalogChart[]>()
  for (const chart of props.catalog) {
    for (const title of new Set(Object.values(chart.title).map(normalizeTitle))) {
      if (!title) continue
      const key = `${chart.difficulty}:${title}`
      byTitle.set(key, [...(byTitle.get(key) ?? []), chart])
    }
  }
  const best = new Map(props.scores.map((s) => [`${s.difficulty}:${s.hash}`, s]))

  const chosen = new Map<string, Row>()
  const unknown = new Set<string>()
  const ambiguous = new Set<string>()
  const differs = new Set<string>()
  for (const play of plays.value) {
    const titled = byTitle.get(`${play.difficulty}:${normalizeTitle(play.title)}`) ?? []
    const judged = play.good + play.ok + play.bad
    const fits = titled.filter((c) => c.note_count == null || c.note_count === judged)
    if (!titled.length) unknown.add(play.title)
    else if (!fits.length) differs.add(play.title)
    else if (fits.length > 1) ambiguous.add(play.title)
    else {
      const chart = fits[0]!
      const key = `${play.difficulty}:${chart.hash}`
      const old = chosen.get(key)
      if (old && (old.crown > play.crown || (old.crown === play.crown && old.score >= play.score))) continue
      const { title: _, ...values } = play
      chosen.set(key, { ...values, hash: chart.hash, title: chart.title, before: best.get(key)?.score ?? null })
    }
  }

  const rows = [...chosen.entries()]
    .filter(([key, row]) => {
      const old = best.get(key)
      return !old || row.crown > old.crown || row.score > old.score
    })
    .map(([, row]) => row)
    .sort((a, b) => b.difficulty - a.difficulty || b.score - a.score)
  const leftOut = (
    [
      ['hiroba.ambiguous', [...ambiguous]],
      ['hiroba.differs', [...differs]],
      ['hiroba.unknown', [...unknown]],
    ] as [string, string[]][]
  ).filter(([, titles]) => titles.length)
  return { rows, notBetter: chosen.size - rows.length, leftOut }
})
const leftOutCount = computed(() => plan.value?.leftOut.reduce((sum, [, titles]) => sum + titles.length, 0) ?? 0)

function explainBookmarklet() {
  window.alert(t('hiroba.dragHint'))
}

function load(input: unknown) {
  dataError.value = false
  importMessage.value = ''
  importError.value = ''
  try {
    plays.value = parse(input)
    pasted.value = ''
  } catch {
    plays.value = null
    dataError.value = true
  }
}

// from the bookmarklet's "Send to YataiDON", in the Donder Hiroba tab that opened this one
function receive(event: MessageEvent) {
  if (event.origin !== HIROBA_ORIGIN || event.source !== window.opener) return
  if (event.data?.type === 'yataidon-hiroba-data') load(event.data.data)
}

async function importScores() {
  if (!plan.value?.rows.length) return
  isImporting.value = true
  importMessage.value = ''
  importError.value = ''
  try {
    const body = new FormData()
    body.set('scores', JSON.stringify(plan.value.rows.map(({ title: _, before: __, ...row }) => row)))
    const response = await fetch(
      `${API_BASE_URL}/import_donderhiroba?access_code=${encodeURIComponent(props.accessCode)}`,
      { method: 'POST', body },
    )
    if (response.status === 429) throw new Error('tooOften')
    if (!response.ok) throw new Error('failed')
    importMessage.value = t('hiroba.done', await response.json())
    const fresh = await fetch(`${API_BASE_URL}/user?access_code=${encodeURIComponent(props.accessCode)}`)
    if (fresh.ok) login(props.accessCode, (await fresh.json()) as UserData)
  } catch (error) {
    importError.value = t(error instanceof Error && error.message === 'tooOften' ? 'hiroba.tooOften' : 'hiroba.error')
  } finally {
    isImporting.value = false
  }
}

onMounted(() => {
  window.addEventListener('message', receive)
  ;(window.opener as Window | null)?.postMessage({ type: 'yataidon-hiroba-ready' }, HIROBA_ORIGIN)
})
onBeforeUnmount(() => window.removeEventListener('message', receive))
</script>

<template>
  <div class="card flex flex-col gap-3">
    <ol class="list-decimal space-y-1 pl-5 text-sm">
      <li>{{ $t('hiroba.step1') }}</li>
      <li>
        {{ $t('hiroba.step2') }}
        <a :href="HIROBA_ORIGIN" target="_blank" rel="noopener" class="row-link">donderhiroba.jp</a>
      </li>
      <li>{{ $t('hiroba.step3') }}</li>
    </ol>
    <a :href="bookmarklet" class="btn btn-primary self-start" @click.prevent="explainBookmarklet">
      {{ $t('hiroba.bookmarklet') }}
    </a>
    <p class="muted text-xs">{{ $t('hiroba.privacy') }}</p>
    <details class="text-sm">
      <summary class="muted cursor-pointer">{{ $t('hiroba.pasteInstead') }}</summary>
      <form class="mt-2 flex flex-col gap-2" @submit.prevent="load(pasted)">
        <textarea
          v-model="pasted"
          rows="3"
          spellcheck="false"
          class="field font-mono text-xs"
          :aria-label="$t('hiroba.pasteInstead')"
        />
        <button type="submit" class="btn self-start" :disabled="!pasted.trim()">{{ $t('hiroba.preview') }}</button>
      </form>
    </details>
    <p v-if="dataError" class="error-text text-sm">{{ $t('hiroba.badData') }}</p>
    <p v-else-if="plays && !catalog.length" class="muted text-sm">{{ $t('hiroba.loading') }}</p>
  </div>

  <div v-if="plan" class="card flex flex-col gap-3">
    <dl class="flex flex-wrap gap-6">
      <div>
        <dt class="muted text-sm">{{ $t('hiroba.toImport') }}</dt>
        <dd class="text-xl font-semibold">{{ plan.rows.length.toLocaleString() }}</dd>
      </div>
      <div>
        <dt class="muted text-sm">{{ $t('hiroba.notBetter') }}</dt>
        <dd class="text-xl font-semibold">{{ plan.notBetter.toLocaleString() }}</dd>
      </div>
      <div>
        <dt class="muted text-sm">{{ $t('hiroba.notMatched') }}</dt>
        <dd class="text-xl font-semibold">{{ leftOutCount.toLocaleString() }}</dd>
      </div>
    </dl>
    <details v-for="[label, titles] in plan.leftOut" :key="label" class="text-sm">
      <summary class="muted cursor-pointer">{{ $t(label, { n: titles.length }) }}</summary>
      <p class="mt-1" lang="ja">{{ titles.join('、') }}</p>
    </details>
    <button
      type="button"
      class="btn btn-primary self-start"
      :disabled="isImporting || !plan.rows.length"
      @click="importScores"
    >
      {{ isImporting ? $t('hiroba.importing') : $t('hiroba.import', { n: plan.rows.length }) }}
    </button>
    <p v-if="importMessage" class="text-sm font-medium">{{ importMessage }}</p>
    <p v-if="importError" class="error-text text-sm">{{ importError }}</p>

    <div v-if="plan.rows.length" class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead>
          <tr>
            <th class="th-cell">{{ $t('hiroba.song') }}</th>
            <th class="th-cell"></th>
            <th class="th-cell">{{ $t('hiroba.score') }}</th>
            <th class="th-cell"></th>
            <th class="th-cell">{{ $t('hiroba.before') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in plan.rows.slice(0, SHOWN_ROWS)" :key="`${row.hash}-${row.difficulty}`">
            <td class="td-cell">
              <router-link :to="`/songs/${row.hash}`" class="row-link">{{ songTitle(row.title) }}</router-link>
            </td>
            <td class="td-cell"><DifficultyBadge :difficulty="row.difficulty" /></td>
            <td class="td-cell">{{ row.score.toLocaleString() }}</td>
            <td class="td-cell"><CrownIcon :crown="row.crown" /></td>
            <td class="td-cell muted">{{ row.before === null ? '–' : row.before.toLocaleString() }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="plan.rows.length > SHOWN_ROWS" class="muted mt-2 text-xs">
        {{ $t('hiroba.more', { n: plan.rows.length - SHOWN_ROWS }) }}
      </p>
    </div>
  </div>
</template>
