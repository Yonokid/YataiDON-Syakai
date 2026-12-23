<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

import { useSongDisplay } from '../composables/useSongDisplay'
import DifficultyBadge from './DifficultyBadge.vue'

interface Song {
  hash: string
  title: Record<string, string>
}

interface FoundSong extends Song {
  difficulty: number
  level: number
  tags?: string[]
}

const API_BASE_URL = import.meta.env.NETWORK_URL
const RESULT_LIMIT = 50
const SEARCH_DELAY_MS = 250
const TAGS = [
  'fast', 'slow', 'stamina', 'dense', 'rhythm', 'swing', 'patterns', 'even_streams', 'single_color', 'bursts',
  'speed_changes', 'difficulty_spike', 'hard_ending', 'drumrolls', 'balloons',
]

interface MostPlayedSong extends Song {
  play_count: number
}

const songs = ref<FoundSong[]>([])
const total = ref(0)
const songsStatus = ref<'loading' | 'loaded' | 'error'>('loading')
const mostPlayed = ref<MostPlayedSong[]>([])
const mostPlayedStatus = ref<'loading' | 'loaded' | 'error'>('loading')
const search = ref('')
const difficulty = ref<number | null>(null)
const level = ref<number | null>(null)
const tags = ref<string[]>([])
const filtered = computed(() => difficulty.value !== null || level.value !== null || tags.value.length > 0)
const { songTitle, difficultyLabel } = useSongDisplay()

function toggleTag(tag: string) {
  tags.value = tags.value.includes(tag) ? tags.value.filter((other) => other !== tag) : [...tags.value, tag]
}

function clearFilters() {
  difficulty.value = null
  level.value = null
  tags.value = []
}

let latestSearch = 0

async function loadSongs() {
  const id = ++latestSearch
  try {
    const query = new URLSearchParams({ q: search.value.trim(), limit: String(RESULT_LIMIT) })
    if (difficulty.value !== null) query.set('difficulty', String(difficulty.value))
    if (level.value !== null) query.set('level', String(level.value))
    for (const tag of tags.value) query.append('tag', tag)
    const response = await fetch(`${API_BASE_URL}/song_search?${query}`)
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    const data: { songs: FoundSong[]; total: number } = await response.json()
    if (id !== latestSearch) return
    songs.value = data.songs
    total.value = data.total
    songsStatus.value = 'loaded'
  } catch {
    if (id === latestSearch) songsStatus.value = 'error'
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(loadSongs, SEARCH_DELAY_MS)
})
watch([difficulty, level, tags], loadSongs)

onMounted(async () => {
  void loadSongs()

  try {
    const response = await fetch(`${API_BASE_URL}/most_played_songs`)
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    const data: { songs: MostPlayedSong[] } = await response.json()
    mostPlayed.value = data.songs
    mostPlayedStatus.value = 'loaded'
  } catch {
    mostPlayedStatus.value = 'error'
  }
})
</script>

<template>
  <div class="flex w-full max-w-2xl flex-col gap-4">
    <h1 class="text-2xl font-bold tracking-tight">{{ $t('songLeaderboard.title') }}</h1>

    <div v-if="mostPlayedStatus === 'loaded' && mostPlayed.length" class="card flex w-full flex-col gap-1">
      <h2 class="muted text-xs font-semibold tracking-wide uppercase">{{ $t('songLeaderboard.mostPlayed') }}</h2>
      <ol class="flex w-full flex-col gap-1">
        <li v-for="(song, i) in mostPlayed" :key="song.hash">
          <router-link
            :to="`/songs/${song.hash}`"
            class="flex w-full items-center justify-between rounded-control px-3 py-2 text-left transition-colors duration-100 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <span class="min-w-0 truncate">{{ i + 1 }}. {{ songTitle(song.title) }}</span>
            <span class="muted shrink-0 pl-2 text-xs tabular-nums">{{ song.play_count }} {{ $t('songLeaderboard.plays') }}</span>
          </router-link>
        </li>
      </ol>
    </div>

    <div class="flex w-full flex-col gap-3">
      <input v-model="search" type="text" :placeholder="$t('songLeaderboard.searchPlaceholder')" class="field w-full" />
      <div class="flex flex-wrap items-center gap-2">
        <select v-model="difficulty" class="field" :aria-label="$t('common.difficulty')">
          <option :value="null">{{ $t('songLeaderboard.anyDifficulty') }}</option>
          <option v-for="d in 5" :key="d" :value="d - 1">{{ difficultyLabel(d - 1) }}</option>
        </select>
        <select v-model="level" class="field" :aria-label="$t('songLeaderboard.level')">
          <option :value="null">{{ $t('songLeaderboard.anyLevel') }}</option>
          <option v-for="n in 10" :key="n" :value="n">★{{ n }}</option>
        </select>
        <button v-if="filtered" type="button" class="btn" @click="clearFilters">{{ $t('songLeaderboard.clearFilters') }}</button>
      </div>
      <div class="flex flex-wrap gap-1" role="group" :aria-label="$t('songLeaderboard.practiceTags')">
        <button
          v-for="tag in TAGS"
          :key="tag"
          type="button"
          class="btn text-xs"
          :class="tags.includes(tag) && 'border-don text-don'"
          :aria-pressed="tags.includes(tag)"
          @click="toggleTag(tag)"
        >
          {{ $t(`chartInfo.tags.${tag}`) }}
        </button>
      </div>
      <p v-if="tags.length" class="muted text-xs">{{ $t('songLeaderboard.tagsNote') }}</p>
      <p v-if="songsStatus === 'loading'">{{ $t('common.loading') }}</p>
      <p v-else-if="songsStatus === 'error'" class="error-text">{{ $t('common.serverError') }}</p>
      <p v-else-if="songs.length === 0" class="muted">{{ $t('songLeaderboard.noSongsFound') }}</p>
      <template v-else>
        <ul class="flex max-h-96 w-full flex-col gap-1 overflow-y-auto">
          <li v-for="song in songs" :key="song.hash">
            <router-link
              :to="`/songs/${song.hash}`"
              class="flex w-full items-center gap-2 rounded-control px-3 py-2 text-left transition-colors duration-100 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <span class="min-w-0 truncate">{{ songTitle(song.title) }}</span>
              <span v-if="filtered" class="ml-auto inline-flex shrink-0 items-center gap-1.5 text-sm">
                <DifficultyBadge :difficulty="song.difficulty" />★{{ song.level }}
              </span>
            </router-link>
          </li>
        </ul>
        <p v-if="total > songs.length" class="muted text-xs">
          {{ $t('songLeaderboard.showingFirst', { n: songs.length, total }) }}
        </p>
      </template>
    </div>
  </div>
</template>
