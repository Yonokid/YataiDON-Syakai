import { watch } from 'vue'
import { createI18n } from 'vue-i18n'

import { songLanguage } from './composables/useSongDisplay'
import en from './locales/en'
import ja from './locales/ja'
import zh from './locales/zh'

const STORAGE_KEY = 'yataidon_ui_language'

export const UI_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
  { code: 'zh', label: '简体中文' },
] as const

const stored = localStorage.getItem(STORAGE_KEY)

const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: UI_LANGUAGES.find((l) => l.code === stored)?.code ?? 'en',
  fallbackLocale: 'en',
  messages: { en, ja, zh, },
})

export const uiLanguage = i18n.global.locale

watch(uiLanguage, (code) => {
  localStorage.setItem(STORAGE_KEY, code)
  songLanguage.value = code
})
watch(uiLanguage, (code) => (document.documentElement.lang = code), { immediate: true })

export default i18n
