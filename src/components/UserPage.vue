<script setup lang="ts">
import QRCode from 'qrcode'
import { computed, defineAsyncComponent, ref, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import type { Outfit, UserData } from '../types'
import { useSongDisplay } from '../composables/useSongDisplay'
import { STORAGE_KEY } from '../stores/auth'
import FriendsPanel from './FriendsPanel.vue'
import HirobaImport from './HirobaImport.vue'
import Nameplate, { type NameplateColor } from './Nameplate.vue'
import SegControl from './SegControl.vue'
import TabNav from './TabNav.vue'

// Keeps three.js out of the main bundle
const TABS = ['profile', 'character', 'play', 'friends', 'account', 'hiroba'] as const
const queryTab = useRoute().query.tab
const tab = ref<(typeof TABS)[number]>(TABS.find((v) => v === queryTab) ?? 'profile')
const Chara3DViewer = defineAsyncComponent(() => import('./Chara3DViewer.vue'))

interface CostumeEntry {
  icon: string
  name: string
}
interface CostumeNames {
  body: Record<string, CostumeEntry>
  head: Record<string, CostumeEntry>
  costume: Record<string, CostumeEntry>
  paint: Record<string, { icon: string; name: string | null }>
}

const API_BASE_URL = import.meta.env.NETWORK_URL

const DEFAULT_TITLE = 'ドンダーデビュー！'

const props = defineProps<{ user: UserData; accessCode: string }>()
const emit = defineEmits<{
  logout: []
  'username-updated': [username: string]
  'title-updated': [update: { title: string; nameplate_color?: NameplateColor }]
  'chara-colors-updated': [colors: { chara_color_1: string; chara_color_2: string; chara_color_3: string }]
  'costume-updated': [
    costume: {
      chara_head_index: number
      chara_body_index: number
      chara_cos_index: number
      chara_is_costume: boolean
    },
  ]
  'puchi-updated': [puchichara: number | null]
  'paint-updated': [paint: number | null]
  'outfits-updated': [outfits: Outfit[]]
  'import-requested': []
  'force-unlock-updated': [user: UserData]
}>()
const { t } = useI18n()
const { songTitle } = useSongDisplay()

const qrRevealed = ref(false)
const qrDataUrl = ref('')

watchEffect(async () => {
  const loginUrl = `${window.location.origin}${import.meta.env.BASE_URL}login?code=${encodeURIComponent(props.accessCode)}`
  qrDataUrl.value = await QRCode.toDataURL(loginUrl, { margin: 1, width: 220 })
})

const newUsername = ref('')
const isSaving = ref(false)
const saveError = ref('')

const presetTitleNames = computed(() => [
  DEFAULT_TITLE,
  ...new Set(props.user.unlocked_titles.map((t) => t.name)),
])
const isPreset = presetTitleNames.value.includes(props.user.title)

const titleMode = ref<'preset' | 'custom'>(isPreset ? 'preset' : 'custom')
const presetTitle = ref(isPreset ? props.user.title : DEFAULT_TITLE)
const customTitle = ref(isPreset ? '' : props.user.title)
const previewTitle = computed(() =>
  titleMode.value === 'preset' ? presetTitle.value : customTitle.value.trim() || props.user.title,
)
// A forced-unlock frame pick overrides the title's tier, so the preview keeps the saved color then.
const previewColor = computed(() => {
  if (props.user.force_unlock && props.user.nameplate_bg !== null) return props.user.nameplate_color
  if (titleMode.value === 'custom') return 'red'
  return props.user.unlocked_titles.find((t) => t.name === presetTitle.value)?.nameplate_color ?? 'red'
})
const isSavingTitle = ref(false)
const titleSaveError = ref('')

async function saveTitle() {
  const title = titleMode.value === 'preset' ? presetTitle.value : customTitle.value.trim()
  if (!title) return

  isSavingTitle.value = true
  titleSaveError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/update_title?access_code=${encodeURIComponent(props.accessCode)}`,
      {
        method: 'POST',
        body: new URLSearchParams({ title }),
      },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    const data = await response.json().catch(() => ({}))
    emit('title-updated', { title, nameplate_color: data.nameplate_color })
  } catch {
    titleSaveError.value = t('user.titleSaveError')
  } finally {
    isSavingTitle.value = false
  }
}

const isRequestingImport = ref(false)
const importError = ref('')

const charaColor1 = ref(props.user.chara_color_1)
const charaColor2 = ref(props.user.chara_color_2)
const charaColor3 = ref(props.user.chara_color_3)
const isSavingColors = ref(false)
const colorSaveError = ref('')

async function saveCharaColors() {
  isSavingColors.value = true
  colorSaveError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/update_chara_colors?access_code=${encodeURIComponent(props.accessCode)}`,
      {
        method: 'POST',
        body: new URLSearchParams({
          chara_color_1: charaColor1.value,
          chara_color_2: charaColor2.value,
          chara_color_3: charaColor3.value,
        }),
      },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    emit('chara-colors-updated', {
      chara_color_1: charaColor1.value,
      chara_color_2: charaColor2.value,
      chara_color_3: charaColor3.value,
    })
  } catch {
    colorSaveError.value = t('user.colorSaveError')
  } finally {
    isSavingColors.value = false
  }
}

const costumeNames = ref<CostumeNames | null>(null)
fetch(`${import.meta.env.BASE_URL}costumes/costume_names.json`, { cache: 'no-cache' })
  .then((r) => r.json())
  .then((d) => (costumeNames.value = d))

const isCostumeMode = ref(props.user.chara_is_costume)
const headIndex = ref(props.user.chara_head_index)
const bodyIndex = ref(props.user.chara_body_index)
const cosIndex = ref(props.user.chara_cos_index)
const isSavingCostume = ref(false)
const costumeSaveError = ref('')

function costumeOptions(kind: 'head' | 'body' | 'costume') {
  const entries = costumeNames.value?.[kind]
  if (!entries) return []
  return Object.entries(entries)
    .map(([id, entry]) => ({ id: Number(id), ...entry }))
    .filter((o) => props.user.force_unlock || props.user.owned_cosmetics[kind].includes(o.id))
    .sort((a, b) => a.id - b.id)
}

const headOptions = computed(() => costumeOptions('head'))
const bodyOptions = computed(() => costumeOptions('body'))
const costumeOptionsList = computed(() => costumeOptions('costume'))

