<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { songGroupKey, useSongDisplay } from '../composables/useSongDisplay'
import { accessCode } from '../stores/auth'
import ChartView from './ChartView.vue'
import CrownIcon from './CrownIcon.vue'
import DifficultyBadge from './DifficultyBadge.vue'
import PlaystyleIcon from './PlaystyleIcon.vue'
import TabNav from './TabNav.vue'

interface Song {
  hash: string
  title: Record<string, string>
  subtitle: Record<string, string>
  difficulty: number
  level: number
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
const jumpingReplayId = ref<number | null>(null)
const replayJumpError = ref('')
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

async function sendReplayToGame(scoreId: number) {
  jumpingReplayId.value = scoreId
  replayJumpError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/request_replay_jump?access_code=${encodeURIComponent(accessCode.value ?? '')}&score_id=${scoreId}`,
      { method: 'POST' },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
  } catch {
    replayJumpError.value = t('diffChart.replayJumpError')
  } finally {
    jumpingReplayId.value = null
  }
}

const songs = ref<Song[]>([])
const songsStatus = ref<'loading' | 'loaded' | 'error'>('loading')
const entries = ref<ScoreEntry[]>([])
const entriesStatus = ref<'loading' | 'loaded' | 'error'>('loading')
const { songTitle, difficultyLabel } = useSongDisplay()

const currentSong = computed(() => songs.value.find((s) => s.hash === route.params.hash))
const variants = computed(() => {
  if (!currentSong.value) return []
  const key = songGroupKey(currentSong.value.title)
  return songs.value
    .filter((s) => songGroupKey(s.title) === key)
    .sort((a, b) => a.difficulty - b.difficulty)
})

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

onMounted(async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/songs`)
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    const data: { songs: Song[] } = await response.json()
    songs.value = data.songs
    songsStatus.value = 'loaded'
  } catch {
    songsStatus.value = 'error'
  }
})

watch(
  () => route.params.hash,
  (hash) => {
    chartScoreId.value = null
    loadLeaderboard(hash as string)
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
        <tr v-for="(entry, index) in entries" :key="entry.id">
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
            <button
              type="button"
              class="btn"
              :disabled="jumpingReplayId === entry.score_id || !entry.has_replay"
              @click="sendReplayToGame(entry.score_id)"
            >
              {{ jumpingReplayId === entry.score_id ? $t('common.sending') : $t('common.watchReplay') }}
            </button>
          </td>
        </tr>
      </tbody>
    </table>
    </div>
    <p v-if="replayJumpError" class="error-text text-sm">{{ replayJumpError }}</p>
    </template>
  </div>
</template>
