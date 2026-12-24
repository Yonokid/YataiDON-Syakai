<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { STORAGE_KEY } from '../stores/auth'
import type { UserData } from '../types'

const ACCESS_CODE_LENGTH = 20
const API_BASE_URL = import.meta.env.NETWORK_URL

const emit = defineEmits<{
  verified: [code: string, user: UserData]
}>()

const route = useRoute()
const router = useRouter()

const qrCode = typeof route.query.code === 'string' ? route.query.code.toUpperCase() : ''
if (qrCode) {
  // strip the code from the URL immediately so it doesn't linger in browser history
  router.replace({ query: { ...route.query, code: undefined } })
}

const accessCode = ref(qrCode || localStorage.getItem(STORAGE_KEY) || '')
const rememberMe = ref(accessCode.value !== '')
const verifyStatus = ref<'idle' | 'checking' | 'valid' | 'invalid' | 'error'>('idle')

const configError = ref(false)

const onlineCount = ref<number | null>(null)
const leaderboard = ref<{ id: number; username: string; rating: number }[] | null>(null)

onMounted(async () => {
  const [onlineRes, leaderboardRes] = await Promise.allSettled([
    fetch(`${API_BASE_URL}/online_users`),
    fetch(`${API_BASE_URL}/leaderboard`),
  ])
  if (onlineRes.status === 'fulfilled' && onlineRes.value.ok) {
    onlineCount.value = (await onlineRes.value.json()).online
  }
  if (leaderboardRes.status === 'fulfilled' && leaderboardRes.value.ok) {
    leaderboard.value = (await leaderboardRes.value.json()).leaderboard
  }
})

function setCode(value: string) {
  accessCode.value = value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ACCESS_CODE_LENGTH)
}

function handleInput(event: Event) {
  setCode((event.target as HTMLInputElement).value)
}

async function handleConfigUpload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const match = (await file.text()).match(/^\s*access_code_1\s*=\s*["']([^"']*)["']/m)
  configError.value = !match
  if (match) setCode(match[1] ?? '')
}

const isComplete = computed(() => accessCode.value.length === ACCESS_CODE_LENGTH)

watch(accessCode, async (code) => {
  if (code.length !== ACCESS_CODE_LENGTH) {
    verifyStatus.value = 'idle'
    return
  }

  verifyStatus.value = 'checking'
  const requestedCode = code
  try {
    const response = await fetch(`${API_BASE_URL}/user?access_code=${encodeURIComponent(code)}`)
    if (accessCode.value !== requestedCode) return

    if (response.status === 404) {
      verifyStatus.value = 'invalid'
      return
    }
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)

    const user: UserData = await response.json()
    verifyStatus.value = 'valid'
    if (rememberMe.value) {
      localStorage.setItem(STORAGE_KEY, requestedCode)
    }
    emit('verified', requestedCode, user)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    router.push(redirect)
  } catch {
    if (accessCode.value !== requestedCode) return
    verifyStatus.value = 'error'
  }
}, { immediate: true })

watch(rememberMe, (remember) => {
  if (!remember) {
    localStorage.removeItem(STORAGE_KEY)
  } else if (isComplete.value && verifyStatus.value === 'valid') {
    localStorage.setItem(STORAGE_KEY, accessCode.value)
  }
})
</script>

