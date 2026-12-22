<script setup lang="ts">
import { onMounted, ref } from 'vue'

import { uiLanguage } from '../i18n'
import { MARKDOWN_CLASS, renderMarkdown } from '../markdown'

interface Announcement {
  id: string
  author: string
  posted_at: string
  content: string
  images: string[]
}

const API_BASE_URL = import.meta.env.NETWORK_URL

const announcements = ref<Announcement[]>([])

const formatDate = (iso: string) => new Date(iso).toLocaleDateString(uiLanguage.value.replace('_', '-'))

onMounted(async () => {
  try {
    const res = await fetch(`${API_BASE_URL}/announcements`)
    if (res.ok) announcements.value = (await res.json()).announcements
  } catch {
    // The section stays hidden.
  }
})
</script>

<template>
  <section v-if="announcements.length > 0" class="card flex flex-col gap-2">
    <p class="muted text-xs font-semibold tracking-wide uppercase">{{ $t('home.announcements') }}</p>
    <div class="max-h-96 divide-y divide-neutral-200 overflow-y-auto dark:divide-neutral-800">
      <article v-for="entry in announcements" :key="entry.id" class="flex flex-col gap-1 py-3 text-sm wrap-anywhere">
        <p class="muted text-xs">{{ entry.author }} · {{ formatDate(entry.posted_at) }}</p>
        <div
          v-if="entry.content"
          :class="MARKDOWN_CLASS"
          v-html="renderMarkdown(entry.content)"
        ></div>
        <a v-for="url in entry.images" :key="url" :href="url" target="_blank" rel="noopener noreferrer">
          <img :src="url" alt="" loading="lazy" class="max-h-80 max-w-full rounded-card" />
        </a>
      </article>
    </div>
  </section>
</template>
