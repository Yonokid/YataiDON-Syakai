<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { ChartInfo } from '../types'

const props = defineProps<{ info: ChartInfo }>()
const { t } = useI18n()

const stats = computed(() => {
  const { bpm, density, drumroll, max_score, authors } = props.info
  return [
    { label: t('chartInfo.bpm'), value: bpm && (bpm[0] === bpm[1] ? `${bpm[0]}` : `${bpm[0]}–${bpm[1]}`) },
    { label: t('chartInfo.density'), value: density && t('chartInfo.densityValue', { n: density }) },
    { label: t('chartInfo.drumroll'), value: drumroll && t('chartInfo.drumrollValue', { n: drumroll }) },
    { label: t('chartInfo.maxScore'), value: max_score?.toLocaleString() },
    { label: t('chartInfo.author'), value: authors?.join(', ') },
  ].filter((stat) => stat.value)
})
const fromWiki = computed(() => stats.value.length > 0 || !!props.info.tags?.length)
</script>

<template>
  <div class="flex flex-col gap-2">
    <dl v-if="stats.length" class="flex flex-wrap gap-x-6 gap-y-2 text-sm">
      <div v-for="stat in stats" :key="stat.label">
        <dt class="muted text-xs">{{ stat.label }}</dt>
        <dd class="font-medium tabular-nums">{{ stat.value }}</dd>
      </div>
    </dl>
    <ul v-if="info.tags?.length" class="flex flex-wrap gap-1">
      <li v-for="tag in info.tags" :key="tag" class="rounded-chip bg-neutral-200/70 px-2 py-0.5 text-xs dark:bg-neutral-800">
        {{ $t(`chartInfo.tags.${tag}`) }}
      </li>
    </ul>
    <dl v-if="info.versions" class="flex flex-col gap-1 text-sm">
      <div v-for="(games, category) in info.versions" :key="category">
        <dt class="muted text-xs">{{ $t(`chartInfo.versions.${category}`) }}</dt>
        <dd>{{ games?.join(', ') }}</dd>
      </div>
    </dl>
  </div>
</template>
