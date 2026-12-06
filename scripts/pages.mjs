// Генерує HTML-сторінки з одного шаблону (єдина шапка/навігація/метадані).
import { writeFileSync } from "node:fs";

const NAV = [["index", "Головна", "index.html"], ["daily", "Челендж", "daily.html"], ["random", "Рандомайзер", "random.html"], ["tasks", "Завдання", "tasks.html"], ["study", "Вивчення", "study.html"], ["duel", "Дует", "multiplayer.html"], ["board", "Рейтинг", "leaderboard.html"]];
const pages = [
  { file: "index.html", nav: "index", bundle: "main", cls: "page-home", title: "АйТест — тести з веб-розробки", desc: "Тести з HTML, CSS, JavaScript, TypeScript, Python, Git, SQL та алгоритмів: челендж дня, картки, дует, рейтинг і статистика.", main: "home" },
  { file: "quiz_page.html", nav: "", bundle: "quizPage", cls: "page-quiz", title: "Тест — АйТест", desc: "Проходження тесту.", main: "quiz-page" },
  { file: "result.html", nav: "", bundle: "resultPage", cls: "page-result", title: "Результат — АйТест", desc: "Результат і розбір помилок.", main: "result-page" },
  { file: "daily.html", nav: "daily", bundle: "dailyPage", cls: "page-daily", title: "Челендж дня — АйТест", desc: "Щоденний челендж із п'яти питань.", main: "page" },
  { file: "study.html", nav: "study", bundle: "studyPage", cls: "page-study", title: "Вивчення — АйТест", desc: "Довідник питань, пошук і картки.", main: "page" },
  { file: "multiplayer.html", nav: "duel", bundle: "multiplayerPage", cls: "page-duel", title: "Дует — АйТест", desc: "Гра вдвох на одному пристрої.", main: "page" },
  { file: "leaderboard.html", nav: "board", bundle: "leaderboardPage", cls: "page-board", title: "Рейтинг — АйТест", desc: "Рейтинг гравців за XP.", main: "page" },
  { file: "random.html", nav: "random", bundle: "randomPage", cls: "page-random", title: "Рандомайзер — АйТест", desc: "Випадкові питання та випадковий тест із вибраних тем.", main: "page" },
  { file: "tasks.html", nav: "tasks", bundle: "tasksPage", cls: "page-tasks", title: "Завдання — АйТест", desc: "Завдання від викладача.", main: "page" },
  { file: "teacher.html", nav: "teacher", bundle: "teacherPage", cls: "page-teacher", title: "Кабінет викладача — АйТест", desc: "Учні, завдання, перевірка й аналітика.", main: "page" },
  { file: "login.html", nav: "", bundle: "loginPage", cls: "page-login", title: "Профіль — АйТест", desc: "Вхід і реєстрація.", main: "page" },
  { file: "profile.html", nav: "profile", bundle: "profilePage", cls: "page-profile", title: "Кабінет — АйТест", desc: "Профіль, статистика та досягнення.", main: "page" },
];

const SUN = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`;
const MOON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/></svg>`;

for (const p of pages) {
  const body = p.main === "home" ? `<main id="main" class="container home" tabindex="-1">
    <section class="hero">
      <h1 class="hero__title">Вітаємо!<br>Ти на <span>АйТесті</span></h1>
      <p class="hero__hint">Просто тицяй на тему →</p>
      <div id="resume"></div>
      <div id="settings"></div>
      <div id="modes"></div>
    </section>
    <section class="topics" aria-labelledby="topicsTitle">
      <h2 class="section-title" id="topicsTitle">Теми</h2>
      <div id="topics" aria-live="polite"><p class="muted">Завантажуємо питання…</p></div>
    </section>
    <section class="stats" id="stats" aria-labelledby="statsTitle" hidden></section>
  </main>` : `<main id="main" class="container ${p.main}" tabindex="-1">
    <div id="app"><p class="muted">Завантажуємо…</p></div>
  </main>`;
  const nav = p.cls === "page-quiz" ? "" : `<nav class="main-nav" aria-label="Основна навігація"><div class="container"><ul>${NAV.map(([k, t, href]) => `<li><a href="./${href}" data-page="${k}">${t}</a></li>`).join("")}</ul></div></nav>`;
  writeFileSync(p.file, `<!DOCTYPE html>
<html lang="uk" data-theme="light" data-accent="violet">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${p.title}</title>
  <meta name="description" content="${p.desc}">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#5b21d6">
  <meta property="og:title" content="${p.title}">
  <meta property="og:type" content="website">
  <meta property="og:description" content="${p.desc}">
  <meta property="og:image" content="./assets/images/ogp-title.webp">
  <link rel="icon" type="image/svg+xml" href="./assets/images/favicon.svg">
  <link rel="manifest" href="./manifest.json">
  <script src="./js/theme-init.js"></script>
  <link rel="stylesheet" href="./css/fonts.css">
  <link rel="stylesheet" href="./css/reset.css">
  <link rel="stylesheet" href="./css/style.css">
  <link rel="stylesheet" href="./css/print.css" media="print">
</head>
<body class="${p.cls}" data-nav="${p.nav}">
  <a class="skip" href="#main">Перейти до змісту</a>
  <header class="site-header">
    <div class="container site-header__inner">
      <a class="brand" href="./index.html" aria-label="АйТест — на головну">
        <span class="brand__mark" aria-hidden="true">&lt;/&gt;</span>
        <span class="brand__name">АйТест</span>
      </a>
      <div class="site-header__slot" id="headerSlot"></div>
      <div class="theme">
        ${SUN}
        <button class="theme-switch" id="themeToggle" type="button" role="switch" aria-checked="false" aria-label="Темна тема"><span class="theme-switch__knob"></span></button>
        ${MOON}
      </div>
    </div>
  </header>
  ${nav}
  ${body}
  <noscript><p class="noscript">Для роботи тестів потрібен увімкнений JavaScript.</p></noscript>
  <script src="./js/questions-data.js"></script>
  <script src="./dist/${p.bundle}.js" defer></script>
</body>
</html>
`);
}
console.log(`Згенеровано ${pages.length} сторінок`);
