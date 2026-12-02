/* Data of every project shown on the hub.
   kind: game | site | app | mod   |   status: live | wip | local
   href: where the card goes. Empty = detail page (project.html?p=<slug>) */

const PROJECTS = [
  {
    slug: "chaos-chess",
    name: "CHAOS CHESS",
    kind: "game",
    year: "2026",
    status: "live",
    thumb: "assets/thumbs/chaos-chess.jpg",
    href: "https://demorix777.github.io/chaos-chess/",
    stack: ["HTML/CSS/JS", "Canvas", "WebAudio", "13 языков"],
    ru: {
      tag: "Шахматы, которые сходят с ума",
      desc: "Обычные шахматы — скучно: каждые 25 секунд на доску падает бутылка, прилетает НЛО с коровами или доска поворачивается на 90°. 301 ивент, боссы и рейтинг Эло с нуля.",
      features: ["301 случайный ивент и боссы", "Живые соперники, рейтинг Эло", "13 языков интерфейса", "Один HTML — без сборки"]
    },
    en: {
      tag: "Chess that goes insane",
      desc: "Regular chess is boring: every 25 seconds a giant bottle lands on the board, a UFO drops cows, or the board rotates 90°. 301 events, bosses and an Elo ladder from zero.",
      features: ["301 random events and bosses", "Live opponents, Elo rating", "13 UI languages", "One HTML file, no build"]
    },
    es: {
      tag: "Ajedrez que se vuelve loco",
      desc: "El ajedrez normal aburre: cada 25 segundos cae una botella gigante, un OVNI suelta vacas o el tablero gira 90°. 301 eventos, jefes y Elo desde cero.",
      features: ["301 eventos aleatorios y jefes", "Rivales reales, rating Elo", "Interfaz en 13 idiomas", "Un HTML, sin compilar"]
    }
  },
  {
    slug: "skeptic-report",
    name: "THE SKEPTIC REPORT",
    kind: "site",
    year: "2026",
    status: "live",
    thumb: "assets/thumbs/skeptic-report.jpg",
    href: "https://demorix777.github.io/skeptic-report/",
    stack: ["HTML/CSS/JS", "Supabase", "Postgres + RLS", "Auth · Discord"],
    ru: {
      tag: "Архив полевых отчётов и досье",
      desc: "Многостраничные досье из вселенных Voices of the Void, Half-Life, Lethal Company и STALKER в эстетике Windows 2000 / Source Engine. Бэкенд на Supabase, модерация прямо на сайте.",
      features: ["Досье, статьи и профили", "Комментарии с гифками", "Машинный перевод EN/ES", "Админка без отдельного сервера"]
    },
    en: {
      tag: "Field reports and dossier archive",
      desc: "Multi-page dossiers from Voices of the Void, Half-Life, Lethal Company and STALKER, wrapped in Windows 2000 / Source Engine aesthetics. Supabase backend, moderation on the site.",
      features: ["Dossiers, articles, profiles", "Comments with GIFs", "Machine translation EN/ES", "Admin panel, no extra server"]
    },
    es: {
      tag: "Archivo de informes y expedientes",
      desc: "Expedientes de los universos Voices of the Void, Half-Life, Lethal Company y STALKER con estética Windows 2000 / Source Engine. Backend en Supabase y moderación en el sitio.",
      features: ["Expedientes, artículos y perfiles", "Comentarios con GIFs", "Traducción EN/ES", "Panel de admin sin servidor aparte"]
    }
  },
  {
    slug: "signal",
    name: "SIGNAL // RECEIVER",
    kind: "site",
    year: "2026",
    status: "wip",
    thumb: "assets/thumbs/signal.jpg",
    href: "https://demorix777.github.io/signal-receiver/",
    stack: ["HTML/CSS/JS", "WebAudio", "Node relay", "Source-стиль"],
    ru: {
      tag: "ARG-приёмник в стиле Source Engine",
      desc: "Сайт-приёмник: заставка в духе Source, четыре диапазона частот, камеры, каталог существ и пульт оператора. Часть разделов ещё на переделке.",
      features: ["FM / OOB / SW / 0.00 диапазоны", "Камеры и VHS-помехи", "Прогресс открывает частоты", "Живой звук через relay"]
    },
    en: {
      tag: "An ARG receiver in Source Engine style",
      desc: "A receiver site: Source-style boot sequence, four frequency bands, cameras, a creature catalogue and an operator console. Some sections are still being rebuilt.",
      features: ["FM / OOB / SW / 0.00 bands", "Cameras and VHS noise", "Progress unlocks frequencies", "Live audio via relay"]
    },
    es: {
      tag: "Receptor ARG estilo Source Engine",
      desc: "Un sitio receptor: arranque estilo Source, cuatro bandas de frecuencia, cámaras, catálogo de criaturas y consola del operador. Algunas secciones siguen en obras.",
      features: ["Bandas FM / OOB / SW / 0.00", "Cámaras y ruido VHS", "El progreso abre frecuencias", "Audio en vivo por relay"]
    }
  },
  {
    slug: "age-of-ai",
    name: "AGE OF AI: 2026",
    kind: "game",
    year: "2026",
    status: "live",
    thumb: "assets/thumbs/age-of-ai.jpg",
    href: "https://demorix777.github.io/age-of-ai/",
    stack: ["HTML/JS", "Leaflet", "World Bank data", "Esri tiles"],
    ru: {
      tag: "Глобальная стратегия на настоящей карте",
      desc: "235 стран с реальной экономикой и армиями, живая карта (улицы, рельеф, спутник) и ИИ-державы, которые сами решают, с кем воевать.",
      features: ["Реальные данные Всемирного банка", "4 режима карты", "ИИ-дипломатия и войны", "Сборка для Windows в комплекте"]
    },
    en: {
      tag: "Global strategy on a real world map",
      desc: "235 countries with real economies and armies, a live map (streets, terrain, satellite) and AI powers that pick their own wars.",
      features: ["Real World Bank data", "Four map modes", "AI diplomacy and wars", "Windows build included"]
    },
    es: {
      tag: "Estrategia global en el mapa real",
      desc: "235 países con economía y ejércitos reales, mapa en vivo (calles, relieve, satélite) y potencias IA que eligen sus propias guerras.",
      features: ["Datos reales del Banco Mundial", "Cuatro modos de mapa", "Diplomacia y guerras por IA", "Incluye build para Windows"]
    }
  },
  {
    slug: "faceit",
    name: "ROAD TO 10",
    kind: "site",
    year: "2026",
    status: "live",
    thumb: "assets/thumbs/faceit.jpg",
    href: "https://demorix777.github.io/faceit-journey/",
    stack: ["JS", "SVG-графики", "FACEIT Data API v4", "Node"],
    ru: {
      tag: "Трекер пути до 10 LVL FACEIT",
      desc: "Дашборд от 3 до 10 уровня CS2: график Эло по матчам, K/D, ADR, винрейт, «аура» сезона, ИИ-разбор демок и архив хайлайтов со скрытой админкой.",
      features: ["Живой график Эло", "История матчей с FACEIT API", "ИИ-разбор демок", "Скрытая админка"]
    },
    en: {
      tag: "A tracker for the road to FACEIT 10",
      desc: "A CS2 dashboard from level 3 to 10: Elo chart per match, K/D, ADR, winrate, season 'aura', AI demo breakdown and a highlight archive with a hidden admin panel.",
      features: ["Live Elo chart", "Match history via FACEIT API", "AI demo analysis", "Hidden admin panel"]
    },
    es: {
      tag: "Rastreador del camino a FACEIT 10",
      desc: "Panel de CS2 del nivel 3 al 10: gráfico de Elo por partida, K/D, ADR, winrate, 'aura' de temporada, análisis de demos con IA y archivo de highlights.",
      features: ["Gráfico de Elo en vivo", "Historial vía FACEIT API", "Análisis de demos con IA", "Panel de admin oculto"]
    }
  },
  {
    slug: "grind",
    name: "DEMORIX // GRIND",
    kind: "site",
    year: "2026",
    status: "live",
    thumb: "assets/thumbs/grind.jpg",
    href: "https://demorix777.github.io/demorix-grind/",
    stack: ["JS", "Steam Web API", "psnprofiles", "GitHub Actions"],
    ru: {
      tag: "Вся библиотека Steam и PSN в одной ленте",
      desc: "190 игр в Steam и 96 на PlayStation: платины, прогресс по ачивкам, трофейные редкости и блок «сейчас играю». Данные собираются раз в сутки.",
      features: ["Платины и трофеи", "Прогресс по ачивкам", "Фильтры и кладбище", "Автообновление данных"]
    },
    en: {
      tag: "Whole Steam and PSN library in one feed",
      desc: "190 Steam games and 96 PlayStation ones: platinums, achievement progress, trophy rarity and a 'now playing' block. Data refreshes daily.",
      features: ["Platinums and trophies", "Achievement progress", "Filters and graveyard", "Automatic data refresh"]
    },
    es: {
      tag: "Toda tu biblioteca de Steam y PSN",
      desc: "190 juegos de Steam y 96 de PlayStation: platinos, progreso de logros, rareza de trofeos y bloque 'jugando ahora'. Datos diarios.",
      features: ["Platinos y trofeos", "Progreso de logros", "Filtros y cementerio", "Datos automáticos"]
    }
  },
  {
    slug: "completionist",
    name: "COMPLETIONIST",
    kind: "site",
    year: "2026",
    status: "live",
    thumb: "assets/thumbs/completionist.jpg",
    href: "https://demorix777.github.io/completionist-site/",
    stack: ["HTML/CSS/JS", "Cloudflare Worker", "D1", "Steam OpenID"],
    ru: {
      tag: "Сайт трекера достижений Steam",
      desc: "Лендинг приложения: описание, скачивание последнего релиза, вход через Steam, профиль и мировой лидерборд по «выбитости» библиотеки.",
      features: ["Вход через Steam OpenID", "Мировой лидерборд", "Кнопка скачивания релиза", "Работает и без бэкенда"]
    },
    en: {
      tag: "Landing site for the achievement tracker",
      desc: "App landing: what it does, latest release download, Steam sign-in, profile and a global leaderboard of library completion.",
      features: ["Steam OpenID sign-in", "Global leaderboard", "Release download button", "Works without a backend"]
    },
    es: {
      tag: "Sitio del rastreador de logros",
      desc: "Landing de la app: qué hace, descarga del último release, acceso con Steam, perfil y clasificación mundial.",
      features: ["Acceso con Steam OpenID", "Clasificación mundial", "Descarga del release", "Funciona sin backend"]
    }
  },
  {
    slug: "demolixion",
    name: "Demolixion",
    kind: "app",
    year: "2026",
    status: "local",
    thumb: "assets/thumbs/demolixion.jpg",
    href: "",
    stack: ["Python", "PyQt5", "Windows", "Mono runtime"],
    ru: {
      tag: "Трейнер для PEAK в стиле WeMod",
      desc: "Мод-меню для кооперативной PEAK: стамина, прыжки, неуязвимость и прочее — по договорённости с друзьями. Смещения полей ищутся в рантайме по именам, без хардкода.",
      features: ["Тёмная тема WeMod", "Категории, тумблеры, слайдеры", "Автопоиск смещений в памяти", "Сборка exe + установщик"]
    },
    en: {
      tag: "A WeMod-style trainer for PEAK",
      desc: "A mod menu for co-op PEAK: stamina, jumps, invincibility and more — with friends who agreed to it. Field offsets are discovered at runtime by name, nothing hardcoded.",
      features: ["Dark WeMod theme", "Categories, toggles, sliders", "Runtime offset discovery", "exe build and installer"]
    },
    es: {
      tag: "Entrenador estilo WeMod para PEAK",
      desc: "Menú de mods para PEAK cooperativo: estamina, saltos, invencibilidad y más, siempre con amigos de acuerdo. Los offsets se buscan en runtime por nombre.",
      features: ["Tema oscuro WeMod", "Categorías y deslizadores", "Offsets en runtime", "exe e instalador"]
    }
  },
  {
    slug: "completionist-app",
    name: "COMPLETIONIST Desktop",
    kind: "app",
    year: "2026",
    status: "wip",
    thumb: "assets/thumbs/completionist-app.jpg",
    href: "",
    stack: ["Python", "pywebview", "SQLite", "Steam Web API"],
    ru: {
      tag: "Локальный трекер сложности платины",
      desc: "Программа читает библиотеку Steam, раскладывает ачивки по редкости и считает рейтинг «душности» добивания до 100%. Есть фильтры, рулетка и ИИ-штурман по гайдам.",
      features: ["Градация ачивок по редкости", "Рейтинг «душности» 100%", "Рулетка «что добить»", "Данные только локально"]
    },
    en: {
      tag: "A local difficulty tracker for 100% runs",
      desc: "Reads your Steam library, grades achievements by rarity and scores how tedious each 100% would be. Filters, a roulette and an AI guide navigator included.",
      features: ["Achievements graded by rarity", "Tedium score for 100%", "'What to finish' roulette", "Everything stays local"]
    },
    es: {
      tag: "Rastreador local de dificultad de 100%",
      desc: "Lee tu biblioteca de Steam, clasifica logros por rareza y calcula lo pesado que sería el 100%. Incluye filtros, ruleta y copiloto de guías con IA.",
      features: ["Logros por rareza", "Puntuación de tedio", "Ruleta de qué terminar", "Todo en local"]
    }
  },
  {
    slug: "demolink",
    name: "demolink",
    kind: "app",
    year: "2026",
    status: "wip",
    thumb: "assets/thumbs/demolink.jpg",
    href: "",
    stack: ["Python", "PyQt5", "aiortc / WebRTC", "Windows"],
    ru: {
      tag: "Экран, курсор и голос другу по P2P",
      desc: "Лёгкое приложение для Windows: трансляция экрана и системного звука, второй курсор поверх всех окон, указка, голосовой чат и управление — только по явному согласию владельца.",
      features: ["P2P без белого IP", "Второй курсор и указка", "Управление по согласию", "Автообновление"]
    },
    en: {
      tag: "Screen, cursor and voice to a friend over P2P",
      desc: "A small Windows app: share screen and system audio, draw a second cursor on top of every window, point at things, talk, and hand over control only when the owner agrees.",
      features: ["P2P, no static IP needed", "Second cursor and pointer", "Control only by consent", "Auto-update"]
    },
    es: {
      tag: "Pantalla, cursor y voz por P2P",
      desc: "App ligera para Windows: comparte pantalla y audio del sistema, dibuja un segundo cursor sobre todas las ventanas, señala, habla y cede el control solo con permiso.",
      features: ["P2P sin IP fija", "Segundo cursor y puntero", "Control con consentimiento", "Autoactualización"]
    }
  },
  {
    slug: "lambdanet",
    name: "LambdaNet",
    kind: "app",
    year: "2026",
    status: "wip",
    thumb: "assets/thumbs/lambdanet.jpg",
    href: "",
    stack: ["Node.js", "SQLite", "scrypt", "ffprobe"],
    ru: {
      tag: "Своя интернет-радиостанция",
      desc: "Локальный прототип платформы интернет-радио: регистрация, своя станция с частотой на шкале, загрузка треков, плейлисты и живой микрофон из браузера.",
      features: ["Станция с частотой 87–108", "Плейлисты и метаданные", "Живой микрофон", "Пароли только хешем"]
    },
    en: {
      tag: "Your own internet radio station",
      desc: "A local prototype of an internet radio platform: sign up, get a station with a dial frequency, upload tracks, build playlists and go live from the browser.",
      features: ["Station with 87–108 dial", "Playlists and metadata", "Live microphone", "Passwords stored as hashes"]
    },
    es: {
      tag: "Tu propia emisora de radio",
      desc: "Prototipo local de plataforma de radio por internet: registro, emisora con frecuencia en el dial, subida de temas, listas y micrófono en vivo desde el navegador.",
      features: ["Emisora en el dial 87–108", "Listas y metadatos", "Micrófono en vivo", "Contraseñas con hash"]
    }
  },
  {
    slug: "mobtalk",
    name: "MobTalk",
    kind: "mod",
    year: "2026",
    status: "wip",
    thumb: "assets/thumbs/mobtalk.jpg",
    href: "",
    stack: ["Java 25", "Fabric 26.x", "DeepSeek", "Vosk"],
    ru: {
      tag: "ИИ-диалоги с мобами в Minecraft",
      desc: "Fabric-мод, который даёт каждому мобу характер, память и голос: диалоги идут через DeepSeek, речь распознаётся Vosk. Мобы помнят, что ты им сделал.",
      features: ["Характер и память у каждого моба", "Диалоги через DeepSeek", "Распознавание речи (Vosk)", "Работает офлайн-сервером"]
    },
    en: {
      tag: "AI conversations with Minecraft mobs",
      desc: "A Fabric mod giving every mob a personality, memory and a voice: dialogue runs through DeepSeek, speech recognition through Vosk. Mobs remember what you did to them.",
      features: ["Per-mob personality and memory", "Dialogue via DeepSeek", "Speech recognition (Vosk)", "Runs on a local server"]
    },
    es: {
      tag: "Diálogos con IA para los mobs",
      desc: "Mod de Fabric que da a cada mob personalidad, memoria y voz: el diálogo pasa por DeepSeek y la voz por Vosk. Los mobs recuerdan lo que les hiciste.",
      features: ["Personalidad y memoria por mob", "Diálogo con DeepSeek", "Reconocimiento de voz (Vosk)", "Funciona en servidor local"]
    }
  },
  {
    slug: "friendinvite",
    name: "FriendInvite P2P",
    kind: "mod",
    year: "2026",
    status: "wip",
    thumb: "assets/thumbs/friendinvite.jpg",
    href: "",
    stack: ["Java", "Fabric 26.2", "P2P"],
    ru: {
      tag: "Друзья на сервер без белого IP",
      desc: "Мод-приглашение: друг заходит в твой мир по ссылке, хосту не нужен проброс портов. Есть пиратская сборка отдельным вариантом.",
      features: ["Вход по ссылке-приглашению", "Без проброса портов", "Сборки под лицензию и пиратку", "Версии 26.2 Fabric"]
    },
    en: {
      tag: "Friends join your world without a static IP",
      desc: "An invite mod: a friend joins your world from a link and the host needs no port forwarding. Separate build for cracked clients.",
      features: ["Join via invite link", "No port forwarding", "Licensed and cracked builds", "Fabric 26.2"]
    },
    es: {
      tag: "Amigos en tu mundo sin IP fija",
      desc: "Mod de invitación: un amigo entra a tu mundo con un enlace, sin abrir puertos. Hay build aparte para clientes no oficiales.",
      features: ["Entrada por enlace", "Sin abrir puertos", "Builds oficial y alternativa", "Fabric 26.2"]
    }
  },
  {
    slug: "minecraft-suite",
    name: "Minecraft: сборник модов",
    kind: "mod",
    year: "2026",
    status: "wip",
    thumb: "assets/thumbs/minecraft-suite.jpg",
    href: "",
    stack: ["Java", "Fabric 26.1–26.3", "Gradle"],
    ru: {
      tag: "AirRaid, CountryCraft, Ecosystem и другие",
      desc: "Пачка собственных Fabric-модов: авианалёты и бомбоубежища, страны и гражданство, экосистема с миграциями, Truman Society, Chunk by Chunk, HMI.",
      features: ["AirRaid — налёты и укрытия", "CountryCraft — страны", "Ecosystem — миграции животных", "Truman Society — симуляция"]
    },
    en: {
      tag: "AirRaid, CountryCraft, Ecosystem and more",
      desc: "A set of Fabric mods: air raids and shelters, countries and citizenship, an ecosystem with migrations, Truman Society, Chunk by Chunk, HMI.",
      features: ["AirRaid — raids and shelters", "CountryCraft — nations", "Ecosystem — migrations", "Truman Society — simulation"]
    },
    es: {
      tag: "AirRaid, CountryCraft, Ecosystem y más",
      desc: "Colección de mods Fabric: ataques aéreos y refugios, países y ciudadanía, ecosistema con migraciones, Truman Society, Chunk by Chunk, HMI.",
      features: ["AirRaid — ataques y refugios", "CountryCraft — países", "Ecosystem — migraciones", "Truman Society — simulación"]
    }
  },
  {
    slug: "minecraft-plugins",
    name: "Spigot-плагины",
    kind: "mod",
    year: "2025",
    status: "local",
    thumb: "assets/thumbs/minecraft-plugins.jpg",
    href: "",
    stack: ["Java", "Spigot", "Skript", "Telegram Bot API"],
    ru: {
      tag: "PremiumGuard, FastLogIpRU, Telegram-вайтлист",
      desc: "Плагины для своего сервера: проверка лицензии, быстрый вход по IP, вайтлист через Telegram-бота и набор Skript-скриптов для ивентов.",
      features: ["PremiumGuard — лицензии", "FastLogIpRU — вход по IP", "Вайтлист через Telegram", "Skript-ивенты"]
    },
    en: {
      tag: "PremiumGuard, FastLogIpRU, Telegram whitelist",
      desc: "Plugins for a private server: account checks, quick IP login, a whitelist driven by a Telegram bot and a set of Skript event scripts.",
      features: ["PremiumGuard — account checks", "FastLogIpRU — IP login", "Whitelist via Telegram", "Skript events"]
    },
    es: {
      tag: "PremiumGuard, FastLogIpRU, whitelist de Telegram",
      desc: "Plugins para un servidor propio: verificación de cuentas, acceso rápido por IP, whitelist con bot de Telegram y scripts de Skript.",
      features: ["PremiumGuard — cuentas", "FastLogIpRU — acceso por IP", "Whitelist por Telegram", "Eventos en Skript"]
    }
  },
  {
    slug: "backrooms-pack",
    name: "Backrooms 26.2",
    kind: "mod",
    year: "2026",
    status: "local",
    thumb: "assets/thumbs/backrooms-pack.jpg",
    href: "",
    stack: ["Ресурспак", "Minecraft 26.2", "JSON"],
    ru: {
      tag: "Лиминальный ресурспак",
      desc: "Текстуры и звуки в эстетике Backrooms для Minecraft 26.2: жёлтые коридоры, гул ламп, шум плёнки. Ставится одним архивом.",
      features: ["Свои текстуры блоков", "Звуки ламп и гул", "Шум VHS-плёнки", "Minecraft 26.2"]
    },
    en: {
      tag: "A liminal resource pack",
      desc: "Backrooms-flavoured textures and sounds for Minecraft 26.2: yellow corridors, humming lamps, tape hiss. Drop-in archive.",
      features: ["Custom block textures", "Humming lamp sounds", "VHS tape noise", "Minecraft 26.2"]
    },
    es: {
      tag: "Paquete de recursos liminal",
      desc: "Texturas y sonidos estilo Backrooms para Minecraft 26.2: pasillos amarillos, zumbido de lámparas, ruido de cinta. Un solo archivo.",
      features: ["Texturas propias", "Sonido de lámparas", "Ruido VHS", "Minecraft 26.2"]
    }
  },
  {
    slug: "gmod-swep",
    name: "Russian Roulette SWEP",
    kind: "mod",
    year: "2025",
    status: "local",
    thumb: "assets/thumbs/gmod-swep.jpg",
    href: "",
    stack: ["Lua", "Garry's Mod", "LuaJIT"],
    ru: {
      tag: "Русская рулетка для Garry's Mod",
      desc: "Оружие-аддон: револьвер с одним патроном, анимации, звуки и режим, где NPC стреляют сами. Собирается в .gma одной командой.",
      features: ["Своя модель и звук", "Режим NPC-автострельбы", "Настройки шанса", "Совместимо с Sandbox"]
    },
    en: {
      tag: "Russian roulette for Garry's Mod",
      desc: "A weapon addon: one bullet in the cylinder, custom animations, sounds and a mode where NPCs pull the trigger themselves. Packs into .gma in one command.",
      features: ["Custom model and sound", "NPC auto-fire mode", "Chance settings", "Sandbox compatible"]
    },
    es: {
      tag: "Ruleta rusa para Garry's Mod",
      desc: "Addon de arma: un cartucho en el tambor, animaciones y sonidos propios y un modo donde los NPC disparan solos. Se empaqueta en .gma.",
      features: ["Modelo y sonido propios", "Modo NPC automático", "Ajustes de probabilidad", "Compatible con Sandbox"]
    }
  },
  {
    slug: "gmod-signal",
    name: "SIGNAL // GMod",
    kind: "mod",
    year: "2025",
    status: "local",
    thumb: "assets/thumbs/gmod-signal.jpg",
    href: "",
    stack: ["Lua", "Garry's Mod", "Networking"],
    ru: {
      tag: "Камеры, частоты и крипи-события",
      desc: "Аддон для Garry's Mod: камеры наблюдения на любой карте, приёмник с частотами, события в духе крипипасты и рация. Без внешних сервисов.",
      features: ["Камеры на любой карте", "Приёмник с частотами", "Рация между игроками", "Версии 0.3 – 0.9"]
    },
    en: {
      tag: "Cameras, frequencies and creepy events",
      desc: "A Garry's Mod addon: surveillance cameras on any map, a frequency receiver, creepypasta events and a radio. No external services.",
      features: ["Cameras on any map", "Frequency receiver", "Player radio", "Versions 0.3 – 0.9"]
    },
    es: {
      tag: "Cámaras, frecuencias y eventos creepy",
      desc: "Addon de Garry's Mod: cámaras en cualquier mapa, receptor de frecuencias, eventos creepypasta y radio. Sin servicios externos.",
      features: ["Cámaras en cualquier mapa", "Receptor de frecuencias", "Radio entre jugadores", "Versiones 0.3 – 0.9"]
    }
  },
  {
    slug: "roblox",
    name: "Roblox / Luau",
    kind: "mod",
    year: "2025",
    status: "local",
    thumb: "assets/thumbs/roblox.jpg",
    href: "",
    stack: ["Luau", "Roblox Studio", "Rojo"],
    ru: {
      tag: "Скрипты и модули для Roblox Studio",
      desc: "Рабочая папка под Roblox: серверные скрипты, общие модули и структура, синхронизируемая с Studio через Rojo.",
      features: ["Структура под Rojo", "Server / Client разделение", "Модули в ReplicatedStorage", "Конфиги отдельно"]
    },
    en: {
      tag: "Scripts and modules for Roblox Studio",
      desc: "A Roblox workspace: server scripts, shared modules and a layout that syncs into Studio through Rojo.",
      features: ["Rojo-ready layout", "Server / client split", "Modules in ReplicatedStorage", "Configs kept apart"]
    },
    es: {
      tag: "Scripts y módulos para Roblox Studio",
      desc: "Carpeta de trabajo de Roblox: scripts de servidor, módulos compartidos y estructura sincronizada con Studio vía Rojo.",
      features: ["Estructura para Rojo", "Servidor / cliente", "Módulos compartidos", "Configs aparte"]
    }
  }
];

