import type { NameplateColor } from './components/Nameplate.vue'

export interface Score {
  score_id: number
  has_replay: boolean
  hash: string
  title: Record<string, string>
  subtitle: Record<string, string>
  level: number
  difficulty: number
  crown: number
  rank: number
  score: number
  good: number
  ok: number
  bad: number
  drumroll: number
  max_combo: number
}

interface UnlockedTitle {
  number: number
  name: string
  nameplate_color?: NameplateColor
}

export interface Outfit {
  slot: number
  name: string
  chara_head_index: number
  chara_body_index: number
  chara_cos_index: number
  chara_is_costume: boolean
  chara_paint: number | null
}

export interface UserData {
  username: string
  title: string
  nameplate_color: NameplateColor
  dan: number | null
  gold: boolean
  force_unlock: boolean
  nameplate_bg: number | null
  player_board: number | null
  owned_cosmetics: { costume: number[]; head: number[]; body: number[]; paint: number[] }
  unlocked_titles: UnlockedTitle[]
  import_requested: boolean
  import_completed: boolean
  hidden: boolean
  chara_color_1: string
  chara_color_2: string
  chara_color_3: string
  chara_head_index: number
  chara_body_index: number
  chara_cos_index: number
  chara_is_costume: boolean
  puchichara: number | null
  owned_puchichara: number[]
  chara_paint: number | null
  outfits: Outfit[]
  don_points: number
  don_medals: number
  play_time_seconds: number
  settings: Record<string, string>
  favorites: string[]
  recent: string[]
  scores: (Score & { rating: number; donder_power: number })[]
}

export interface ChartInfo {
  bpm?: [min: number, max: number]
  density?: number
  drumroll?: number
  max_score?: number
  authors?: string[]
  tags?: string[]
  versions?: Partial<Record<'Arcade' | 'Console' | 'Mobile' | 'Other', string[]>>
}
