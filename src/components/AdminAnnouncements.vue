<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { MARKDOWN_CLASS, renderMarkdown } from '../markdown'

interface Announcement {
  id: string
  author: string
  posted_at: string
  content: string
  source: string
  images: string[]
}

const API_BASE_URL = import.meta.env.NETWORK_URL
const props = defineProps<{ adminKey: string }>()
const { t } = useI18n()

const announcements = ref<Announcement[]>([])
const text = ref('')
const editingId = ref<string | null>(null)
const busy = ref(false)
const error = ref('')
const fileInput = useTemplateRef('fileInput')
const image = ref<File | null>(null)
const canSend = computed(() => !busy.value && (!!text.value.trim() || !!image.value || !!editingId.value))

async function load() {
  const res = await fetch(`${API_BASE_URL}/announcements`)
  if (res.ok) announcements.value = (await res.json()).announcements
}

async function send(path: string, init: RequestInit): Promise<boolean> {
  busy.value = true
  error.value = ''
  try {
    const res = await fetch(`${API_BASE_URL}/admin/announcements${path}?admin_key=${encodeURIComponent(props.adminKey)}`, init)
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      error.value = t('admin.announcementError', { detail: body?.detail ?? res.status })
      return false
    }
    await load()
    return true
  } catch {
    error.value = t('common.serverError')
    return false
  } finally {
    busy.value = false
  }
}

function reset() {
  editingId.value = null
  text.value = ''
  image.value = null
  if (fileInput.value) fileInput.value.value = ''
}

async function submit() {
  const body = new FormData()
  body.append('content', text.value)
  if (image.value && !editingId.value) body.append('image', image.value)
  if (await send(editingId.value ? `/${editingId.value}` : '', { method: 'POST', body })) reset()
}

function edit(entry: Announcement) {
  reset()
  editingId.value = entry.id
  text.value = entry.source
}

async function remove(entry: Announcement) {
  if (!confirm(t('admin.announcementDeleteConfirm'))) return
  if ((await send(`/${entry.id}`, { method: 'DELETE' })) && editingId.value === entry.id) reset()
}

onMounted(() => load().catch(() => (error.value = t('common.serverError'))))
</script>

<template>
  <form class="card flex w-full flex-col gap-2" @submit.prevent="submit">
    <textarea v-model="text" rows="6" maxlength="2000" class="field" :placeholder="$t('admin.announcementPlaceholder')"></textarea>
    <div v-if="text.trim()" class="text-sm wrap-anywhere" :class="MARKDOWN_CLASS" v-html="renderMarkdown(text)"></div>
    <div class="flex flex-wrap items-center gap-2">
      <label v-if="!editingId" class="muted text-sm">
        {{ $t('admin.announcementImage') }}
        <input
          ref="fileInput"
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          class="ml-2"
          @change="image = ($event.target as HTMLInputElement).files?.[0] ?? null"
        />
      </label>
      <button type="submit" class="btn btn-primary ml-auto" :disabled="!canSend">
        {{ editingId ? $t('admin.announcementSave') : $t('admin.announcementPublish') }}
      </button>
      <button v-if="editingId" type="button" class="btn" @click="reset">{{ $t('admin.announcementCancel') }}</button>
    </div>
    <p v-if="error" class="error-text text-sm">{{ error }}</p>
  </form>

  <article v-for="entry in announcements" :key="entry.id" class="card flex w-full flex-col gap-2 text-sm wrap-anywhere">
    <div class="flex flex-wrap items-center gap-2">
      <p class="muted mr-auto text-xs">{{ entry.author }} · {{ new Date(entry.posted_at).toLocaleString() }}</p>
      <button type="button" class="btn" :disabled="busy" @click="edit(entry)">{{ $t('admin.edit') }}</button>
      <button type="button" class="btn btn-danger" :disabled="busy" @click="remove(entry)">
        {{ $t('admin.announcementDelete') }}
      </button>
    </div>
    <div v-if="entry.content" :class="MARKDOWN_CLASS" v-html="renderMarkdown(entry.content)"></div>
    <img v-for="url in entry.images" :key="url" :src="url" alt="" loading="lazy" class="max-h-48 max-w-full self-start" />
  </article>
</template>