<template>
  <div class="grid w-full max-w-5xl gap-6 sm:grid-cols-[1fr_22rem]">
    <section class="flex flex-col items-start gap-4 sm:pt-4">
      <img src="/logo.png" alt="YataiDON" class="h-20 w-auto sm:h-28" />
      <p class="text-lg text-neutral-700 dark:text-neutral-300">{{ $t('accessCode.tagline') }}</p>
      <div class="flex flex-wrap gap-2">
        <a href="https://github.com/Yonokid/YataiDON/releases" target="_blank" rel="noopener" class="btn btn-primary">
          {{ $t('accessCode.download') }}
        </a>
        <a href="https://guide.tjadataba.se/yataidon/" target="_blank" rel="noopener" class="btn">
          {{ $t('accessCode.setupGuide') }}
        </a>
        <a href="/play/" class="btn">{{ $t('accessCode.tryDemo') }}</a>
      </div>
    </section>

    <section
      class="card flex flex-col gap-3 p-6 sm:sticky sm:top-8 sm:col-start-2 sm:row-span-3 sm:row-start-1 sm:self-start"
    >
      <div>
        <h1 class="text-xl font-bold tracking-tight">{{ $t('accessCode.heading') }}</h1>
        <p class="muted text-sm">{{ $t('accessCode.hint') }}</p>
      </div>
      <label for="access-code" class="sr-only">{{ $t('accessCode.label') }}</label>
      <input
        id="access-code"
        type="text"
        inputmode="text"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        autofocus
        :maxlength="ACCESS_CODE_LENGTH"
        :placeholder="'X'.repeat(ACCESS_CODE_LENGTH)"
        :value="accessCode"
        @input="handleInput"
        class="field w-full px-3 py-2.5 text-center font-mono text-base tracking-widest uppercase"
      />
      <p class="min-h-10 text-center text-sm" aria-live="polite">
        <span v-if="verifyStatus === 'checking'" class="muted">{{ $t('accessCode.checking') }}</span>
        <span v-else-if="verifyStatus === 'valid'" class="text-green-600 dark:text-green-400">
          {{ $t('accessCode.valid') }}
        </span>
        <template v-else-if="verifyStatus === 'invalid'">
          <span class="error-text">{{ $t('accessCode.invalid') }}</span>
          <span class="muted block">{{ $t('accessCode.invalidHint') }}</span>
        </template>
        <span v-else-if="verifyStatus === 'error'" class="error-text">{{ $t('accessCode.error') }}</span>
        <span v-else class="muted tabular-nums">{{ accessCode.length }} / {{ ACCESS_CODE_LENGTH }}</span>
      </p>
      <div class="muted flex items-center gap-3 text-xs uppercase">
        <span class="h-px flex-1 bg-neutral-200 dark:bg-neutral-800"></span>
        {{ $t('accessCode.or') }}
        <span class="h-px flex-1 bg-neutral-200 dark:bg-neutral-800"></span>
      </div>
      <label class="btn text-center">
        {{ $t('accessCode.uploadConfig') }}
        <input type="file" accept=".toml" class="hidden" @change="handleConfigUpload" />
      </label>
      <span v-if="configError" class="error-text text-center text-sm">{{ $t('accessCode.configInvalid') }}</span>
      <label class="flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" v-model="rememberMe" />
        {{ $t('accessCode.rememberMe') }}
      </label>
      <router-link to="/forgot" class="row-link text-center text-sm">{{ $t('accessCode.forgot') }}</router-link>
    </section>

    <section class="card flex flex-col gap-3">
      <h2 class="font-semibold">{{ $t('accessCode.howTitle') }}</h2>
      <ol class="flex flex-col gap-3 text-sm">
        <li v-for="n in 3" :key="n" class="flex gap-3">
          <span class="bg-don flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">
            {{ n }}
          </span>
          <span class="pt-0.5">{{ $t(`accessCode.step${n}`) }}</span>
        </li>
      </ol>
    </section>

    <section class="card flex flex-col gap-4">
      <h2 class="font-semibold">{{ $t('accessCode.liveTitle') }}</h2>
      <div class="grid grid-cols-2 gap-4">
        <div>
          <p class="muted text-xs font-semibold tracking-wide uppercase">{{ $t('home.online') }}</p>
          <p v-if="onlineCount !== null" class="text-3xl font-bold tabular-nums">
            <span class="mr-1.5 inline-block size-2.5 rounded-full bg-green-500 align-middle"></span>{{ onlineCount }}
          </p>
          <p v-else class="muted mt-1 text-sm">{{ $t('home.onlineUnavailable') }}</p>
        </div>
        <div v-if="leaderboard">
          <p class="muted text-xs font-semibold tracking-wide uppercase">{{ $t('accessCode.playersRanked') }}</p>
          <p class="text-3xl font-bold tabular-nums">{{ leaderboard.length }}</p>
        </div>
      </div>
      <div v-if="leaderboard?.length" class="border-t border-neutral-200 pt-3 dark:border-neutral-800">
        <p class="muted mb-1 text-xs font-semibold tracking-wide uppercase">{{ $t('accessCode.topPlayers') }}</p>
        <table class="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th class="th-cell w-10">#</th>
              <th class="th-cell">{{ $t('common.username') }}</th>
              <th class="th-cell text-right">{{ $t('leaderboard.thRating') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(entry, i) in leaderboard.slice(0, 5)" :key="entry.id">
              <td class="td-cell font-semibold" :class="{ 'text-don': i === 0 }">{{ i + 1 }}</td>
              <td class="td-cell max-w-48 truncate">{{ entry.username }}</td>
              <td class="td-cell text-right">{{ entry.rating.toFixed(2) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
