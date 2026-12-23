<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { useSongDisplay } from '../composables/useSongDisplay'
import { accessCode } from '../stores/auth'
import { useExpandableRow } from '../composables/useExpandableRow'
import type { ChartInfo as Info } from '../types'
import ChartInfo from './ChartInfo.vue'
import ChartView from './ChartView.vue'
import CrownIcon from './CrownIcon.vue'
import ScoreDetail from './ScoreDetail.vue'
import DifficultyBadge from './DifficultyBadge.vue'
import PlaystyleIcon from './PlaystyleIcon.vue'
import TabNav from './TabNav.vue'

interface Variant {
  hash: string
  difficulty: number
  level: number
  info?: Info | null
}

interface Song {
  hash: string
  title: Record<string, string>
  subtitle: Record<string, string>
  variants: Variant[]
}

interface ScoreEntry {
  id: number
  score_id: number
  has_replay: boolean
  username: string
  playstyle: string | null
  score: number
  crown: number
  rank: number
  max_combo: number
}

const API_BASE_URL = import.meta.env.NETWORK_URL

const tabBase =
  'btn'
const tabActive = 'border-don text-don'

const route = useRoute()
const { t } = useI18n()

const jumpingHash = ref<string | null>(null)
const jumpError = ref('')
const { openId, rowAttrs } = useExpandableRow()
const chartScoreId = ref<number | null>(null)
const tab = ref<'leaderboard' | 'chart'>('leaderboard')
const tabs = computed(() => [
  { value: 'leaderboard' as const, label: t('song.tabLeaderboard') },
  { value: 'chart' as const, label: t('chart.title') },
])
const chartEntry = computed(() => entries.value.find((e) => e.score_id === chartScoreId.value))

function showOnChart(scoreId: number) {
  chartScoreId.value = scoreId
  tab.value = 'chart'
}