function iconUrl(kind: 'head' | 'body' | 'costume', id: number) {
  const entry = costumeNames.value?.[kind]?.[id]
  return entry ? `${import.meta.env.BASE_URL}costumes/${entry.icon}` : ''
}

async function saveCostume() {
  isSavingCostume.value = true
  costumeSaveError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/update_costume?access_code=${encodeURIComponent(props.accessCode)}`,
      {
        method: 'POST',
        body: new URLSearchParams({
          chara_head_index: String(headIndex.value),
          chara_body_index: String(bodyIndex.value),
          chara_cos_index: String(cosIndex.value),
          chara_is_costume: String(isCostumeMode.value),
        }),
      },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    emit('costume-updated', {
      chara_head_index: headIndex.value,
      chara_body_index: bodyIndex.value,
      chara_cos_index: cosIndex.value,
      chara_is_costume: isCostumeMode.value,
    })
  } catch {
    costumeSaveError.value = t('user.costumeSaveError')
  } finally {
    isSavingCostume.value = false
  }
}

function puchiUrl(id: number) {
  return `${import.meta.env.BASE_URL}costumes/acce/${id}.png`
}

// Sheets are Models/acce/<id>.png, ids 0-210
const ownedPuchis = computed(() =>
  props.user.force_unlock ? Array.from({ length: 211 }, (_, id) => id).filter((id) => id !== 135) : (props.user.owned_puchichara ?? []),
)
const puchiIndex = ref(props.user.puchichara ?? -1)
const isSavingPuchi = ref(false)
const puchiSaveError = ref('')

async function savePuchi() {
  isSavingPuchi.value = true
  puchiSaveError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/update_puchichara?access_code=${encodeURIComponent(props.accessCode)}`,
      {
        method: 'POST',
        body: new URLSearchParams({ puchichara: String(puchiIndex.value) }),
      },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    emit('puchi-updated', puchiIndex.value >= 0 ? puchiIndex.value : null)
  } catch {
    puchiSaveError.value = t('user.puchiSaveError')
  } finally {
    isSavingPuchi.value = false
  }
}

// Sheets are Models/paint/<id>.png, ids 1-57; names are optional (the JSON may be cached without them)
const paintOptions = computed(() =>
  (props.user.force_unlock
    ? Array.from({ length: 57 }, (_, i) => i + 1)
    : [...(props.user.owned_cosmetics.paint ?? [])].sort((a, b) => a - b)
  ).map((id) => ({ id, name: costumeNames.value?.paint?.[id]?.name ?? null })),
)
function paintUrl(id: number) {
  return `${import.meta.env.BASE_URL}costumes/paint/${id}.png`
}
const paintIndex = ref(props.user.chara_paint ?? 0)
const isSavingPaint = ref(false)
const paintSaveError = ref('')

async function savePaint() {
  isSavingPaint.value = true
  paintSaveError.value = ''
  try {
    const response = await fetch(`${API_BASE_URL}/update_paint?access_code=${encodeURIComponent(props.accessCode)}`, {
      method: 'POST',
      body: new URLSearchParams({ paint: String(paintIndex.value) }),
    })
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    emit('paint-updated', paintIndex.value || null)
  } catch {
    paintSaveError.value = t('user.makeupSaveError')
  } finally {
    isSavingPaint.value = false
  }
}

const OUTFIT_SLOTS = [0, 1, 2]
const outfitIn = (slot: number) => props.user.outfits.find((o) => o.slot === slot)
const outfitNames = ref(OUTFIT_SLOTS.map((slot) => outfitIn(slot)?.name ?? ''))
const isSavingOutfit = ref(false)
const outfitError = ref('')

async function postOutfit(path: string, fields: Record<string, string>) {
  isSavingOutfit.value = true
  outfitError.value = ''
  try {
    const response = await fetch(`${API_BASE_URL}/${path}?access_code=${encodeURIComponent(props.accessCode)}`, {
      method: 'POST',
      body: new URLSearchParams(fields),
    })
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    return true
  } catch {
    outfitError.value = t('user.outfitError')
    return false
  } finally {
    isSavingOutfit.value = false
  }
}

async function saveOutfit(slot: number) {
  const name = outfitNames.value[slot]!.trim()
  if (!(await postOutfit('save_outfit', { slot: String(slot), name }))) return
  const { chara_head_index, chara_body_index, chara_cos_index, chara_is_costume, chara_paint } = props.user
  const saved = { slot, name, chara_head_index, chara_body_index, chara_cos_index, chara_is_costume, chara_paint }
  emit('outfits-updated', [...props.user.outfits.filter((o) => o.slot !== slot), saved])
}

async function applyOutfit(outfit: Outfit) {
  if (!(await postOutfit('apply_outfit', { slot: String(outfit.slot) }))) return
  const { chara_head_index, chara_body_index, chara_cos_index, chara_is_costume, chara_paint } = outfit
  headIndex.value = chara_head_index
  bodyIndex.value = chara_body_index
  cosIndex.value = chara_cos_index
  isCostumeMode.value = chara_is_costume
  paintIndex.value = chara_paint ?? 0
  emit('costume-updated', { chara_head_index, chara_body_index, chara_cos_index, chara_is_costume })
  emit('paint-updated', chara_paint)
}

const forceUnlock = ref(props.user.force_unlock)
const isSavingForceUnlock = ref(false)
const forceUnlockError = ref('')

async function saveForceUnlock() {
  isSavingForceUnlock.value = true
  forceUnlockError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/update_force_unlock?access_code=${encodeURIComponent(props.accessCode)}`,
      { method: 'POST', body: new URLSearchParams({ enabled: String(forceUnlock.value) }) },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    const fresh = await fetch(`${API_BASE_URL}/user?access_code=${encodeURIComponent(props.accessCode)}`)
    if (!fresh.ok) throw new Error(`Unexpected status ${fresh.status}`)
    emit('force-unlock-updated', await fresh.json())
  } catch {
    forceUnlock.value = props.user.force_unlock
    forceUnlockError.value = t('user.forceUnlockError')
    isSavingForceUnlock.value = false
  }
}

const NAMEPLATE_BGS = ['red', 'blue', 'wood', 'purple', 'gold']
const isSavingNameplateBg = ref(false)
const nameplateBgError = ref('')

async function saveNameplateBg(bg: number) {
  isSavingNameplateBg.value = true
  nameplateBgError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/update_nameplate_bg?access_code=${encodeURIComponent(props.accessCode)}`,
      { method: 'POST', body: new URLSearchParams({ nameplate_bg: String(bg) }) },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    const fresh = await fetch(`${API_BASE_URL}/user?access_code=${encodeURIComponent(props.accessCode)}`)
    if (!fresh.ok) throw new Error(`Unexpected status ${fresh.status}`)
    emit('force-unlock-updated', await fresh.json())
  } catch {
    nameplateBgError.value = t('user.nameplateBgError')
  } finally {
    isSavingNameplateBg.value = false
  }
}

