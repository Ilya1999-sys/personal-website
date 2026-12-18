import { categories as staticCategories, links, programs } from "./data.js?v=20261218-hh";
import { caseDetailPage, enableImageViewer } from "./case-pages.js?v=20261218-editor-title-2";
import { caseHrefFor } from "./case-detail-data.js";

const editorPortfolio = document.body.dataset.portfolio === "editor";
const portfolioPath = editorPortfolio ? "/editor" : "";
const catalogQuery = editorPortfolio ? "?portfolio=editor" : "";

async function loadCases() {
  const apiResponse = await fetch("/api/cases" + catalogQuery).catch(() => null);
  if (apiResponse?.ok) return apiResponse.json();

  const staticResponse = await fetch(editorPortfolio ? "/content/editor-catalog.json" : "/content/case-preview.json");
  if (!staticResponse.ok) throw new Error(`Не удалось загрузить кейсы: ${staticResponse.status}`);
  const data = await staticResponse.json();
  const items = editorPortfolio ? data.cases : data;
  return items.map((item, index) => ({ id: `case-${String(index + 1).padStart(3, "0")}`, ...item }));
}

async function loadCategories() {
  const response = await fetch("/api/categories" + catalogQuery, { cache: "no-store" }).catch(() => null);
  if (response?.ok) return response.json();
  if (editorPortfolio) return (await (await fetch("/content/editor-catalog.json")).json()).categories;
  return staticCategories;
}

const [categories, cases] = await Promise.all([loadCategories(), loadCases()]);

const root = document.querySelector("#site");
const page = document.body.dataset.page || "home";
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

// Keep short Russian prepositions and conjunctions with the following word.
// This runs on rendered text nodes, so it also covers content added later by the page.
const shortFunctionWords = /(?<![\p{L}\p{N}_])(а|и|в|к|о|с|у|за|на|по|из|от|до|во|со|ко|об|без|для|над|под|при|про|через|перед|между|безо|из-за|из-под|но|не)(?:[ \t]+)/giu;
const excludedTypographyElements = "script, style, textarea, input, code, pre, kbd, samp, svg, [contenteditable='true'], .no-nbsp";

function fixWidowsInTextNode(node) {
  if (node.nodeType !== Node.TEXT_NODE || !node.nodeValue || node.parentElement?.closest(excludedTypographyElements)) return;
  const updated = node.nodeValue.replace(shortFunctionWords, "$1\u00a0");
  if (updated !== node.nodeValue) node.nodeValue = updated;
}

function fixWidowsInTree(rootNode) {
  if (rootNode.nodeType === Node.TEXT_NODE) {
    fixWidowsInTextNode(rootNode);
    return;
  }

  const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) fixWidowsInTextNode(walker.currentNode);
}

function header() {
  const casesCurrent = ["cases", "loginom-case", "event-case", "case-detail"].includes(page) ? ' aria-current="page"' : "";
  const contactsCurrent = page === "contacts" ? ' aria-current="page"' : "";
  return `<header class="site-nav${detailCase?.detail ? " site-nav--case" : ""}">
    <div class="nav-left">
      <a class="brand" href="${portfolioPath}/" aria-label="Илья Поликарпов">Илья П.</a>
      <nav class="nav-links" aria-label="Основная навигация">
        ${detailCase?.detail ? `<a class="nav-back" href="${portfolioPath}/cases/"><picture aria-hidden="true"><source media="(max-width: 767px)" srcset="/images/nav-back-mobile.svg"><img src="/images/nav-back-desktop.svg" alt=""></picture>Назад</a>` : ""}
        <a href="${portfolioPath}/cases/"${casesCurrent}>Кейсы</a>
        <a href="${portfolioPath}/contacts/"${contactsCurrent}>Контакты</a>
      </nav>
    </div>
    <div class="nav-actions">
      <a class="button button-secondary" href="${links.resume}" target="_blank" rel="noopener noreferrer">Смотреть резюме на hh</a>
      <a class="button button-primary" href="${links.telegram}" target="_blank" rel="noopener noreferrer">Написать в Telegram</a>
    </div>
  </header>`;
}

