// Демо-данные: используются, когда Supabase ещё не подключён (DEMO MODE).
// Вселенные по умолчанию (в live-режиме приходят из таблицы public.universes).
const BUILTIN_UNIVERSES = [
  { slug: 'votv',     title: 'Voices of the Void',     subtitle: 'Обсерватория «Альфа»',       folder_label: 'VOICES_OF_THE_VOID', emoji: '🛰', is_approved: true },
  { slug: 'halflife', title: 'Black Mesa / Half-Life', subtitle: 'Сектор C • Каскад',           folder_label: 'BLACK_MESA_HL2',     emoji: '⚛', is_approved: true },
  { slug: 'lethal',   title: 'Lethal Company',         subtitle: 'The Company • Месячные квоты', folder_label: 'LETHAL_COMPANY',     emoji: '☣', is_approved: true },
  { slug: 'stalker',  title: 'S.T.A.L.K.E.R. / ЧЗО',   subtitle: 'НИИ ЧАЗ • Кордон',            folder_label: 'STALKER_ZONE',       emoji: '🌫', is_approved: true },
  { slug: 'custom',   title: 'Свои миры / Custom',     subtitle: 'Пользовательские досье',      folder_label: 'CUSTOM_REPORTS',     emoji: '🧩', is_approved: true }
];

// Записи намеренно пустые: архив наполняется через сайт (модерация в админке).
// Вернуть старые демо-записи: git show 7d1db4b:assets/js/seed.js > assets/js/seed.js
const INITIAL_REPORTS = [];

const DEMO_ARTICLES = [];

// Классические скрипты: const не попадает в window, а store.js читает window.*
window.INITIAL_REPORTS = INITIAL_REPORTS;
window.DEMO_ARTICLES = DEMO_ARTICLES;
window.BUILTIN_UNIVERSES = BUILTIN_UNIVERSES;
