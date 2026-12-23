<script setup lang="ts">
import { computed } from 'vue'
import { uiLanguage } from '../i18n'

const BASE = import.meta.env.BASE_URL
const INVITE_URL = 'https://discord.gg/XHcVYKW'

const COMMANDS = [
  ['/link', 'link'],
  ['/profile', 'profile'],
  ['/recent', 'recent'],
  ['/scores', 'scores'],
  ['/mog', 'mog'],
  ['/access_code', 'accessCode'],
  ['/unlink', 'unlink'],
] as const

// Channels where each site language may be spoken; the footnote is hidden while a list is empty.
const LANGUAGE_CHANNELS: Record<string, string[]> = {
  ja: [],
  zh: [],
  zh_tw: [],
}
const channels = computed(() => LANGUAGE_CHANNELS[uiLanguage.value] ?? [])
</script>

<template>
  <article class="card flex w-full max-w-2xl flex-col gap-3 self-start p-6 text-sm [&_h2]:mt-2 [&_h2]:font-semibold">
    <h1 class="text-2xl font-bold tracking-tight">{{ $t('discord.title') }}</h1>
    <p>{{ $t('discord.intro') }}</p>
    <a :href="INVITE_URL" target="_blank" rel="noopener" class="btn btn-primary self-start">{{ $t('discord.join') }}</a>

    <h2>{{ $t('discord.howTitle') }}</h2>
    <ol class="list-decimal space-y-1 pl-5">
      <li>{{ $t('discord.step1') }}</li>
      <li>{{ $t('discord.step2') }}</li>
      <li>{{ $t('discord.step3') }}</li>
    </ol>

    <h2>{{ $t('discord.commandsTitle') }}</h2>
    <dl class="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr] sm:gap-y-2">
      <template v-for="[command, key] in COMMANDS" :key="command">
        <dt><code class="font-semibold">{{ command }}</code></dt>
        <dd class="mb-2 sm:mb-0">{{ $t(`discord.commands.${key}`) }}</dd>
      </template>
    </dl>
    <img
      :src="`${BASE}discord/profile.png`"
      :alt="$t('discord.profileAlt')"
      width="442"
      height="229"
      class="h-auto max-w-full self-start rounded-md"
    />
    <p>{{ $t('discord.imageTip') }}</p>
    <p>{{ $t('discord.danRoles') }}</p>

    <p v-if="channels.length" class="muted border-t border-neutral-200 pt-3 text-xs dark:border-neutral-800">
      {{ $t('discord.languageNote', { channels: channels.map((c) => `#${c}`).join(', ') }) }}
    </p>
  </article>
</template>