function caseImageSrc(image) {
  if (!image) return "";
  if (image.startsWith("r2:")) return `/media/${encodeURIComponent(image.slice(3))}`;
  return image.startsWith("/") || image.startsWith("https://") ? image : `/images/${image}`;
}

const designPath = "/images/portfolio-v2/";
const art = {
  "portrait": [
    "portrait-0.png",
    "portrait-0.png",
    "portrait-0.png",
    "portrait-3.png",
    "portrait-4.png"
  ],
  "wave": [
    "wave-0.svg",
    "wave-0.svg",
    "wave-2.svg",
    "wave-3.svg",
    "wave-4.svg"
  ],
  "badge1": [
    "badge1-0.svg",
    "badge1-0.svg",
    "badge1-2.svg",
    "badge1-3.svg",
    "badge1-3.svg"
  ],
  "badge2": [
    "badge2-0.svg",
    "badge2-1.svg",
    "badge2-2.svg",
    "badge2-3.svg",
    "badge2-3.svg"
  ],
  "about": [
    "about-0.png",
    "about-1.png",
    "about-2.png",
    "about-3.png",
    "about-4.png"
  ],
  "aboutwave": [
    "aboutwave-0.svg",
    "aboutwave-1.svg",
    "aboutwave-2.svg",
    "aboutwave-3.svg",
    "aboutwave-4.svg"
  ],
  "telegram": [
    "telegram-0.svg",
    "telegram-1.svg",
    "telegram-2.svg",
    "telegram-2.svg",
    "telegram-2.svg"
  ],
  "mail": [
    "mail-0.svg",
    "mail-1.svg",
    "mail-2.svg",
    "mail-2.svg",
    "mail-2.svg"
  ],
  "behance": [
    "behance-0.svg",
    "behance-1.svg",
    "behance-2.svg",
    "behance-2.svg",
    "behance-2.svg"
  ],
  "telegram-icon": [
    "telegram-icon-0.svg",
    "telegram-icon-0.svg",
    "telegram-icon-2.svg",
    "telegram-icon-2.svg",
    "telegram-icon-2.svg"
  ],
  "mail-icon": [
    "mail-icon-0.svg",
    "mail-icon-0.svg",
    "mail-icon-2.svg",
    "mail-icon-2.svg",
    "mail-icon-2.svg"
  ],
  "behance-icon": [
    "behance-icon-0.svg",
    "behance-icon-0.svg",
    "behance-icon-2.svg",
    "behance-icon-2.svg",
    "behance-icon-2.svg"
  ],
  "stepik": [
    "stepik-0.png",
    "stepik-1.png",
    "stepik-2.png",
    "stepik-3.png",
    "stepik-4.png"
  ],
  "football": [
    "football-0.png",
    "football-1.png",
    "football-2.png",
    "football-3.png",
    "football-4.png"
  ],
  "loginom": [
    "loginom-0.png",
    "loginom-1.png",
    "loginom-2.png"
  ],
  "cases-wave": [
    "cases-wave-0.svg",
    "cases-wave-1.svg",
    "cases-wave-2.svg",
    "cases-wave-3.svg",
    "cases-wave-4.svg"
  ],
  "contact": [
    "contact-0.png",
    "contact-1.png",
    "contact-2.png",
    "contact-3.png",
    "contact-4.png"
  ]
};
const projectDesign = {
  "loginom-features": [
    "ИИ-функционал для платформы Loginom",
    "Провёл 5 глубинных интервью, количественное и бенчмаркинговое исследование. Протестировал две версии прототипа и подготовил дизайн-макеты и техническую документацию. Итоговую реализацию завайбкодил для удобства разработчика.",
    "project-0-0.png"
  ],
  "stepik": [
    "Редизайн ЛК автора курсов на Stepik",
    "Провёл исследование среди конкурентов и пообщался с 7 создателями онлайн-курсов. Сделал 5 фичей, которые закрывают основные пользовательские задачи. Проверил на пользователях и презентовал решение команде Stepik.",
    "project-1-0.png"
  ],
  "football": [
    "AI-проект «Футбол для тебя»",
    "Сделал аналог киносервиса, только для любителей футбола. Выбираешь режим и сетка сама подстраивает под тебя матчи, футбольные события и факты. Помимо проекта забилдил лендинг с помощью вайбкодинга.",
    "project-2-0.png"
  ],
  "loginom-row-filter": [
    "Редизайн компонента для платформы Loginom",
    "Проанализировал обращения в техподдержку, пообщался с аналитиками и пользователями продукта. Подготовил прототипы для тестирования и обсуждения со стейкхолдерами. По итогу презентовал работающее решение и проконтролировал реализацию.",
    "project-3-0.png"
  ],
  "ozon-features": [
    "Запуск рекламной кампании продавца в Ozon",
    "Тестовое задание, где я провёл исследование, анализ личных кабинетов продавцов у конкурентов и сделал прототипы. По итогу предусмотрел весь путь пользователя от выбора товаров до запуска рекламной кампании.",
    "project-4-0.png"
  ],
  "event-visual": [
    "Визуал мероприятия Loginom Day",
    "Придумал масштабируемую концепцию, которую использовали уже 2 года. В рамках события делали лендинг, картинки для соцсетей, печатную продукцию (визитки, программа, баннеры)и рекламные креативы.",
    "project-5-0.png"
  ],
  "event-break-hiring-market": [
    "Мероприятие по разбору резюме и тестовых «Ломаем рынок найма»",
    "Придумал концепт события, чтобы поднять маркетинговую активность. Создал визуал, который масштабировал на лендинг, соцсети и рекламные креативы. В итоге привлекли более 20 человек на прямой эфир и разобрали 7 работ.",
    "project-6-0.png"
  ]
};
const breakpointWidths = [1920, 1140, 768, 450];