/* Готовые сборки: прямые ссылки на файлы в Releases репозитория demorix-hub */
const RELEASE = "https://github.com/Demorix777/demorix-hub/releases/download/v1.0/";

const DOWNLOADS = {
  demolixion: { url: RELEASE + "Demolixion-0.1-win64.exe", size: "39 МБ", os: "Windows x64" },
  demolink: { url: RELEASE + "demolink-0.2.0-setup.exe", size: "153 МБ", os: "Windows x64" },
  "age-of-ai": { url: RELEASE + "AgeOfAI2026-Setup.exe", size: "36 МБ", os: "Windows x64" },
  lambdanet: { url: RELEASE + "lambdanet-source.zip", size: "0,5 МБ", os: "Node.js 18+" },
  mobtalk: { url: RELEASE + "mobtalk-26.1.2-1.0.6.jar", size: "25 МБ", os: "Fabric 26.1.2" },
  "backrooms-pack": { url: RELEASE + "backrooms-26.2-resourcepack.zip", size: "1,2 МБ", os: "Minecraft 26.2" },
  "gmod-signal": { url: RELEASE + "gmod-signal-receiver-0.9.2.zip", size: "0,6 МБ", os: "Garry's Mod" },
  "gmod-swep": { url: RELEASE + "gmod-weapon-scanner.zip", size: "5 КБ", os: "Garry's Mod" },
  "completionist-app": { url: "https://github.com/Demorix777/completionist-releases/releases/latest/download/COMPLETIONIST-0.5.3-setup.exe", size: "25 МБ", os: "Windows" }
};

const KIND_LABEL = {
  game: { ru: "игра", en: "game", es: "juego" },
  site: { ru: "сайт", en: "site", es: "sitio" },
  app:  { ru: "приложение", en: "app", es: "app" },
  mod:  { ru: "мод", en: "mod", es: "mod" }
};

const STATUS_LABEL = {
  live:  { ru: "работает", en: "live", es: "en vivo" },
  wip:   { ru: "в работе", en: "in progress", es: "en obras" },
  local: { ru: "локально", en: "local", es: "local" }
};
