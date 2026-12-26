<script setup lang="ts">
import { computed, ref } from 'vue'

import { uiLanguage } from '../i18n'

interface Teams {
  kinoko: number
  takenoko: number
}

interface Campaign {
  schedule: { id: string; month: number; day: number }[]
  start_year: number
  current: string | null
  puchi: Record<string, number[]>
  puchi_plays: number
  plays: Record<string, number>
  owned: { costume: number[]; puchichara: number[] }
  kinotake: Teams & { event: Teams; mine: number }
}

const BASE = import.meta.env.BASE_URL
// costumes each campaign gives (hiroba CAMPAIGN_COSTUMES)
const COSTUMES: Record<string, number[]> = {
  kinotake: [101, 102, 105, 106],
  mac: [43, 78],
  v3c: [25, 26, 27, 28, 29, 30, 31, 35],
  korokoro: [64],
  chao: [65],
  mario: [81, 82],
}

const props = defineProps<{ accessCode: string }>()
const data = ref<Campaign | null>(null)
const names = ref<Record<string, { name: string | null }>>({})
const failed = ref(false)
const picked = ref('')

fetch(`${import.meta.env.NETWORK_URL}/campaign?access_code=${encodeURIComponent(props.accessCode)}`)
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((d: Campaign) => {
    data.value = d
    picked.value = d.current ?? d.schedule[0]!.id
  })
  .catch(() => (failed.value = true))
fetch(`${BASE}costumes/costume_names.json`, { cache: 'no-cache' })
  .then((r) => r.json())
  .then((n) => (names.value = n.costume))
  .catch(() => {})

const art = (id: string) => {
  const file = id === 'touhou' ? 'touhou_reimu' : id === 'imas15' ? `imas15_${uiLanguage.value === 'ja' ? 'ja' : 'en'}` : id
  return `${BASE}campaign_art/${file}.png`
}

// Each run lasts until the day before the next one starts.
const rows = computed(() => {
  const d = data.value
  if (!d) return []
  const year = Math.max(d.start_year, new Date().getFullYear())
  const format = new Intl.DateTimeFormat(uiLanguage.value.replace('_', '-'), { month: 'short', day: 'numeric' })
  return d.schedule.map((run, i) => {
    const next = d.schedule[i + 1]
    const end = next ? new Date(year, next.month - 1, next.day - 1) : new Date(year, 11, 31)
    return { id: run.id, dates: format.formatRange(new Date(year, run.month - 1, run.day), end) }
  })
})

const rewards = computed(() => {
  const d = data.value
  if (!d) return []
  const puchi = d.puchi[picked.value]
  if (puchi) {
    return puchi.map((id, i) => ({
      key: id,
      icon: `acce/${id}.png`,
      name: `#${id}`,
      owned: d.owned.puchichara.includes(id),
      at: (i + 1) * d.puchi_plays,
    }))
  }
  return (COSTUMES[picked.value] ?? []).map((id) => ({
    key: id,
    icon: `costume_icon/${id}.png`,
    name: names.value[id]?.name ?? `#${id}`,
    owned: d.owned.costume.includes(id),
    at: null,
  }))
})

const plays = computed(() => data.value?.plays[picked.value] ?? 0)
const nextAt = computed(() => rewards.value.find((r) => r.at !== null && r.at > plays.value)?.at ?? null)
const battles = computed(() => {
  const k = data.value!.kinotake
  return [
    { label: 'campaign.today', ...k },
    { label: 'campaign.event', ...k.event },
  ].map((b) => ({ ...b, share: b.kinoko + b.takenoko ? (b.kinoko / (b.kinoko + b.takenoko)) * 100 : 50 }))
})
</script>

<template>
  <div class="flex w-full max-w-5xl flex-col gap-4">
    <h1 class="text-2xl font-bold tracking-tight">{{ $t('campaign.title') }}</h1>
    <p v-if="failed" class="error-text text-sm">{{ $t('campaign.loadError') }}</p>
    <p v-else-if="!data" class="muted text-sm">…</p>
    <template v-else>
      <section class="card flex flex-col gap-3">
        <div class="banner flex min-h-32 items-center justify-center rounded-md p-3">
          <img :src="art(picked)" :alt="$t(`campaign.names.${picked}`)" class="max-h-60 max-w-full" />
        </div>
        <div class="flex flex-wrap items-baseline gap-x-3">
          <h2 class="text-lg font-semibold">{{ $t(`campaign.names.${picked}`) }}</h2>
          <span class="muted text-sm tabular-nums">{{ rows.find((r) => r.id === picked)?.dates }}</span>
          <span v-if="picked === data.current" class="text-don text-sm font-semibold">{{ $t('campaign.live') }}</span>
        </div>
        <p class="text-sm">{{ $t(`campaign.how.${picked}`, { plays: data.puchi_plays }) }}</p>

        <p v-if="data.puchi[picked]" class="text-sm font-semibold tabular-nums">
          {{ $t('campaign.plays', { plays }) }}
          <span v-if="nextAt !== null" class="muted font-normal">· {{ $t('campaign.next', { left: nextAt - plays }) }}</span>
        </p>

        <div v-if="picked === 'kinotake'" class="flex flex-col gap-1 text-sm">
          <template v-for="battle in battles" :key="battle.label">
            <p class="muted">{{ $t(battle.label) }}</p>
            <div class="flex justify-between gap-2 font-semibold tabular-nums">
              <span>{{ $t('campaign.kinoko') }} {{ battle.kinoko.toLocaleString() }}</span>
              <span>{{ battle.takenoko.toLocaleString() }} {{ $t('campaign.takenoko') }}</span>
            </div>
            <div class="h-3 overflow-hidden rounded-full bg-[#4f9a3a]">
              <div class="h-3 bg-[#c2562b]" :style="{ width: `${battle.share}%` }" />
            </div>
          </template>
          <p class="muted tabular-nums">{{ $t('campaign.mine', { points: data.kinotake.mine.toLocaleString() }) }}</p>
        </div>

        <ul v-if="rewards.length" class="flex flex-wrap gap-2">
          <li v-for="r in rewards" :key="r.key" class="flex w-20 flex-col items-center gap-1 text-center" :title="r.name">
            <img
              :src="`${BASE}costumes/${r.icon}`"
              alt=""
              loading="lazy"
              class="size-16 object-cover object-top"
              :class="!r.owned && 'opacity-40 grayscale'"
            />
            <span class="muted line-clamp-2 text-xs">{{ r.at === null ? r.name : $t('campaign.at', { plays: r.at }) }}</span>
            <span class="sr-only">{{ $t(r.owned ? 'campaign.owned' : 'campaign.locked') }}</span>
          </li>
        </ul>
      </section>

      <section class="card flex flex-col gap-2">
        <h2 class="text-lg font-semibold">{{ $t('campaign.schedule', { year: data.start_year }) }}</h2>
        <button
          v-for="row in rows"
          :key="row.id"
          type="button"
          class="flex cursor-pointer justify-between gap-3 rounded px-2 py-1 text-left text-sm hover:bg-neutral-100 dark:hover:bg-neutral-900"
          :class="row.id === picked && 'bg-neutral-100 font-semibold dark:bg-neutral-900'"
          :aria-pressed="row.id === picked"
          @click="picked = row.id"
        >
          <span :class="row.id === data.current && 'text-don'">{{ $t(`campaign.names.${row.id}`) }}</span>
          <span class="muted tabular-nums">{{ row.dates }}</span>
        </button>
      </section>
    </template>
  </div>
</template>

<style scoped>
.banner {
  background: linear-gradient(#ff7a00, #ffcc00);
}
</style>
