<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'

import { useSongDisplay } from '../composables/useSongDisplay'

interface Song {
  hash: string
  title: Record<string, string>
}

const API_BASE_URL = import.meta.env.NETWORK_URL
const RESULT_LIMIT = 50
const SEARCH_DELAY_MS = 250

interface MostPlayedSong extends Song {
  play_count: number
}

const songs = ref<Song[]>([])
const total = ref(0)
const songsStatus = ref<'loading' | 'loaded' | 'error'>('loading')
const mostPlayed = ref<MostPlayedSong[]>([])
const mostPlayedStatus = ref<'loading' | 'loaded' | 'error'>('loading')
const search = ref('')
const { songTitle } = useSongDisplay()

let latestSearch = 0

async function loadSongs() {
  const id = ++latestSearch
  try {
    const query = new URLSearchParams({ q: search.value.trim(), limit: String(RESULT_LIMIT) })
    const response = await fetch(`${API_BASE_URL}/song_search?${query}`)
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    const data: { songs: Song[]; total: number } = await response.json()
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
      <p v-if="songsStatus === 'loading'">{{ $t('common.loading') }}</p>
      <p v-else-if="songsStatus === 'error'" class="error-text">{{ $t('common.serverError') }}</p>
      <p v-else-if="songs.length === 0" class="muted">{{ $t('songLeaderboard.noSongsFound') }}</p>
      <template v-else>
        <ul class="flex max-h-96 w-full flex-col gap-1 overflow-y-auto">
          <li v-for="song in songs" :key="song.hash">
            <router-link
              :to="`/songs/${song.hash}`"
              class="block w-full rounded-control px-3 py-2 text-left transition-colors duration-100 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              {{ songTitle(song.title) }}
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
