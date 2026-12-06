<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import SegControl from './SegControl.vue'

const props = defineProps<{ accessCode: string; scope: string }>()

interface Friend {
  id: number
  username: string
  title?: string
}
type Lists = Record<'rivals' | 'following' | 'followers', Friend[]>

const API_BASE_URL = import.meta.env.NETWORK_URL
const { t } = useI18n()
const lists = ref<Lists | null>(null)
const error = ref(false)
const scope = ref(props.scope || 'public')
const scopes = [
  { value: 'public', label: t('friends.scopePublic') },
  { value: 'friends', label: t('friends.scopeFriends') },
  { value: 'rivals', label: t('friends.scopeRivals') },
]
const sections = ['rivals', 'following', 'followers'] as const

const headers = { 'X-Access-Code': props.accessCode }

async function load() {
  const response = await fetch(`${API_BASE_URL}/friends`, { headers }).catch(() => null)
  error.value = !response?.ok
  if (response?.ok) lists.value = await response.json()
}

async function unfollow(id: number) {
  const response = await fetch(`${API_BASE_URL}/friends/follow?id=${id}`, { method: 'DELETE', headers }).catch(() => null)
  if (response?.ok) await load()
  else error.value = true
}

async function saveScope() {
  const response = await fetch(`${API_BASE_URL}/update_settings?access_code=${encodeURIComponent(props.accessCode)}`, {
    method: 'POST',
    body: new URLSearchParams({ key: 'leaderboard_scope', value: scope.value }),
  }).catch(() => null)
  if (!response?.ok) error.value = true
}

onMounted(load)
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="card flex flex-col gap-2">
      <p>{{ $t('friends.scopeTitle') }}</p>
      <SegControl v-model="scope" :options="scopes" @update:model-value="saveScope" />
      <span class="muted text-xs">{{ $t('friends.scopeHint') }}</span>
    </div>
    <p v-if="error" class="error-text">{{ $t('common.serverError') }}</p>
    <template v-if="lists">
      <div v-for="s in sections" :key="s" class="card flex flex-col gap-2">
        <p>{{ $t('friends.' + s) }} ({{ lists[s].length }})</p>
        <span v-if="!lists[s].length" class="muted text-sm">{{ $t('friends.empty') }}</span>
        <div v-for="f in lists[s]" :key="f.id" class="flex items-center justify-between gap-2">
          <router-link :to="`/u/${f.id}`" class="underline">{{ f.username }}</router-link>
          <button
            v-if="s !== 'followers'"
            type="button"
            class="btn"
            @click="unfollow(f.id)"
          >
            {{ $t('friends.unfollow') }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>