function picture(name, alt = "", className = "") {
  const sources = art[name];
  const variants = sources.slice(0, -1).map((src, index) =>
    `<source media="(min-width: ${breakpointWidths[index]}px)" srcset="${designPath + src}">`).join("");
  return `<picture class="${className}">${variants}<img src="${designPath + sources.at(-1)}" alt="${escapeHtml(alt)}"></picture>`;
}

const editorArt = "/images/editor/";

function editorFooter(contacts) {
  const linksList = [
    ["telegram", "Телеграм", "@ilya_uxui_design", links.telegram],
    ["vk", "ВКонтакте", "https://vk.ru/tsar_dino", "https://vk.ru/tsar_dino"],
    ["mail", "Почта", links.email, `mailto:${links.email}`],
  ];
  return `<footer class="portfolio-footer editor-footer"${contacts ? ' aria-label="Связаться"' : ""}>
    ${contacts ? "" : '<h2 class="section-title">Давайте обсудим работу и проекты</h2>'}
    <div class="portfolio-footer__links">${linksList.map(([key,label,value,url]) =>
      `<a class="editor-footer__card" href="${url}" ${key === "mail" ? "" : 'target="_blank" rel="noopener noreferrer"'} aria-label="${label} — ${value}">
        <img src="${editorArt + key}.svg" alt="" width="40" height="40">
        <span>${value}</span>
      </a>`).join("")}</div>
  </footer>`;
}

