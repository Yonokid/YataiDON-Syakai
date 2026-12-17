<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { accessCode } from '../stores/auth'
import CrownIcon from './CrownIcon.vue'

const API_BASE_URL = import.meta.env.NETWORK_URL
const EPS = 1e-3
const CREDIT = [1, 0.5, 0] // good, ok, bad
const BAR = 8
const HEIGHT = 60

const props = defineProps<{ scoreId: number; hash: string; hasReplay: boolean }>()

interface Detail {
  play_count: number
  rivals: { id: number; username: string; score: number; crown: number; rank: number }[]
}

// undefined = loading, null = failed
const detail = ref<Detail | null>()
const measures = ref<(number | null)[] | null>()

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: accessCode.value ? { 'X-Access-Code': accessCode.value } : {},
  })
  if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
  return response.json()
}

onMounted(async () => {
  const { hash, scoreId, hasReplay } = props
  const query = `hash=${encodeURIComponent(hash)}`
  getJson<Detail>(`/score_detail?score_id=${scoreId}`).then(
    (d) => (detail.value = d),
    () => (detail.value = null),
  )
  if (!hasReplay) return
  try {
    const [{ bars }, { judgments }] = await Promise.all([
      getJson<{ bars: [beat: number, visible: number][] }>(`/chart?${query}`),
      getJson<{ judgments: [beat: number, judgment: number, offset: number | null][] }>(
        `/score_judgments?score_id=${scoreId}`,
      ),
    ])
    const sums = bars.map(() => ({ credit: 0, notes: 0 }))
    for (const [beat, judgment] of judgments) {
      const sum = sums[bars.filter(([start]) => start <= beat + EPS).length - 1]
      if (!sum) continue
      sum.credit += CREDIT[judgment] ?? 0
      sum.notes++
    }
    measures.value = sums.map((s) => (s.notes ? s.credit / s.notes : null))
  } catch {
    measures.value = null
  }
})

const width = computed(() => (measures.value?.length ?? 0) * BAR)
</script>

<template>
  <div class="flex flex-col gap-3 py-2 text-sm">
    <p v-if="detail === undefined">{{ $t('common.loading') }}</p>
    <p v-else-if="detail === null" class="error-text">{{ $t('common.serverError') }}</p>
    <template v-else>
      <p>
        <span class="muted">{{ $t('scores.playCount') }}</span>
        <span class="ml-2 font-bold tabular-nums">{{ detail.play_count }}</span>
      </p>
      <div v-if="accessCode" class="flex flex-col gap-1">
        <h3 class="font-bold">{{ $t('scores.rivalScores') }}</h3>
        <p v-if="detail.rivals.length === 0" class="muted">{{ $t('scores.noRivalScores') }}</p>
        <p v-for="rival in detail.rivals" :key="rival.id" class="flex items-center gap-2 tabular-nums">
          <router-link :to="`/u/${rival.id}`" class="row-link">{{ rival.username }}</router-link>
          {{ rival.score.toLocaleString() }}
          <CrownIcon :crown="rival.crown" />
        </p>
      </div>
    </template>

    <div class="flex flex-col gap-1">
      <h3 class="font-bold">{{ $t('scores.measureAccuracy') }}</h3>
      <p v-if="!hasReplay" class="muted">{{ $t('chart.noReplay') }}</p>
      <p v-else-if="measures === undefined">{{ $t('common.loading') }}</p>
      <p v-else-if="measures === null" class="error-text">{{ $t('chart.judgmentsUnavailable') }}</p>
      <svg
        v-else
        :viewBox="`0 0 ${width} ${HEIGHT}`"
        :style="{ maxWidth: `${width * 2}px` }"
        preserveAspectRatio="none"
        class="h-16 w-full"
        role="img"
        :aria-label="$t('scores.measureAccuracy')"
      >
        <g v-for="(accuracy, i) in measures" :key="i">
          <rect :x="i * BAR" y="0" :width="BAR - 1" :height="HEIGHT" class="fill-neutral-500/15" />
          <rect
            v-if="accuracy !== null"
            :x="i * BAR"
            :y="HEIGHT * (1 - accuracy)"
            :width="BAR - 1"
            :height="HEIGHT * accuracy"
            :class="accuracy === 1 ? 'fill-don' : 'fill-katsu'"
          />
          <rect :x="i * BAR" y="0" :width="BAR" :height="HEIGHT" fill="transparent">
            <title>#{{ i + 1 }}: {{ accuracy === null ? '–' : `${Math.round(accuracy * 100)}%` }}</title>
          </rect>
        </g>
      </svg>
    </div>
  </div>
</template>
