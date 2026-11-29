<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useSongDisplay } from '../composables/useSongDisplay'
import { login } from '../stores/auth'
import type { UserData } from '../types'
import {
  parseHirobaData,
  planImport,
  toImportScore,
  type CatalogChart,
  type HirobaPlay,
} from '../utils/hiroba'
import CrownIcon from './CrownIcon.vue'
import DifficultyBadge from './DifficultyBadge.vue'

const API_BASE_URL = import.meta.env.NETWORK_URL
const HIROBA_ORIGIN = 'https://donderhiroba.jp'
const SHOWN_ROWS = 100

const props = defineProps<{ user: UserData; accessCode: string }>()

const { t } = useI18n()
const { songTitle } = useSongDisplay()

// The bookmarklet only loads the script from this site. It carries no access code: the scores come back to this page,
// which is already logged in.
const scriptUrl = new URL(`${import.meta.env.BASE_URL}hiroba_sync.js`, window.location.origin).href
const bookmarklet =
  `javascript:(function(){var s=document.createElement('script');s.src='${scriptUrl}?t='+Date.now();` +
  `s.onerror=function(){alert('Could not load the YataiDON import script.')};document.head.appendChild(s)})()`

const catalog = ref<CatalogChart[] | null>(null)
const catalogError = ref(false)
const plays = ref<HirobaPlay[] | null>(null)
const dataError = ref(false)
const pasted = ref('')
const isImporting = ref(false)
const importMessage = ref('')
const importError = ref('')

const plan = computed(() =>
  plays.value && catalog.value ? planImport(plays.value, catalog.value, props.user.scores) : null,
)
// the songs that are not imported, by reason
const leftOut = computed(() => {
  if (!plan.value) return []
  const groups: [string, string[]][] = [
    ['hiroba.ambiguous', plan.value.ambiguous],
    ['hiroba.differs', plan.value.differs],
    ['hiroba.unknown', plan.value.unknown],
  ]
  return groups.filter(([, titles]) => titles.length)
})
const leftOutCount = computed(() => leftOut.value.reduce((sum, [, titles]) => sum + titles.length, 0))

function load(input: unknown) {
  dataError.value = false
  importMessage.value = ''
  importError.value = ''
  try {
    plays.value = parseHirobaData(input)
  } catch {
    plays.value = null
    dataError.value = true
  }
}

function loadPasted() {
  load(pasted.value)
  if (!dataError.value) pasted.value = ''
}

// scores sent by the bookmarklet's "Send to YataiDON" button, from the tab that opened this one
function receive(event: MessageEvent) {
  if (event.origin !== HIROBA_ORIGIN || event.source !== window.opener) return
  if (event.data?.type === 'yataidon-hiroba-data') load(event.data.data)
}

function explainBookmarklet() {
  window.alert(t('hiroba.dragHint'))
}

async function importScores() {
  if (!plan.value?.rows.length) return

  isImporting.value = true
  importMessage.value = ''
  importError.value = ''
  try {
    const body = new FormData()
    body.set('scores', JSON.stringify(plan.value.rows.map(toImportScore)))
    const response = await fetch(
      `${API_BASE_URL}/import_donderhiroba?access_code=${encodeURIComponent(props.accessCode)}`,
      { method: 'POST', body },
    )
    if (response.status === 404 || response.status === 405) throw new Error('unsupported')
    if (response.status === 429) throw new Error('tooOften')
    if (!response.ok) throw new Error('failed')
    const result = (await response.json()) as { imported: number; skipped: number; rejected: number }
    importMessage.value = t('hiroba.done', result)

    const fresh = await fetch(`${API_BASE_URL}/user?access_code=${encodeURIComponent(props.accessCode)}`)
    if (fresh.ok) login(props.accessCode, (await fresh.json()) as UserData)
  } catch (error) {
    const kind = error instanceof Error ? error.message : ''
    importError.value =
      kind === 'unsupported'
        ? t('hiroba.unsupported')
        : kind === 'tooOften'
          ? t('hiroba.tooOften')
          : t('hiroba.error')
  } finally {
    isImporting.value = false
  }
}

onMounted(async () => {
  window.addEventListener('message', receive)
  // tell the Donder Hiroba tab that opened this one that the page is ready for its data
  ;(window.opener as Window | null)?.postMessage({ type: 'yataidon-hiroba-ready' }, HIROBA_ORIGIN)
  try {
    const response = await fetch(`${API_BASE_URL}/songs`)
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    const data = (await response.json()) as { songs: CatalogChart[] }
    catalog.value = data.songs
  } catch {
    catalogError.value = true
  }
})

onBeforeUnmount(() => window.removeEventListener('message', receive))
</script>

<template>
  <div class="flex w-full max-w-3xl flex-col gap-4">
    <router-link to="/user" class="muted self-start text-sm hover:underline">{{ $t('hiroba.back') }}</router-link>
    <h1 class="text-2xl font-bold tracking-tight">{{ $t('hiroba.title') }}</h1>

    <section class="card flex flex-col gap-3">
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
        <form class="mt-2 flex flex-col gap-2" @submit.prevent="loadPasted">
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
      <p v-if="catalogError" class="error-text text-sm">{{ $t('hiroba.catalogError') }}</p>
      <p v-else-if="plays && !catalog" class="muted text-sm">{{ $t('hiroba.loading') }}</p>
    </section>

    <section v-if="plan" class="card flex flex-col gap-3">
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
      <details v-for="[label, titles] in leftOut" :key="label" class="text-sm">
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
    </section>
  </div>
</template>
