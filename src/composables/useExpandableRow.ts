import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

// Click or Enter on a score row opens its ScoreDetail; links and buttons inside keep their own action.
export function useExpandableRow() {
  const { t } = useI18n()
  const openId = ref<number | null>(null)

  function rowAttrs(id: number) {
    const toggle = (event: Event) => {
      if ((event.target as Element).closest('a, button')) return
      openId.value = openId.value === id ? null : id
    }
    return {
      class: 'cursor-pointer',
      tabindex: 0,
      'aria-expanded': openId.value === id,
      title: t('scores.details'),
      onClick: toggle,
      onKeydown: (event: KeyboardEvent) => event.key === 'Enter' && toggle(event),
    }
  }

  return { openId, rowAttrs }
}