const PLAYER_BOARDS = [
  { value: 0, key: 'user.playerBoardKantan' },
  { value: 1, key: 'user.playerBoardFutsuu' },
  { value: 2, key: 'user.playerBoardMuzukashii' },
  { value: 3, key: 'user.playerBoardOni' },
  { value: 4, key: 'user.playerBoardUra' },
  { value: 5, key: 'user.playerBoardOniUra' },
]
const isSavingPlayerBoard = ref(false)
const playerBoardError = ref('')

async function savePlayerBoard(board: number) {
  isSavingPlayerBoard.value = true
  playerBoardError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/update_player_board?access_code=${encodeURIComponent(props.accessCode)}`,
      { method: 'POST', body: new URLSearchParams({ player_board: String(board) }) },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    const fresh = await fetch(`${API_BASE_URL}/user?access_code=${encodeURIComponent(props.accessCode)}`)
    if (!fresh.ok) throw new Error(`Unexpected status ${fresh.status}`)
    emit('force-unlock-updated', await fresh.json())
  } catch {
    playerBoardError.value = t('user.playerBoardError')
  } finally {
    isSavingPlayerBoard.value = false
  }
}

const PLAYSTYLES = ['', 'drum', 'keyboard', 'controller', 'touch', 'other']
const isSavingPlaystyle = ref(false)
const playstyleError = ref('')

async function savePlaystyle(playstyle: string) {
  if (isSavingPlaystyle.value) return
  isSavingPlaystyle.value = true
  playstyleError.value = ''
  try {
    await postSettings([['playstyle', playstyle]])
    const fresh = await fetch(`${API_BASE_URL}/user?access_code=${encodeURIComponent(props.accessCode)}`)
    if (!fresh.ok) throw new Error(`Unexpected status ${fresh.status}`)
    emit('force-unlock-updated', await fresh.json())
  } catch {
    playstyleError.value = t('user.playstyleError')
  } finally {
    isSavingPlaystyle.value = false
  }
}

async function requestScoreImport() {
  if (!confirm(t('user.importConfirm'))) return

  isRequestingImport.value = true
  importError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/request_score_import?access_code=${encodeURIComponent(props.accessCode)}`,
      { method: 'POST' },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    emit('import-requested')
  } catch {
    importError.value = t('user.importError')
  } finally {
    isRequestingImport.value = false
  }
}

const t14Password = ref('')
const isImportingT14 = ref(false)
const t14ImportError = ref('')
const t14ImportMessage = ref('')

function passwordFromInput(raw: string) {
  const text = raw.trim()
  try {
    const url = new URL(text)
    if (url.hostname === 'dojo.taiko-m.com' || url.hostname.endsWith('.dojo.taiko-m.com')) {
      return url.pathname.replace(/^\/+|\/+$/g, '')
    }
  } catch {
    // Not a URL; treat it as a bare password.
  }
  const marker = 'dojo.taiko-m.com/'
  const index = text.indexOf(marker)
  if (index >= 0) return text.slice(index + marker.length).replace(/^\/+|\/+$/g, '')
  return text
}

async function importT14Password() {
  const password = passwordFromInput(t14Password.value)
  if (!password) return

  isImportingT14.value = true
  t14ImportError.value = ''
  t14ImportMessage.value = ''
  try {
    const body = new FormData()
    body.set('password', password)
    const response = await fetch(
      `${API_BASE_URL}/import_t14_password?access_code=${encodeURIComponent(props.accessCode)}`,
      { method: 'POST', body },
    )
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      if (response.status === 409) throw new Error('duplicate')
      if (typeof data.detail === 'string' && data.detail.startsWith('unmapped T14 songs')) {
        throw new Error('unmapped')
      }
      throw new Error('generic')
    }
    t14ImportMessage.value = t('user.t14ImportOk', { count: data.imported })
    t14Password.value = ''
  } catch (error) {
    const kind = error instanceof Error ? error.message : 'generic'
    t14ImportError.value =
      kind === 'duplicate'
        ? t('user.t14ImportDuplicate')
        : kind === 'unmapped'
          ? t('user.t14ImportUnmapped')
          : t('user.t14ImportError')
  } finally {
    isImportingT14.value = false
  }
}

const hidden = ref(props.user.hidden)
const deleteUsername = ref('')
const deleteCode = ref('')
const canDelete = computed(() => deleteUsername.value === props.user.username && deleteCode.value === props.accessCode)
const privacyError = ref(false)

// The access code goes in a header here so it stays out of URLs.
async function accountRequest(path: string, method = 'GET') {
  privacyError.value = false
  const response = await fetch(`${API_BASE_URL}/account${path}`, {
    method,
    headers: { 'X-Access-Code': props.accessCode },
  }).catch(() => null)
  if (response?.ok) return response
  privacyError.value = true
  return null
}

async function saveHidden() {
  if (!(await accountRequest(`/hidden?hidden=${hidden.value}`, 'POST'))) hidden.value = !hidden.value
}

async function exportData() {
  const response = await accountRequest('/export')
  if (!response) return
  const link = document.createElement('a')
  link.href = URL.createObjectURL(await response.blob())
  link.download = 'yataidon-data.json'
  link.click()
  URL.revokeObjectURL(link.href)
}

async function deleteAccount() {
  if (!canDelete.value) return
  if (!(await accountRequest('', 'DELETE'))) return
  localStorage.removeItem(STORAGE_KEY)
  window.location.assign(`${import.meta.env.BASE_URL}login`)
}

