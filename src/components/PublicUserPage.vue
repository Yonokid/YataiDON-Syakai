<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { useSongDisplay } from '../composables/useSongDisplay'
import { accessCode } from '../stores/auth'
import type { UserData } from '../types'
import BestSongs from './BestSongs.vue'
import Nameplate, { type NameplateColor } from './Nameplate.vue'
import TabNav from './TabNav.vue'
import CrownIcon from './CrownIcon.vue'
import DifficultyBadge from './DifficultyBadge.vue'
import Pager from './Pager.vue'
import PlaystyleIcon from './PlaystyleIcon.vue'

const PAGE_SIZE = 10
const page = ref(1)
const tab = ref<'best' | 'all'>('best')
const tabs = computed(() => [
  { value: 'best' as const, label: t('scores.bestSongsTitle') },
  { value: 'all' as const, label: t('publicUser.allScores') },
])

const recentScores = computed(() => [...(user.value?.scores ?? [])].sort((a, b) => b.score_id - a.score_id))

const Chara3DViewer = defineAsyncComponent(() => import('./Chara3DViewer.vue'))

interface PublicUser {
  id: number
  username: string
  title: string
  nameplate_color: NameplateColor
  dan: number | null
  gold: boolean
  playstyle: string | null
  chara_color_1: string
  chara_color_2: string
  chara_color_3: string
  chara_head_index: number
  chara_body_index: number
  chara_cos_index: number
  chara_is_costume: boolean
  chara_paint: number | null
  puchichara: number | null
  is_self?: boolean
  following?: boolean
  follows_you?: boolean
  rival?: boolean
  follower_count: number
  following_count: number
  scores: UserData['scores']
}

const API_BASE_URL = import.meta.env.NETWORK_URL
const route = useRoute()
const { t } = useI18n()

const user = ref<PublicUser | null>(null)
const status = ref<'loading' | 'loaded' | 'error' | 'not-found'>('loading')

const { songTitle, difficultyLabel } = useSongDisplay()

const jumpingHash = ref<string | null>(null)
const jumpError = ref('')
const jumpingReplayId = ref<number | null>(null)
const replayJumpError = ref('')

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

const followError = ref(false)

async function toggleFollow() {
  if (!user.value || !accessCode.value) return
  followError.value = false
  const response = await fetch(`${API_BASE_URL}/friends/follow?id=${user.value.id}`, {
    method: user.value.following ? 'DELETE' : 'POST',
    headers: { 'X-Access-Code': accessCode.value },
  }).catch(() => null)
  if (response?.ok) await load(String(user.value.id), false)
  else followError.value = true
}

async function load(id: string, showLoading = true) {
  if (showLoading) status.value = 'loading'
  try {
    const response = await fetch(`${API_BASE_URL}/public_user?id=${encodeURIComponent(id)}`, {
      headers: accessCode.value ? { 'X-Access-Code': accessCode.value } : {},
    })
    if (response.status === 404) {
      status.value = 'not-found'
      return
    }
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    user.value = await response.json()
    status.value = 'loaded'
  } catch {
    status.value = 'error'
  }
}

onMounted(() => load(route.params.id as string))
watch(() => route.params.id, (id) => load(id as string))
</script>

<template>
  <div class="flex w-full max-w-3xl flex-col gap-4">
    <p v-if="status === 'loading'">{{ $t('common.loading') }}</p>
    <p v-else-if="status === 'not-found'" class="error-text">{{ $t('publicUser.userNotFound') }}</p>
    <p v-else-if="status === 'error'" class="error-text">{{ $t('common.serverError') }}</p>
    <template v-else-if="user">
      <section class="card flex flex-wrap items-center justify-center gap-6 sm:justify-between">
        <Nameplate
          :username="user.username"
          :title="user.title"
          :color="user.nameplate_color"
          :dan="user.dan"
          :gold="user.gold"
        />
        <div class="w-48">
          <Chara3DViewer
            :is-costume="user.chara_is_costume"
            :head="user.chara_head_index"
            :body="user.chara_body_index"
            :cos="user.chara_cos_index"
            :colors="[user.chara_color_1, user.chara_color_2, user.chara_color_3]"
            :puchi="user.puchichara ?? -1"
            :paint="user.chara_paint ?? 0"
          />
        </div>
      </section>

      <section v-if="user.playstyle" class="card flex items-center justify-between gap-2 text-sm">
        <span class="muted">{{ $t('user.playstyle') }}</span>
        <span class="flex items-center gap-2">
          <PlaystyleIcon :playstyle="user.playstyle" />
          {{ $t('user.playstyle_' + user.playstyle) }}
        </span>
      </section>

      <section class="card flex flex-wrap items-center justify-between gap-2">
        <span class="muted text-sm">
          {{ $t('friends.counts', { followers: user.follower_count, following: user.following_count }) }}
          <template v-if="user.rival"> · {{ $t('friends.rival') }}</template>
          <template v-else-if="user.follows_you"> · {{ $t('friends.followsYou') }}</template>
        </span>
        <button v-if="accessCode && user.is_self === false" type="button" class="btn" @click="toggleFollow">
          {{ user.following ? $t('friends.unfollow') : $t('friends.follow') }}
        </button>
        <span v-if="followError" class="error-text text-sm">{{ $t('common.serverError') }}</span>
      </section>

      <TabNav v-model="tab" :tabs="tabs" />

      <div v-show="tab === 'best'" class="w-full"><BestSongs :scores="user.scores" /></div>

      <p v-if="user.scores.length === 0" class="muted">{{ $t('common.noScoresYet') }}</p>
      <div v-else v-show="tab === 'all'" class="card w-full overflow-x-auto p-0">
        <table class="w-full border-collapse text-sm whitespace-nowrap">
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
            <tr v-for="entry in recentScores.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)" :key="`${entry.hash}-${entry.difficulty}`">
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
      <Pager v-if="user" v-show="tab === 'all'" v-model="page" :total="user.scores.length" :page-size="PAGE_SIZE" />
      <p v-if="jumpError" class="error-text text-sm">{{ jumpError }}</p>
      <p v-if="replayJumpError" class="error-text text-sm">{{ replayJumpError }}</p>
    </template>
  </div>
</template>