async function sendToGame(hash: string) {
  jumpingHash.value = hash
  jumpError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/request_song_jump?access_code=${encodeURIComponent(accessCode.value ?? '')}&hash=${encodeURIComponent(hash)}`,
      { method: 'POST' },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
  } catch {
    jumpError.value = t('diffChart.jumpError')
  } finally {
    jumpingHash.value = null
  }
}

const loadedSong = ref<Song | null>(null)
const songsStatus = ref<'loading' | 'loaded' | 'error'>('loading')
const entries = ref<ScoreEntry[]>([])
const entriesStatus = ref<'loading' | 'loaded' | 'error'>('loading')
const { songTitle, difficultyLabel } = useSongDisplay()

const variants = computed(() => loadedSong.value?.variants ?? [])
// The chart shown follows the route; an old hash that now resolves to another chart shows that one.
const currentSong = computed(() => {
  const song = loadedSong.value
  if (!song) return null
  const hash = song.variants.some((v) => v.hash === route.params.hash) ? (route.params.hash as string) : song.hash
  return { ...song, hash }
})

const currentInfo = computed(() => variants.value.find((v) => v.hash === currentSong.value?.hash)?.info)

async function loadSong(hash: string) {
  songsStatus.value = 'loading'
  try {
    const response = await fetch(`${API_BASE_URL}/song?hash=${encodeURIComponent(hash)}`)
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    const data: { songs: Record<string, Song> } = await response.json()
    if (hash !== route.params.hash) return
    loadedSong.value = data.songs[hash] ?? null
    songsStatus.value = 'loaded'
  } catch {
    songsStatus.value = 'error'
  }
}

async function loadLeaderboard(hash: string) {
  entriesStatus.value = 'loading'
  try {
    const response = await fetch(`${API_BASE_URL}/song_leaderboard?hash=${encodeURIComponent(hash)}${accessCode.value ? `&access_code=${encodeURIComponent(accessCode.value)}` : ''}`)
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    const data: { leaderboard: ScoreEntry[] } = await response.json()
    entries.value = data.leaderboard
    entriesStatus.value = 'loaded'
  } catch {
    entriesStatus.value = 'error'
  }
}

watch(
  () => route.params.hash,
  (hash) => {
    chartScoreId.value = null
    loadLeaderboard(hash as string)
    if (!loadedSong.value?.variants.some((v) => v.hash === hash)) {
      loadedSong.value = null
      loadSong(hash as string)
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="flex w-full max-w-2xl flex-col gap-4">
    <router-link to="/songs" class="muted self-start text-sm hover:underline">{{ $t('song.backToSongs') }}</router-link>

    <section v-if="currentSong" class="card flex flex-col gap-3">
      <div>
      <h2 class="text-2xl font-bold tracking-tight">{{ songTitle(currentSong.title) }}</h2>
      <p class="font-mono text-xs break-all text-neutral-500 dark:text-neutral-400">{{ currentSong.hash }}</p>
      </div>

      <div class="flex flex-wrap gap-2">
        <router-link
          v-for="variant in variants"
          :key="variant.hash"
          :to="`/songs/${variant.hash}`"
          custom
          v-slot="{ navigate, isActive }"
        >
          <button type="button" :class="[tabBase, isActive && tabActive]" @click="navigate">
            <span class="inline-flex items-center gap-1.5"><DifficultyBadge :difficulty="variant.difficulty" /><span>★{{ variant.level }}</span></span>
          </button>
        </router-link>
      </div>
      <ChartInfo v-if="currentInfo" :info="currentInfo" />
      <button
        type="button"
        class="btn btn-primary self-start"
        :disabled="jumpingHash !== null"
        @click="sendToGame(currentSong.hash)"
      >
        {{ jumpingHash !== null ? $t('common.sending') : $t('common.sendToGame') }}
      </button>
      <p v-if="jumpError" class="error-text text-sm">{{ jumpError }}</p>
    </section>
    <p v-else-if="songsStatus === 'loading'">{{ $t('common.loading') }}</p>
    <p v-else-if="songsStatus === 'error'" class="error-text">{{ $t('common.serverError') }}</p>
    <p v-else class="error-text">{{ $t('song.songNotFound') }}</p>

    <TabNav v-if="currentSong" v-model="tab" :tabs="tabs" />

    <template v-if="currentSong && tab === 'chart'">
      <p v-if="chartEntry" class="flex flex-wrap items-center gap-2 text-sm">
        {{ $t('chart.showingPlay', { name: chartEntry.username, score: chartEntry.score.toLocaleString() }) }}
        <button type="button" class="btn" @click="chartScoreId = null">{{ $t('chart.hideJudgments') }}</button>
      </p>
      <ChartView :hash="currentSong.hash" :score-id="chartScoreId" />
    </template>

    <template v-else>
    <p v-if="entriesStatus === 'loading'">{{ $t('common.loading') }}</p>
    <p v-else-if="entriesStatus === 'error'" class="error-text">{{ $t('common.serverError') }}</p>
    <p v-else-if="entries.length === 0" class="muted">{{ $t('common.noScoresYet') }}</p>
    <div v-else class="card w-full overflow-x-auto p-0">
    <table class="w-full border-collapse text-sm">
      <thead>
        <tr>
          <th class="th-cell">{{ $t('common.rank') }}</th>
          <th class="th-cell">{{ $t('common.username') }}</th>
          <th class="th-cell">{{ $t('common.score') }}</th>
          <th class="th-cell">{{ $t('common.crown') }}</th>
          <th class="th-cell">{{ $t('common.maxCombo') }}</th>
          <th class="th-cell"></th>
        </tr>
      </thead>
      <tbody>
        <template v-for="(entry, index) in entries" :key="entry.id">
        <tr v-bind="rowAttrs(entry.score_id)">
          <td class="td-cell">{{ index + 1 }}</td>
          <td class="td-cell">
            <span class="flex items-center gap-1.5">
              <router-link :to="`/u/${entry.id}`" class="row-link">{{ entry.username }}</router-link>
              <PlaystyleIcon :playstyle="entry.playstyle" />
            </span>
          </td>
          <td class="td-cell">{{ entry.score.toLocaleString() }}</td>
          <td class="td-cell"><CrownIcon :crown="entry.crown" /></td>
          <td class="td-cell">{{ entry.max_combo }}</td>
          <td class="td-cell">
            <button
              type="button"
              class="btn"
              :disabled="!entry.has_replay"
              @click="showOnChart(entry.score_id)"
            >
              {{ $t('chart.showJudgments') }}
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
        <tr v-if="openId === entry.score_id">
          <td class="td-cell whitespace-normal" colspan="6">
            <ScoreDetail :score-id="entry.score_id" :hash="String(route.params.hash)" :has-replay="entry.has_replay" />
          </td>
        </tr>
        </template>
      </tbody>
    </table>
    </div>
    </template>
  </div>
</template>