function footer(contacts = false) {
  if (editorPortfolio) return editorFooter(contacts);
  const details = [
    ["telegram", "Телеграм", "@ilya_uxui_design", links.telegram],
    ["mail", "Почта", links.email, `mailto:${links.email}`],
    ["behance", "Behance", "ilya-polikarpov", "https://www.behance.net/ilya-polikarpov"],
  ];
  return `<footer class="portfolio-footer"${contacts ? ' aria-label="Связаться"' : ""}>
    ${contacts ? "" : '<h2 class="section-title">Давайте обсудим работу и проекты</h2>'}
    <div class="portfolio-footer__links">${details.map(([key, label, value, href]) => `<a class="footer-shape footer-shape--${key}" href="${href}" ${key === "mail" ? "" : 'target="_blank" rel="noopener noreferrer"'} aria-label="${label} — ${value}">
      ${picture(key, "", "footer-shape__background")}
      ${picture(key + "-icon", "", "footer-shape__icon")}
      <span>${value}</span></a>`).join("")}</div>
  </footer>`;
}

const projectBadges = {
  "loginom-features": ["badge1", "Повысил количество заявок на покупку"],
  "loginom-row-filter": ["badge2", "В 3 раза уменьшил обращения в техподдержку"],
};

function projectImage(item) {
  const filename = !editorPortfolio && projectDesign[item.detail?.slug]?.[2];
  return filename ? designPath + filename : caseImageSrc(item.image);
}

function portfolioCaseHref(item) {
  if (!editorPortfolio) return caseHrefFor(item);
  return item.detail?.slug ? `/editor/cases/${item.detail.slug}/` : item.href || "";
}

function makeCaseCard(item, showBadges = true) {
  const [title, description] = (!editorPortfolio && projectDesign[item.detail?.slug]) || [item.title, item.description];
  const badge = !editorPortfolio && showBadges && projectBadges[item.detail?.slug];
  const href = portfolioCaseHref(item);
  const cardElement = href ? "a" : "article";
  return `<${cardElement} class="case-card"${href ? ` href="${escapeHtml(href)}"` : ""} data-category-ids="${escapeHtml(item.categories.join(" "))}">
    <picture class="project-image"><img src="${escapeHtml(projectImage(item))}" alt="" loading="lazy"></picture>
    <div class="case-card__body"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(description)}</p></div>
    ${badge ? `<span class="project-badge project-badge--${badge[0]}">${picture(badge[0])}<span>${badge[1]}</span></span>` : ""}
  </${cardElement}>`;
}

const staged = cases.filter(item => item.detail?.layout === "stages");
const projectOrder = Object.keys(projectDesign);
const catalog = editorPortfolio ? cases : [...projectOrder.map(slug => staged.find(item => item.detail.slug === slug)).filter(Boolean),
  ...staged.filter(item => !projectOrder.includes(item.detail.slug))];

const timeline = [
  ["Senior UX/UI дизайнер", "Loginom", "2023—2026"],
  ["UX/UI дизайнер", "Фриланс", "2020—н.в."],
  ["Курс «Next level concepts»", "wannabe", "2026", true],
  ["Курс «Продуктовый дизайнер»", "wannabe", "2025", true],
  ["Школа редакторов", "Бюро Горбунова", "2024", true],
  ["Комьюнити-менеджер", "Дизайнерс", "2023"],
  ["Курс «Дизайнер мобильных приложений»", "UPROCK", "2022", true],
  ["Маркетолог", "АртаДжим", "2021"],
  ["Курс «UX/UI дизайнер»", "UPROCK", "2020", true],
];

const editorTimeline = [
  ["Автор и редактор", "Tilda Education", "2025—н.в."],
  ["Основатель, редактор и маркетолог", "Фигма для редакторов", "2024—н.в."],
  ["Школа редакторов", "Бюро Горбунова", "2024", true],
  ["Комьюнити-менеджер", "Дизайнерс", "2023"],
  ["Маркетолог", "АртаДжим", "2021"],
];
const editorPrograms = ["Контент-стратегии", "Статьи", "Лендинги", "Соцсети", "email-рассылки", "Мероприятия", "Визуал", "Вайбкодинг", "ИИ-инструменты", "Figma", "Codex"];

const titlePortraitColumns = 8;
const titlePortraitRows = 2;

