export let language = 'ru'

export function t(ru, en) {
  return language === 'en' ? en : ru
}

export function setLanguage(value) {
  language = value === 'en' ? 'en' : 'ru'
  document.documentElement.lang = language
  document.title = t('Горные башни · Защита аула', 'Mountain Towers · Village Defense')
}
