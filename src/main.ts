import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/noto-sans-jp/400.css'
import '@fontsource/noto-sans-jp/500.css'
import '@fontsource/noto-sans-jp/700.css'
import './assets/main.css'

import { createApp } from 'vue'

import App from './App.vue'
import i18n from './i18n'
import router from './router'

createApp(App).use(router).use(i18n).mount('#app')