function homePage() {
  const featured = editorPortfolio ? catalog.filter(item => item.homePosition > 0).sort((a,b) => a.homePosition - b.homePosition) : catalog.filter(item => projectOrder.slice(0, 4).includes(item.detail.slug));
  const tools = (editorPortfolio ? editorPrograms : programs).map(name => `<span class="marquee-item">${escapeHtml(name)}<i aria-hidden="true"></i></span>`).join("");
  return `<main class="page-content home-content">
    <section class="design-cover home-cover">
      ${header()}
      <div class="design-cover__body">
        <div class="portrait-composition">
          ${picture("wave", "", "design-wave")}
          ${picture("portrait", "Илья Поликарпов")}
          <div class="portrait-topics">${(editorPortfolio ? ["Образование", "Фитнес", "Дизайн", "Спорт"] : ["Образование", "Аналитика", "Медиа", "Спорт"]).map(topic => `<span>${topic}</span>`).join("")}</div>
        </div>
        <div class="home-title">
          <div class="home-title__portraits" aria-hidden="true">
            ${Array.from({ length: titlePortraitColumns * titlePortraitRows }, () =>
              `<img class="home-title__portrait" src="${designPath + art.portrait.at(-1)}" width="120" height="110" alt="">`).join("")}
          </div>
          <h1>${editorPortfolio ? "Автор, редактор и контент-маркетолог" : "Senior UX/UI дизайнер B2B и B2C интерфейсов"}</h1>
        </div>
        <p>${editorPortfolio ? "Я специализируюсь на образовательном контенте в IT-сфере. Могу делать статьи, email-рассылки, лендинги, посты в соцсетях и другие форматы. С нуля продумываю стратегию продвижения, реализую её и отслеживаю результаты. А также оформляю весь необходимый визуал: от картинок до полноценных сайтов." : "Есть 3 года опыта работы над веб-приложением, где отвечал за весь дизайн-процесс в продуктовой команде с разработчиками, аналитиками, маркетингом и продажами. В течение 7 лет занимаюсь фриланс-проектами, где в основном беру заказы по UX/UI и маркетинговому дизайну в сфере образования. А также много реализованных проектов в сфере ИИ."}</p>
      </div>
    </section>
    <section class="design-section featured-section" aria-labelledby="featured-title">
      <h2 class="section-title" id="featured-title">Проекты, которыми я горжусь</h2>
      <div class="case-grid">${featured.map(item => makeCaseCard(item)).join("")}</div>
      <a class="button button-primary all-cases" href="${portfolioPath}/cases/">Смотреть все кейсы</a>
    </section>
    <section class="design-section" aria-labelledby="experience-title">
      <h2 class="section-title" id="experience-title">${editorPortfolio ? "5 лет в контент" : "6 лет в дизайне"}</h2>
      <ul class="experience-list">${(editorPortfolio ? editorTimeline : timeline).map(([title, place, year, course]) => `<li class="${course ? "experience-list__course" : ""}"><span>${title}</span><span>${place}</span><span>${year}</span></li>`).join("")}</ul>
    </section>
    <section class="design-section philosophy" aria-label="Немного обо мне">
      ${picture("about", "Илья Поликарпов", "philosophy__portrait")}
      <p>Мне нравится делать проекты с нуля, разбирать задачи на части и делать результат, который вдохновляет. Так я создал пет-проект по обучению редакторов, который сейчас превратился в целое комьюнити: сайт, телеграм-канал (более 1,5 тыс. подписчиков), курсы и подкасты.</p>
      <div class="philosophy__ticker">
        ${editorPortfolio ? "" : picture("aboutwave", "", "design-wave")}
        <div class="program-marquee" aria-label="Инструменты и программы"><div class="marquee-track"><div class="marquee-group">${tools}</div><div class="marquee-group" aria-hidden="true">${tools}</div></div></div>
      </div>
    </section>
    ${footer()}
  </main>`;
}

