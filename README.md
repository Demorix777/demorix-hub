# DEMORIX // PROJECTS

Каталог всех проектов в стиле neal.fun: сетка карточек, клик — и проект открывается.
Статика без сборки, живёт на GitHub Pages.

## Что внутри

    index.html            каталог: карточки, поиск, фильтры, RU/EN/ES
    project.html?p=slug   страница проекта (описание, фичи, стек, ссылки)
    js/projects.js        данные всех проектов (единственное место для правок)
    js/site.js            рендер, фильтры, поиск, язык
    js/project.js         рендер страницы проекта
    js/hub-back.js        плашка «← каталог» внутри скопированных проектов
    css/style.css         тёмная лиминальная тема
    tools/gen_thumbs.py   генератор превью 960x540 (скриншоты + плитки)
    projects/<slug>/      копии браузерных проектов (работают с этого же домена)
    assets/thumbs/        превью карточек

## Добавить проект

1. Открыть `js/projects.js`, добавить объект в `PROJECTS`:
   `slug`, `name`, `kind` (game|site|app|mod), `year`, `status` (live|wip|local),
   `thumb`, `href` (путь к проекту или пустая строка = страница-описание),
   `stack` и тексты `ru` / `en` / `es` (`tag`, `desc`, `features`).
2. Положить превью 960x540 в `assets/thumbs/<slug>.jpg`.
3. Если проект браузерный — скопировать его файлы в `projects/<slug>/`.

## Локальный просмотр

    python -m http.server 8099

Открывать `http://localhost:8099/` (не через file://), иначе относительные пути
проектов и `fetch` данных не отработают.

## Превью

`python tools/gen_thumbs.py` — берёт `raw-*.png` из `assets/thumbs`,
делает cover/contain-кропы и генерирует плитки для модов.

## Публикация

GitHub Pages, ветка `main`, корень репозитория:
https://demorix777.github.io/demorix-hub/
