/**
 * The Skeptic Report — публичная конфигурация.
 *
 * SUPABASE_URL и SUPABASE_ANON_KEY можно спокойно держать в открытом репозитории:
 * это публичный ключ, а доступ к данным ограничен политиками RLS (см. supabase/migrations).
 * НИКОГДА не кладите сюда service_role key и токен Telegram-бота — они живут
 * только в секретах Supabase (Edge Functions → Secrets).
 *
 * Пока поля пустые, сайт работает в DEMO MODE на локальных данных из seed.js.
 * Так GitHub Pages отдаёт живую демку ещё до создания проекта Supabase.
 */
window.ASO_CONFIG = {
  SUPABASE_URL: '',      // напр. https://abcdefghijklm.supabase.co
  SUPABASE_ANON_KEY: '', // напр. eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9....
  SITE_NAME: 'The Skeptic Report',
  STORAGE_BUCKET: 'report-images',
  ARTICLES_ENABLED: true,
  // Кнопка «Через Steam»: Steam не умеет OIDC, для него нужен свой мост (см. README).
  STEAM_ENABLED: false,
  STEAM_LOGIN_URL: ''
};