function casesPage() {
  const labels = { uxui: "UX/UI и продуктовые", ai: "AI-проекты" };
  return `<main class="page-content cases-content">
    <section class="design-cover cases-cover">
      ${header()}
      ${picture("cases-wave", "", "design-wave")}
      <div class="design-cover__body">
        <div class="case-collage" aria-hidden="true">${editorPortfolio ? ["channel","articles","event"].map(key => `<picture><img src="${editorArt}collage-${key}.png" alt=""></picture>`).join("") : picture("stepik") + picture("football") + picture("loginom")}</div>
        <h1>${editorPortfolio ? "Коммерческие работы и пет-проекты" : "Коммерческие, учебные и пет-проекты"}</h1>
        <p>Здесь собраны все кейсы, которые мне нестыдно показать. Они демонстрируют мою экспертизу, навыки и то, как я могу решать подобные задачи в ваших проектах. Во всех кейсах я провожу исследования, разбираюсь и много чего анализирую перед тем, как приступать к задаче.</p>
      </div>
    </section>
    <section class="design-section cases-section" aria-label="Проекты">
      <div class="filter-list" role="group" aria-label="Фильтр кейсов">${categories.filter(({ id }) => id !== "other" || catalog.some(item => item.categories.includes(id))).map(({ id, label }, index) => `<button class="filter-button" type="button" data-filter="${id}" aria-pressed="${index === 0}">${escapeHtml(labels[id] || label)}</button>`).join("")}</div>
      <div class="case-grid">${catalog.map(item => makeCaseCard(item)).join("")}</div>
      <p class="empty-state" hidden>В этой категории пока нет проектов.</p>
    </section>
    ${footer()}
  </main>`;
}

function contactsPage() {
  return `<main class="page-content contacts-content">
    <section class="design-cover contacts-cover">
      ${header()}
      <div class="design-cover__body">
        ${picture("contact", "Илья Поликарпов в Петербурге", "contacts-portrait")}
        <h1>Связывайтесь удобным способом и стартанём делать крутые проекты!</h1>
        <p>${editorPortfolio ? "Если вы ищете редактора или контент-маркетолога, хотите найти автора и редактора статей по дизайну или же у вас какой-то специфичный проект — пишите, всё обсудим и договоримся. Если я не помогу, то посоветую другого специалиста." : "Если вы ищете UX/UI дизайнера, вам нужно сделать сайт или лендинг, хотите найти автора и редактора статей по дизайну или же у вас какой-то специфичный проект — пишите, всё обсудим и договоримся. Если я не помогу, то смогу посоветовать другого специалиста."}</p>
      </div>
    </section>
    ${footer(true)}
  </main>`;
}

const detailSlug = location.pathname.match(/^\/(?:editor\/)?cases\/([a-z0-9-]+)\/?$/)?.[1];
const detailCase = detailSlug ? cases.find((item) => item.detail?.slug === detailSlug) : null;
root.innerHTML = page === "cases" ? casesPage() : page === "contacts" ? contactsPage() : ["loginom-case", "event-case", "case-detail"].includes(page) ? caseDetailPage(detailCase, header, footer, {
  cover: detailCase && projectImage(detailCase),
  related: catalog.filter(item => item !== detailCase).sort((a, b) => {
    const priority = item => (editorPortfolio ? ["editor-loginom-channel","editor-tilda-blog"] : ["loginom-features", "loginom-row-filter"]).includes(editorPortfolio ? item.id : item.detail?.slug) ? 0 : 1;
    return priority(a) - priority(b);
  }).slice(0, 2).map(item => makeCaseCard(item, false)).join(""),
}) : homePage();
if (page === "case-detail" && detailCase?.detail) {
  document.title = `${detailCase.detail.title} — Илья Поликарпов`;
  document.querySelector('meta[name="description"]')?.setAttribute("content", Array.isArray(detailCase.detail.description) ? detailCase.detail.description.map(run => run.text).join("") : detailCase.detail.description);
}

