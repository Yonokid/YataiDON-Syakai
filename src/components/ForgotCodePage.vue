<script setup lang="ts">
import { ref } from 'vue'

const API_BASE_URL = import.meta.env.NETWORK_URL

const username = ref('')
const discordName = ref('')
const status = ref<'idle' | 'sending' | 'sent' | 'limited' | 'error'>('idle')

async function submit() {
  status.value = 'sending'
  try {
    const response = await fetch(`${API_BASE_URL}/account/forgot`, {
      method: 'POST',
      body: new URLSearchParams({ username: username.value.trim(), discord_name: discordName.value.trim() }),
    })
    status.value = response.ok ? 'sent' : response.status === 429 ? 'limited' : 'error'
  } catch {
    status.value = 'error'
  }
}
</script>

<template>
  <section class="card flex w-full max-w-sm flex-col gap-3 self-start p-6">
    <h1 class="text-xl font-bold tracking-tight">{{ $t('forgotCode.heading') }}</h1>
    <p v-if="status === 'sent'" class="text-sm text-green-600 dark:text-green-400" role="status">
      {{ $t('forgotCode.sent') }}
    </p>
    <form v-else class="flex flex-col gap-3" @submit.prevent="submit">
      <p class="muted text-sm">{{ $t('forgotCode.hint') }}</p>
      <label class="flex flex-col gap-1 text-sm">
        {{ $t('common.username') }}
        <input v-model="username" required maxlength="64" autocomplete="username" class="field w-full px-3 py-2" />
      </label>
      <label class="flex flex-col gap-1 text-sm">
        {{ $t('forgotCode.discordName') }}
        <input v-model="discordName" required minlength="2" maxlength="64" class="field w-full px-3 py-2" />
      </label>
      <button type="submit" class="btn btn-primary" :disabled="status === 'sending'">{{ $t('forgotCode.send') }}</button>
      <p v-if="status === 'limited'" class="error-text text-sm" role="alert">{{ $t('forgotCode.limited') }}</p>
      <p v-else-if="status === 'error'" class="error-text text-sm" role="alert">{{ $t('forgotCode.error') }}</p>
    </form>
    <router-link to="/login" class="row-link text-sm">{{ $t('forgotCode.back') }}</router-link>
  </section>
</template>