async function saveUsername() {
  const username = newUsername.value.trim()
  if (!username) return

  isSaving.value = true
  saveError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/update_username?access_code=${encodeURIComponent(props.accessCode)}`,
      {
        method: 'POST',
        body: new URLSearchParams({ username }),
      },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    emit('username-updated', username)
  } catch {
    saveError.value = t('user.usernameSaveError')
  } finally {
    isSaving.value = false
  }
}

const SKIN_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
  { code: 'zh', label: '中文' },
  { code: 'ko', label: '한국어' },
]

const SKINS = [
  'PyTaikoGreen',
  'YataiDON12Asia',
  'YataiDON14',
  'YataiDON8',
  'YataiDONNijiiro',
  'YataiDONRed',
]

const userSkin = ref(props.user.settings?.skin ?? '')
const userLanguage = ref(props.user.settings?.language ?? '')
const isSavingAppearance = ref(false)
const appearanceSaveError = ref('')

async function postSettings(settings: [string, string][]) {
  for (const [key, value] of settings) {
    const response = await fetch(
      `${API_BASE_URL}/update_settings?access_code=${encodeURIComponent(props.accessCode)}`,
      { method: 'POST', body: new URLSearchParams({ key, value }) },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
  }
}

async function saveAppearance() {
  isSavingAppearance.value = true
  appearanceSaveError.value = ''
  try {
    await postSettings([
      ['skin', userSkin.value.trim()],
      ['language', userLanguage.value],
    ])
  } catch {
    appearanceSaveError.value = t('user.appearanceSaveError')
  } finally {
    isSavingAppearance.value = false
  }
}

// Tenths: 1-20 is 0.1x-2.0x, then 3.0x and 4.0x, matching the in-game speed step
const SPEEDS = [...Array.from({ length: 20 }, (_, i) => i + 1), 30, 40]
// Index into the skin's Sounds/hit_sounds/<n> folders; -1 is the silence entry. Labels only.
const NEIRO_NAMES = [
  'Taiko',
  'Festival',
  'Dog & Cat',
  'Deluxe Taiko',
  'Drum',
  'Tambourine',
  'Wada-don',
  'Hand Claps',
  'Conga',
  '8-bit Taiko',
  'Soiya',
  'Mekadon',
  'Funassyi',
  'Rap',
  'Hosogai-san',
  'Akemi-chan',
  'Synth Drum',
  'Shuriken',
  'Puchipuchi',
  'Electric Guitar',
  'Fish',
]
const BOOL_MODIFIERS = [
  { key: 'auto', label: 'user.modifierAuto' },
  { key: 'display', label: 'user.modifierDisplay' },
  { key: 'inverse', label: 'user.modifierInverse' },
  { key: 'skip', label: 'user.modifierSkip' },
] as const

const mods = ref({
  auto: props.user.settings?.modifier_auto === '1',
  display: props.user.settings?.modifier_display === '1',
  inverse: props.user.settings?.modifier_inverse === '1',
  skip: props.user.settings?.modifier_skip === '1',
  speed: Number(props.user.settings?.modifier_speed ?? 10),
  random: Number(props.user.settings?.modifier_random ?? 0),
  neiro: Number(props.user.settings?.neiro_index ?? 0),
})
const isSavingModifiers = ref(false)
const modifiersSaveError = ref('')

async function saveModifiers() {
  isSavingModifiers.value = true
  modifiersSaveError.value = ''
  try {
    await postSettings([
      ['modifier_auto', mods.value.auto ? '1' : '0'],
      ['modifier_speed', String(mods.value.speed)],
      ['modifier_display', mods.value.display ? '1' : '0'],
      ['modifier_inverse', mods.value.inverse ? '1' : '0'],
      ['modifier_random', String(mods.value.random)],
      ['modifier_skip', mods.value.skip ? '1' : '0'],
      ['neiro_index', String(mods.value.neiro)],
    ])
  } catch {
    modifiersSaveError.value = t('user.modifiersSaveError')
  } finally {
    isSavingModifiers.value = false
  }
}

interface CatalogSong {
  hash: string
  title: Record<string, string>
  subtitle: Record<string, string>
  difficulty: number
  note_count: number | null
}

const catalog = ref<CatalogSong[]>([])
const favorites = ref<string[]>(props.user.favorites ?? [])
const favoriteSearch = ref('')
const isSavingFavorites = ref(false)
const favoritesSaveError = ref('')

// A song's favorite hash is its difficulty hashes concatenated in course order (the client's
// get_single_hash), so grouping the catalog by title and subtitle reproduces it.
// shortcut: two chart files sharing a title and subtitle merge here, and a favorite of either
// then shows as unknown; fine while the catalog is one file per song.
const songsByHash = computed(() => {
  const groups = new Map<string, CatalogSong[]>()
  for (const song of catalog.value) {
    const key = `${JSON.stringify(song.title)}|${JSON.stringify(song.subtitle)}`
    const group = groups.get(key)
    if (group) group.push(song)
    else groups.set(key, [song])
  }
  const byHash = new Map<string, CatalogSong>()
  for (const group of groups.values()) {
    // the client's hash has five slots (Easy..Ura), so anything beyond course 4 is not part of it
    const charts = group.filter((chart) => chart.difficulty < 5).sort((a, b) => a.difficulty - b.difficulty)
    const first = charts[0]
    if (first) byHash.set(charts.map((chart) => chart.hash).join(''), first)
  }
  return byHash
})

const favoriteSongs = computed(() =>
  favorites.value.map((hash) => ({ hash, song: songsByHash.value.get(hash) })),
)
const searchResults = computed(() => {
  const query = favoriteSearch.value.trim().toLowerCase()
  if (!query) return []
  const results: { hash: string; title: Record<string, string> }[] = []
  for (const [hash, song] of songsByHash.value) {
    if (favorites.value.includes(hash)) continue
    const title = song.title.en ?? Object.values(song.title)[0] ?? ''
    const subtitle = song.subtitle.en ?? Object.values(song.subtitle)[0] ?? ''
    if (`${title} ${subtitle}`.toLowerCase().includes(query)) {
      results.push({ hash, title: song.title })
    }
    if (results.length >= 10) break
  }
  return results
})

async function saveFavorites(next: string[]) {
  isSavingFavorites.value = true
  favoritesSaveError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/update_song_list?access_code=${encodeURIComponent(props.accessCode)}`,
      { method: 'POST', body: new URLSearchParams({ kind: 'favorites', hashes: JSON.stringify(next) }) },
    )
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`)
    favorites.value = next
  } catch {
    favoritesSaveError.value = t('user.favoritesSaveError')
  } finally {
    isSavingFavorites.value = false
  }
}

function addFavorite(hash: string) {
  if (!favorites.value.includes(hash)) saveFavorites([hash, ...favorites.value])
}

function removeFavorite(hash: string) {
  saveFavorites(favorites.value.filter((favorite) => favorite !== hash))
}

fetch(`${API_BASE_URL}/songs`)
  .then((response) => (response.ok ? response.json() : Promise.reject()))
  .then((data: { songs: CatalogSong[] }) => {
    catalog.value = data.songs
  })
  .catch(() => {})

</script>

<template>
  <div class="flex w-full max-w-4xl flex-col gap-4">
    <section class="card flex flex-wrap items-center justify-between gap-4">
      <Nameplate
        :username="user.username"
        :title="previewTitle"
        :color="previewColor"
        :dan="user.dan"
        :gold="user.gold"
      />
      <dl class="flex gap-6 sm:gap-8">
        <div>
          <dt class="muted text-sm">{{ $t('user.donPoints') }}</dt>
          <dd class="text-xl font-semibold">{{ user.don_points.toLocaleString() }}</dd>
        </div>
        <div>
          <dt class="muted text-sm">{{ $t('user.donMedals') }}</dt>
          <dd class="text-xl font-semibold">{{ user.don_medals.toLocaleString() }}</dd>
        </div>
        <div>
          <dt class="muted text-sm">{{ $t('user.timePlayed') }}</dt>
          <dd class="text-xl font-semibold">
            {{ $t('user.timePlayedValue', { h: Math.floor(user.play_time_seconds / 3600), m: Math.floor(user.play_time_seconds / 60) % 60 }) }}
          </dd>
        </div>
      </dl>
    </section>

    <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div class="mx-auto w-3/5 max-w-60 shrink-0 sm:sticky sm:top-20 sm:mx-0 sm:w-64 sm:max-w-none">
        <Chara3DViewer
          :is-costume="isCostumeMode"
          :head="headIndex"
          :body="bodyIndex"
          :cos="cosIndex"
          :colors="[charaColor1, charaColor2, charaColor3]"
          :puchi="puchiIndex"
          :paint="paintIndex"
        />
      </div>

      <div class="flex min-w-0 flex-1 flex-col gap-4">
        <TabNav v-model="tab" :tabs="TABS.map((v) => ({ value: v, label: $t('user.tab_' + v) }))" />

        <div v-show="tab === 'profile'" class="flex flex-col gap-4">
          <div
            class="card flex w-full flex-col gap-2"
          >
            <p>{{ $t('user.setUsername') }}</p>
            <form class="flex flex-wrap gap-2" @submit.prevent="saveUsername">
              <input
                v-model="newUsername"
                type="text"
                maxlength="32"
                :placeholder="$t('user.newUsernamePlaceholder')"
                :disabled="isSaving"
                class="field"
              />
              <button type="submit" class="btn btn-primary" :disabled="isSaving || !newUsername.trim()">{{ $t('common.save') }}</button>
            </form>
            <p v-if="saveError" class="error-text text-sm">{{ saveError }}</p>
          </div>
          <div
            class="card flex w-full flex-col gap-2"
          >
            <p>{{ $t('user.setTitle') }}</p>
            <form class="flex flex-wrap items-center gap-2" @submit.prevent="saveTitle">
              <label class="flex cursor-pointer items-center gap-1 text-sm">
                <input v-model="titleMode" type="radio" value="preset" :disabled="isSavingTitle" />
                {{ $t('user.titlePreset') }}
              </label>
              <label class="flex cursor-pointer items-center gap-1 text-sm">
                <input v-model="titleMode" type="radio" value="custom" :disabled="isSavingTitle" />
                {{ $t('user.titleCustom') }}
              </label>
              <select
                v-if="titleMode === 'preset'"
                v-model="presetTitle"
                :disabled="isSavingTitle"
                class="field"
              >
                <option v-for="name in presetTitleNames" :key="name" :value="name">{{ name }}</option>
              </select>
              <input
                v-if="titleMode === 'custom'"
                v-model="customTitle"
                type="text"
                maxlength="32"
                :placeholder="$t('user.customTitlePlaceholder')"
                :disabled="isSavingTitle"
                class="field"
              />
              <button
                type="submit"
                class="btn btn-primary"
                :disabled="isSavingTitle || (titleMode === 'custom' && !customTitle.trim())"
              >
                {{ $t('common.save') }}
              </button>
            </form>
            <p v-if="titleSaveError" class="error-text text-sm">{{ titleSaveError }}</p>
          </div>
          <div class="card flex flex-col items-start gap-2">
            <span class="text-sm">{{ $t('user.playstyle') }}:</span>
            <SegControl
              :model-value="user.settings.playstyle ?? ''"
              :options="PLAYSTYLES.map((v) => ({ value: v, label: $t('user.playstyle_' + (v || 'none')) }))"
              @update:model-value="savePlaystyle"
            />
            <p v-if="playstyleError" class="error-text text-sm">{{ playstyleError }}</p>
          </div>
          <div class="card flex flex-col gap-1">
            <label class="flex cursor-pointer items-center gap-2 text-sm">
              <input v-model="forceUnlock" type="checkbox" :disabled="isSavingForceUnlock" @change="saveForceUnlock" />
              {{ $t('user.forceUnlock') }}
            </label>
            <p class="muted text-xs">{{ $t('user.forceUnlockHint') }}</p>
            <p v-if="forceUnlockError" class="error-text text-sm">{{ forceUnlockError }}</p>
            <div v-if="user.force_unlock" class="flex flex-wrap items-center justify-center gap-2 text-sm">
              <span>{{ $t('user.nameplateBg') }}:</span>
              <button
                type="button"
                class="btn"
                :class="{ 'font-bold underline': user.nameplate_bg === null }"
                :disabled="isSavingNameplateBg"
                @click="saveNameplateBg(-1)"
              >
                {{ $t('user.nameplateBgDefault') }}
              </button>
              <button
                v-for="(c, i) in NAMEPLATE_BGS"
                :key="c"
                type="button"
                class="btn"
                :class="{ 'font-bold underline': user.nameplate_bg === i }"
                :disabled="isSavingNameplateBg"
                @click="saveNameplateBg(i)"
              >
                {{ c }}
              </button>
            </div>
            <p v-if="nameplateBgError" class="error-text text-sm">{{ nameplateBgError }}</p>
          </div>
          <div class="card flex flex-col gap-1">
            <span class="text-sm">{{ $t('user.playerBoard') }}:</span>
            <p class="muted text-xs">{{ $t('user.playerBoardHint') }}</p>
            <div class="flex flex-wrap items-center justify-center gap-2 text-sm">
              <button
                v-for="b in PLAYER_BOARDS"
                :key="b.value"
                type="button"
                class="btn"
                :class="{ 'font-bold underline': (user.player_board ?? 3) === b.value }"
                :disabled="isSavingPlayerBoard"
                @click="savePlayerBoard(b.value)"
              >
                {{ $t(b.key) }}
              </button>
            </div>
            <p v-if="playerBoardError" class="error-text text-sm">{{ playerBoardError }}</p>
          </div>
        </div>

        <div v-show="tab === 'character'" class="flex flex-col gap-4">
          <div class="card flex flex-col gap-2">
            <span class="muted text-sm">{{ $t('user.donColors') }}</span>
            <div class="flex flex-wrap gap-4">
              <label class="flex cursor-pointer flex-col items-center gap-1 text-sm">
                <input v-model="charaColor1" type="color" class="h-10 w-10 cursor-pointer" />
                {{ $t('user.body') }}
              </label>
              <label class="flex cursor-pointer flex-col items-center gap-1 text-sm">
                <input v-model="charaColor2" type="color" class="h-10 w-10 cursor-pointer" />
                {{ $t('user.face') }}
              </label>
              <label class="flex cursor-pointer flex-col items-center gap-1 text-sm">
                <input v-model="charaColor3" type="color" class="h-10 w-10 cursor-pointer" />
                {{ $t('user.accent') }}
              </label>
            </div>
            <button type="button" class="btn btn-primary self-start" :disabled="isSavingColors" @click="saveCharaColors">{{ $t('user.saveColors') }}</button>
            <p v-if="colorSaveError" class="error-text text-sm">{{ colorSaveError }}</p>
          </div>

          <div class="card flex w-full flex-col gap-2">
            <span class="muted text-sm">{{ $t('user.costume') }}</span>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="isCostumeMode" type="checkbox" />
              {{ $t('user.fullCostume') }}
            </label>

            <div v-if="isCostumeMode" class="flex flex-col gap-1">
              <span class="muted text-xs">{{ costumeNames?.costume[cosIndex]?.name }}</span>
              <div class="grid max-h-72 w-full grid-cols-4 gap-2 overflow-y-auto rounded-control border border-neutral-300 p-2 sm:grid-cols-6 dark:border-neutral-700">
                <button
                  v-for="o in costumeOptionsList"
                  :key="o.id"
                  type="button"
                  :title="o.name"
                  class="rounded-chip border p-1"
                  :class="cosIndex === o.id ? 'border-don bg-don/10' : 'border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800'"
                  @click="cosIndex = o.id"
                >
                  <img :src="iconUrl('costume', o.id)" alt="" class="h-12 w-12" />
                </button>
              </div>
            </div>
            <div v-else class="flex w-full flex-col gap-4">
              <div class="flex flex-col gap-1">
                <span class="muted text-xs">{{ $t('user.head') }} — {{ costumeNames?.head[headIndex]?.name }}</span>
                <div class="grid max-h-72 w-full grid-cols-4 gap-2 overflow-y-auto rounded-control border border-neutral-300 p-2 sm:grid-cols-6 dark:border-neutral-700">
                  <button
                    v-for="o in headOptions"
                    :key="o.id"
                    type="button"
                    :title="o.name"
                    class="rounded-chip border p-1"
                    :class="headIndex === o.id ? 'border-don bg-don/10' : 'border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800'"
                    @click="headIndex = o.id"
                  >
                    <img :src="iconUrl('head', o.id)" alt="" class="h-12 w-12" />
                  </button>
                </div>
              </div>
              <div class="flex flex-col gap-1">
                <span class="muted text-xs">{{ $t('user.body') }} — {{ costumeNames?.body[bodyIndex]?.name }}</span>
                <div class="grid max-h-72 w-full grid-cols-4 gap-2 overflow-y-auto rounded-control border border-neutral-300 p-2 sm:grid-cols-6 dark:border-neutral-700">
                  <button
                    v-for="o in bodyOptions"
                    :key="o.id"
                    type="button"
                    :title="o.name"
                    class="rounded-chip border p-1"
                    :class="bodyIndex === o.id ? 'border-don bg-don/10' : 'border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800'"
                    @click="bodyIndex = o.id"
                  >
                    <img :src="iconUrl('body', o.id)" alt="" class="h-12 w-12" />
                  </button>
                </div>
              </div>
            </div>

            <button type="button" class="btn btn-primary self-start" :disabled="isSavingCostume" @click="saveCostume">{{ $t('user.saveCostume') }}</button>
            <p v-if="costumeSaveError" class="error-text text-sm">{{ costumeSaveError }}</p>
          </div>

          <div v-if="ownedPuchis.length" class="card flex w-full flex-col gap-2">
            <span class="muted text-sm">{{ $t('user.puchichara') }}</span>
            <div class="grid max-h-72 w-full grid-cols-4 gap-2 overflow-y-auto rounded-control border border-neutral-300 p-2 sm:grid-cols-6 dark:border-neutral-700">
              <button
                v-for="id in [-1, ...ownedPuchis]"
                :key="id"
                type="button"
                class="flex items-center justify-center rounded-chip border p-1"
                :class="puchiIndex === id ? 'border-don bg-don/10' : 'border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800'"
                @click="puchiIndex = id"
              >
                <!-- sheets are two frames stacked vertically; show the top one -->
                <img
                  v-if="id >= 0"
                  :src="puchiUrl(id)"
                  alt=""
                  class="h-12 w-12 object-cover object-top"
                />
                <span v-else class="muted flex h-12 w-12 items-center justify-center text-xs">{{ $t('user.puchiNone') }}</span>
              </button>
            </div>
            <button type="button" class="btn btn-primary self-start" :disabled="isSavingPuchi" @click="savePuchi">{{ $t('user.savePuchi') }}</button>
            <p v-if="puchiSaveError" class="error-text text-sm">{{ puchiSaveError }}</p>
          </div>

          <div v-if="paintOptions.length" class="card flex w-full flex-col gap-2">
            <span class="muted text-sm">{{ $t('user.makeup') }}</span>
            <div class="grid max-h-72 w-full grid-cols-4 gap-2 overflow-y-auto rounded-control border border-neutral-300 p-2 sm:grid-cols-6 dark:border-neutral-700">
              <button
                v-for="o in [{ id: 0, name: null }, ...paintOptions]"
                :key="o.id"
                type="button"
                class="flex items-center justify-center rounded-chip border p-1"
                :class="paintIndex === o.id ? 'border-don bg-don/10' : 'border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800'"
                :title="o.name ?? undefined"
                @click="paintIndex = o.id"
              >
                <!-- sheets are 12 face frames stacked vertically; show the top one -->
                <img
                  v-if="o.id > 0"
                  :src="paintUrl(o.id)"
                  alt=""
                  class="h-12 w-12 object-cover object-top"
                />
                <span v-else class="muted flex h-12 w-12 items-center justify-center text-xs">{{ $t('user.puchiNone') }}</span>
              </button>
            </div>
            <button type="button" class="btn btn-primary self-start" :disabled="isSavingPaint" @click="savePaint">{{ $t('user.saveMakeup') }}</button>
            <p v-if="paintSaveError" class="error-text text-sm">{{ paintSaveError }}</p>
          </div>

          <div class="card flex w-full flex-col gap-2">
            <span class="muted text-sm">{{ $t('user.outfits') }}</span>
            <p class="muted text-xs">{{ $t('user.outfitsHint') }}</p>
            <form v-for="slot in OUTFIT_SLOTS" :key="slot" class="flex flex-wrap items-center gap-2" @submit.prevent="saveOutfit(slot)">
              <template v-for="o in [outfitIn(slot)]" :key="slot">
                <img
                  v-if="o"
                  :src="o.chara_is_costume ? iconUrl('costume', o.chara_cos_index) : iconUrl('head', o.chara_head_index)"
                  alt=""
                  class="h-12 w-12"
                />
                <span v-else class="h-12 w-12" />
                <input
                  v-model="outfitNames[slot]"
                  type="text"
                  maxlength="20"
                  class="field min-w-0 flex-1"
                  :placeholder="$t('user.outfitName', { n: slot + 1 })"
                  :aria-label="$t('user.outfitName', { n: slot + 1 })"
                />
                <button type="submit" class="btn" :disabled="isSavingOutfit || !outfitNames[slot]?.trim()">{{ $t('common.save') }}</button>
                <button type="button" class="btn btn-primary" :disabled="isSavingOutfit || !o" @click="o && applyOutfit(o)">
                  {{ $t('user.outfitWear') }}
                </button>
              </template>
            </form>
            <p v-if="outfitError" class="error-text text-sm">{{ outfitError }}</p>
          </div>

        </div>

        <div v-show="tab === 'play'" class="flex flex-col gap-4">
          <div
            class="card flex w-full flex-col gap-2"
          >
            <p>{{ $t('user.appearance') }}</p>
            <form class="flex flex-wrap items-center gap-2" @submit.prevent="saveAppearance">
              <select v-model="userSkin" :disabled="isSavingAppearance" class="field">
                <option value="">{{ $t('user.cabinetDefault') }}</option>
                <option v-for="s in SKINS" :key="s" :value="s">{{ s }}</option>
              </select>
              <select v-model="userLanguage" :disabled="isSavingAppearance" class="field">
                <option value="">{{ $t('user.cabinetDefault') }}</option>
                <option v-for="l in SKIN_LANGUAGES" :key="l.code" :value="l.code">{{ l.label }}</option>
              </select>
              <button type="submit" class="btn btn-primary" :disabled="isSavingAppearance">{{ $t('common.save') }}</button>
            </form>
            <p class="muted text-xs">{{ $t('user.appearanceHint') }}</p>
            <p v-if="appearanceSaveError" class="error-text text-sm">{{ appearanceSaveError }}</p>
          </div>
          <div
            class="card flex w-full flex-col gap-2"
          >
            <p>{{ $t('user.modifiers') }}</p>
            <form class="flex flex-wrap items-center gap-3" @submit.prevent="saveModifiers">
              <label
                v-for="modifier in BOOL_MODIFIERS"
                :key="modifier.key"
                class="flex cursor-pointer items-center gap-1 text-sm"
              >
                <input v-model="mods[modifier.key]" type="checkbox" :disabled="isSavingModifiers" />
                {{ $t(modifier.label) }}
              </label>
              <label class="flex items-center gap-1 text-sm">
                {{ $t('user.speed') }}
                <select v-model.number="mods.speed" :disabled="isSavingModifiers" class="field">
                  <option v-for="speed in SPEEDS" :key="speed" :value="speed">{{ (speed / 10).toFixed(1) }}×</option>
                </select>
              </label>
              <label class="flex items-center gap-1 text-sm">
                {{ $t('user.random') }}
                <select v-model.number="mods.random" :disabled="isSavingModifiers" class="field">
                  <option :value="0">{{ $t('user.randomOff') }}</option>
                  <option :value="1">{{ $t('user.randomKimagure') }}</option>
                  <option :value="2">{{ $t('user.randomDetarame') }}</option>
                </select>
              </label>
              <label class="flex items-center gap-1 text-sm">
                {{ $t('user.neiro') }}
                <select v-model.number="mods.neiro" :disabled="isSavingModifiers" class="field">
                  <option v-for="(name, index) in NEIRO_NAMES" :key="name" :value="index">{{ name }}</option>
                  <option :value="-1">{{ $t('user.neiroNone') }}</option>
                </select>
              </label>
              <button type="submit" class="btn btn-primary" :disabled="isSavingModifiers">{{ $t('common.save') }}</button>
            </form>
            <p class="muted text-xs">{{ $t('user.modifiersHint') }}</p>
            <p v-if="modifiersSaveError" class="error-text text-sm">{{ modifiersSaveError }}</p>
          </div>
          <div
            class="card flex w-full flex-col gap-2"
          >
            <p>{{ $t('user.favorites') }}</p>
            <ul class="flex w-full flex-col gap-1">
              <li
                v-for="entry in favoriteSongs"
                :key="entry.hash"
                class="flex items-center justify-between gap-2 text-sm"
              >
                <span>{{ entry.song ? songTitle(entry.song.title) : $t('user.unknownSong') }}</span>
                <button type="button" class="btn" :disabled="isSavingFavorites" @click="removeFavorite(entry.hash)">
                  {{ $t('common.remove') }}
                </button>
              </li>
              <li v-if="favoriteSongs.length === 0" class="muted text-sm">{{ $t('user.noFavorites') }}</li>
            </ul>
            <input
              v-model="favoriteSearch"
              type="search"
              :placeholder="$t('user.favoriteSearch')"
              :disabled="isSavingFavorites"
              class="field"
            />
            <ul v-if="searchResults.length > 0" class="flex w-full flex-col gap-1">
              <li v-for="result in searchResults" :key="result.hash" class="flex items-center justify-between gap-2 text-sm">
                <span>{{ songTitle(result.title) }}</span>
                <button type="button" class="btn" :disabled="isSavingFavorites" @click="addFavorite(result.hash)">
                  {{ $t('common.add') }}
                </button>
              </li>
            </ul>
            <p class="muted text-xs">{{ $t('user.favoritesHint') }}</p>
            <p v-if="favoritesSaveError" class="error-text text-sm">{{ favoritesSaveError }}</p>
          </div>
        </div>

        <div v-if="tab === 'friends'" class="flex flex-col gap-4">
          <FriendsPanel :access-code="accessCode" :scope="user.settings?.leaderboard_scope ?? 'public'" />
        </div>

        <div v-show="tab === 'hiroba'" class="flex flex-col gap-4">
          <HirobaImport :catalog="catalog" :scores="user.scores" :access-code="accessCode" />
        </div>

        <div v-show="tab === 'account'" class="flex flex-col gap-4">
          <div class="card flex flex-col gap-2">
            <span class="muted text-sm">{{ $t('user.loginOnPhone') }}</span>
            <button
              type="button"
              class="relative h-[220px] w-[220px] overflow-hidden rounded-control border border-neutral-300 dark:border-neutral-700"
              @click="qrRevealed = !qrRevealed"
            >
              <img
                v-if="qrDataUrl"
                :src="qrDataUrl"
                alt="QR login code"
                class="h-full w-full transition-[filter]"
                :class="qrRevealed ? '' : 'blur-xl'"
              />
              <span
                v-if="!qrRevealed"
                class="absolute inset-0 flex items-center justify-center bg-white/40 text-center text-sm font-medium dark:bg-black/40"
              >
                {{ $t('user.tapToReveal') }}
              </span>
            </button>
            <p class="min-h-5 text-sm">
              <template v-if="qrRevealed && qrDataUrl">{{ accessCode }}</template>
            </p>
            <p class="muted max-w-xs text-xs">
              {{ $t('user.qrHint') }}
            </p>
          </div>
          <div class="card flex flex-col gap-2">
            <p v-if="user.import_completed" class="muted text-sm">{{ $t('user.importCompleted') }}</p>
            <p v-else-if="user.import_requested" class="muted text-sm">
              {{ $t('user.importRequested') }}
            </p>
            <button
              v-else
              type="button"
              class="btn"
              :disabled="isRequestingImport"
              @click="requestScoreImport"
            >
              {{ $t('user.importButton') }}
            </button>
            <p v-if="importError" class="error-text text-sm">{{ importError }}</p>
          </div>
          <div class="card flex flex-col gap-2">
            <span class="muted text-sm">{{ $t('user.t14Import') }}</span>
            <p class="muted text-xs">{{ $t('user.t14ImportHint') }}</p>
            <form class="flex flex-wrap items-end gap-2" @submit.prevent="importT14Password">
              <input
                v-model="t14Password"
                type="text"
                autocomplete="off"
                spellcheck="false"
                :placeholder="$t('user.t14ImportPlaceholder')"
                :disabled="isImportingT14"
                class="field min-w-0 flex-1"
              />
              <button
                type="submit"
                class="btn btn-primary"
                :disabled="isImportingT14 || !t14Password.trim()"
              >
                {{ isImportingT14 ? $t('user.t14Importing') : $t('user.t14ImportButton') }}
              </button>
            </form>
            <p v-if="t14ImportMessage" class="muted text-sm">{{ t14ImportMessage }}</p>
            <p v-if="t14ImportError" class="error-text text-sm">{{ t14ImportError }}</p>
          </div>
          <div class="card flex flex-col gap-2">
            <span class="muted text-sm">{{ $t('user.privacy') }}</span>
            <label class="flex cursor-pointer items-center gap-2 text-sm">
              <input v-model="hidden" type="checkbox" @change="saveHidden" />
              {{ $t('user.hidePublic') }}
            </label>
            <button type="button" class="btn self-start" @click="exportData">{{ $t('user.exportData') }}</button>
            <p class="muted text-xs">{{ $t('user.deleteHint') }}</p>
            <form class="flex flex-wrap gap-2" @submit.prevent="deleteAccount">
              <input
                v-model="deleteUsername"
                type="text"
                autocomplete="off"
                spellcheck="false"
                :placeholder="$t('user.deleteUsername')"
                :aria-label="$t('user.deleteUsername')"
                class="field min-w-0 flex-1"
                @paste.prevent
                @drop.prevent
              />
              <input
                v-model="deleteCode"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                spellcheck="false"
                :placeholder="$t('user.deleteCode')"
                :aria-label="$t('user.deleteCode')"
                class="field min-w-0 flex-1"
                @paste.prevent
                @drop.prevent
              />
              <button type="submit" class="btn" :disabled="!canDelete">
                {{ $t('user.deleteAccount') }}
              </button>
            </form>
            <p v-if="privacyError" class="error-text text-sm">{{ $t('user.privacyError') }}</p>
          </div>
          <button type="button" class="btn self-start" @click="$emit('logout')">{{ $t('user.logout') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>