const homeTitle = root.querySelector(".home-title");
if (homeTitle) {
  const desktopHover = matchMedia("(min-width: 1140px) and (hover: hover) and (pointer: fine)");
  const portraits = homeTitle.querySelectorAll(".home-title__portrait");
  let visiblePortrait;
  homeTitle.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || !desktopHover.matches) return;
    const rect = homeTitle.getBoundingClientRect();
    const column = Math.min(titlePortraitColumns - 1, Math.floor((event.clientX - rect.left) / rect.width * titlePortraitColumns));
    const row = Math.min(titlePortraitRows - 1, Math.floor((event.clientY - rect.top) / rect.height * titlePortraitRows));
    const next = portraits[row * titlePortraitColumns + column];
    if (next === visiblePortrait) return;
    visiblePortrait?.classList.remove("is-visible");
    visiblePortrait = next;
    visiblePortrait?.classList.add("is-visible");
  });
  const hidePortrait = () => {
    visiblePortrait?.classList.remove("is-visible");
    visiblePortrait = undefined;
  };
  homeTitle.addEventListener("pointerleave", hidePortrait);
  desktopHover.addEventListener("change", hidePortrait);
}

enableImageViewer(root);

const originalNav = root.querySelector(".site-nav");
if (originalNav) {
  const floatingNav = document.createElement("div");
  floatingNav.className = "floating-nav-shell";
  floatingNav.setAttribute("aria-hidden", "true");
  floatingNav.inert = true;
  floatingNav.append(originalNav.cloneNode(true));
  document.body.append(floatingNav);

  let originalNavBottom = originalNav.getBoundingClientRect().bottom + window.scrollY;
  let previousScrollY = window.scrollY;
  let directionDistance = 0;
  let previousDirection = 0;

  const setFloatingNavVisible = (visible) => {
    if (!visible && floatingNav.contains(document.activeElement)) return;
    if (floatingNav.classList.contains("is-visible") === visible) return;
    floatingNav.classList.toggle("is-visible", visible);
    floatingNav.inert = !visible;
    floatingNav.setAttribute("aria-hidden", String(!visible));
    originalNav.inert = visible;
    if (visible) originalNav.setAttribute("aria-hidden", "true");
    else originalNav.removeAttribute("aria-hidden");
  };

  const updateFloatingNav = () => {
    const scrollY = Math.max(0, window.scrollY);
    const delta = scrollY - previousScrollY;
    previousScrollY = scrollY;

    if (scrollY <= originalNavBottom + 24) {
      directionDistance = 0;
      previousDirection = 0;
      setFloatingNavVisible(false);
      return;
    }

    if (Math.abs(delta) < 2) return;
    const direction = Math.sign(delta);
    directionDistance = direction === previousDirection ? directionDistance + Math.abs(delta) : Math.abs(delta);
    previousDirection = direction;

    if (direction < 0 && directionDistance >= 28) setFloatingNavVisible(true);
    if (direction > 0 && directionDistance >= 16) setFloatingNavVisible(false);
  };

  window.addEventListener("scroll", updateFloatingNav, { passive: true });
  window.addEventListener("resize", () => {
    originalNavBottom = originalNav.getBoundingClientRect().bottom + window.scrollY;
    previousScrollY = window.scrollY;
    updateFloatingNav();
  });
  updateFloatingNav();
}

fixWidowsInTree(root);
const typographyObserver = new MutationObserver((mutations) => {
  for (const mutation of mutations) {
    if (mutation.type === "characterData") fixWidowsInTextNode(mutation.target);
    for (const addedNode of mutation.addedNodes) fixWidowsInTree(addedNode);
  }
});
typographyObserver.observe(document.body, { childList: true, characterData: true, subtree: true });

document.querySelectorAll(".filter-button").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".filter-button").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    const filter = button.dataset.filter;
    let visibleCount = 0;
    document.querySelectorAll(".case-card").forEach((card) => {
      const matches = filter === "all" || card.dataset.categoryIds.split(" ").includes(filter);
      card.hidden = !matches;
      visibleCount += Number(matches);
    });
    const empty = document.querySelector(".empty-state");
    if (empty) empty.hidden = visibleCount > 0;
  });
});
