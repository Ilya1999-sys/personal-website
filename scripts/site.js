import { categories as staticCategories, contactCards, experience, links, programs } from "./data.js?v=20261202-stages";
import { caseDetailPage } from "./case-pages.js?v=20261202-stages";
import { caseHrefFor } from "./case-detail-data.js";

async function loadCases() {
  const apiResponse = await fetch("/api/cases").catch(() => null);
  if (apiResponse?.ok) return apiResponse.json();

  const staticResponse = await fetch("/content/case-preview.json");
  if (!staticResponse.ok) throw new Error(`Не удалось загрузить кейсы: ${staticResponse.status}`);
  const items = await staticResponse.json();
  return items.map((item, index) => ({ id: `case-${String(index + 1).padStart(3, "0")}`, ...item }));
}

async function loadCategories() {
  const response = await fetch("/api/categories", { cache: "no-store" }).catch(() => null);
  if (response?.ok) return response.json();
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

function icon(name) {
  if (name === "telegram") return '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#229ED9"/><path d="m9 19.1 20-7.7c.9-.3 1.7.2 1.4 1.5l-3.4 16.2c-.2 1.1-.9 1.4-1.8.9l-5.4-4-2.6 2.5c-.3.3-.5.5-1 .5l.4-5.5L27 14c.5-.4-.1-.7-.7-.3l-12.8 8.1-5.5-1.7c-1.2-.4-1.2-1.2 1-2Z" fill="#fff"/></svg>';
  if (name === "email") return '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 11.5h30v19H5z" fill="#fff"/><path d="M5 12l15 12 15-12" fill="none" stroke="#4285f4" stroke-width="4"/><path d="M5 12v18" stroke="#34a853" stroke-width="4"/><path d="M35 12v18" stroke="#fbbc04" stroke-width="4"/><path d="m5 12 8 6" stroke="#ea4335" stroke-width="4"/><path d="m35 12-8 6" stroke="#ea4335" stroke-width="4"/></svg>';
  return '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M11 5h5l3 8-4 3a23 23 0 0 0 9 9l3-4 8 3v5c0 2-2 4-4 4C17 32 8 23 5 9c0-2 2-4 6-4Z" fill="#064bff"/></svg>';
}

function header() {
  const casesCurrent = ["cases", "loginom-case", "event-case", "case-detail"].includes(page) ? ' aria-current="page"' : "";
  const contactsCurrent = page === "contacts" ? ' aria-current="page"' : "";
  return `<header class="site-nav">
    <div class="nav-left">
      <a class="brand" href="/" aria-label="Илья П.">Илья П.</a>
      <nav class="nav-links" aria-label="Основная навигация">
        <a href="/cases/"${casesCurrent}>Кейсы</a>
        <a href="/contacts/"${contactsCurrent}>Контакты</a>
      </nav>
    </div>
    <div class="nav-actions">
      <a class="button button-secondary" href="${links.resume}" target="_blank" rel="noopener noreferrer">Смотреть резюме</a>
      <a class="button button-primary" href="${links.telegram}" target="_blank" rel="noopener noreferrer">Написать в Telegram</a>
    </div>
  </header>`;
}

function caseImageSrc(image) {
  if (!image) return "";
  if (image.startsWith("r2:")) return `/media/${encodeURIComponent(image.slice(3))}`;
  return image.startsWith("/") ? image : `/images/${image}`;
}

function contactLinkMarkup({ title, value, href, kind }) {
  return `<a class="contact-card" href="${escapeHtml(href)}"${kind === "telegram" ? ' target="_blank" rel="noopener noreferrer"' : ""}>
    <span class="contact-card__label">${escapeHtml(title)}</span>
    <span class="contact-card__value">${escapeHtml(value)}</span>
  </a>`;
}

function footer() {
  return `<footer class="footer-panel">
    <h2>Давайте сотрудничать и работать вместе</h2>
    <p>Конечно, если посчитаете нужным, ведь навязываться — плохо.</p>
    <div class="footer-links">
      <a href="${links.telegram}" target="_blank" rel="noopener noreferrer">${icon("telegram")}<span>@ilya_uxui_design</span></a>
      <a href="mailto:${links.email}">${icon("email")}<span>${links.email}</span></a>
      <a href="tel:${links.phoneHref}">${icon("phone")}<span>${links.phone}</span></a>
    </div>
  </footer>`;
}

function makeCaseCard(item) {
  const title = escapeHtml(item.title);
  const tags = (item.tags || []).map(tag => `<span class="tag">${escapeHtml(tag)}</span>`).join("");
  return `<a class="case-card" href="${escapeHtml(caseHrefFor(item))}" data-category-ids="${escapeHtml(item.categories.join(" "))}">
    <picture><img src="${escapeHtml(caseImageSrc(item.image))}" alt="" loading="lazy" /></picture>
    <div class="case-card__body"><h3>${title}</h3><p>${escapeHtml(item.description)}</p><div class="tag-list">${tags}</div></div>
  </a>`;
}

const catalog = cases.filter(item => item.detail?.layout === "stages");
function homePage() {
  const featured = catalog.filter(item => item.featured)
    .sort((a, b) => (a.homePosition || 0) - (b.homePosition || 0)).slice(0, 3);
  const makeExperienceCard = (entry, extraClass = "") => `<article class="experience-card ${entry.kind === "course" ? "experience-card--course" : ""} ${extraClass}">
      <div class="experience-card__meta"><span>${escapeHtml(entry.company)}</span><span>${escapeHtml(entry.period)}</span></div>
      <h4>${escapeHtml(entry.title)}</h4>
      <p>${escapeHtml(entry.text)}</p>
    </article>`;
  const years = experience.map(({ year, entries }) => ({ year, entries: entries.filter((entry) => entry.company !== "Loginom" && entry.company !== "Tilda Education") }));
  const yearRows = (rows, extraClass = "") => rows.map(({ year, entries }) => `<div class="timeline-year ${extraClass} timeline-year--${year}">
    <h3>${escapeHtml(year)}</h3><div class="experience-grid">${entries.map((entry) => makeExperienceCard(entry)).join("")}</div>
  </div>`).join("");
  const earlyYears = years.filter(({ year }) => Number(year) <= 2023).reverse();
  const lateYears = years.filter(({ year }) => Number(year) >= 2024).reverse();
  const tilda = experience.flatMap(({ entries }) => entries).find((entry) => entry.company === "Tilda Education");
  const loginom = experience.flatMap(({ entries }) => entries).find((entry) => entry.company === "Loginom");
  const marqueeItems = programs.map((program) => `<span class="marquee-item">${escapeHtml(program)}<i aria-hidden="true"></i></span>`).join("");
  return `<main class="page-content home-content">
    <section class="hero-panel panel">
      ${header()}
      <div class="hero-copy">
        <img class="hero-avatar" src="/images/portrait.jpeg?v=20261020-hq" alt="Илья Поликарпов" width="160" height="160" />
        <div class="hero-copy__text">
          <h1>UX/UI дизайнер B2B и B2C интерфейсов с опытом в сфере образования, медиа, аналитики и спорта</h1>
          <p>Есть 3 года опыта работы над веб-приложением, где отвечал за весь дизайн-процесс в продуктовой команде с разработчиками, аналитиками, маркетингом и продажами. В течение 7 лет занимаюсь фриланс-проектами, где в основном беру заказы по UX/UI и маркетинговому дизайну в сфере образования. А также много реализованных проектов в сфере ИИ.</p>
        </div>
      </div>
    </section>

    <section class="content-section featured-section" aria-labelledby="featured-title">
      <h2 class="section-title" id="featured-title">Кейсы</h2>
      <div class="case-grid">${featured.map(makeCaseCard).join("")}</div>
      <a class="button button-primary all-cases" href="/cases/">Смотреть все кейсы</a>
    </section>

    <section class="content-section experience-section" aria-labelledby="experience-title">
      <h2 class="section-title" id="experience-title">5 лет в дизайне</h2>
      <div class="timeline">
        <div class="timeline-late">${yearRows(lateYears, "timeline-year--late")}${makeExperienceCard(tilda, "experience-card--tilda")}${makeExperienceCard(loginom, "experience-card--loginom")}</div>
        <div class="timeline-early">${yearRows(earlyYears)}</div>
      </div>
    </section>

    <section class="about-section" aria-label="Немного обо мне">
      <div class="about-copy">
        <p>Мне нравится делать проекты с нуля, разбирать задачи на части и делать результат, который вдохновляет. Так я создал пет-проект по обучению редакторов, который сейчас превратился в целое комьюнити: сайт, телеграм-канал (более 1,5 тыс. подписчиков), курсы и подкасты.</p>
        <img src="/images/about.jpeg" alt="Илья за работой над проектом" loading="lazy" />
      </div>
      <div class="program-marquee" aria-label="Инструменты и программы">
        <div class="marquee-track"><div class="marquee-group">${marqueeItems}</div><div class="marquee-group" aria-hidden="true">${marqueeItems}</div></div>
      </div>
    </section>
    ${footer()}
  </main>`;
}

function casesPage() {
  return `<main class="page-content cases-content">
    <section class="page-heading panel">
      ${header()}
      <div class="page-heading__copy">
        <h1>Рабочие, учебные и AI-проекты</h1>
        <p>Здесь собраны все кейсы, которые мне нестыдно показать. Они показывают мою экспертизу, навыки и то, как я могу решать подобные задачи в ваших проектах. Во всех кейсах я провожу исслежования, разбираюсь и много чего анализирую перед тем, как приступать к задаче.</p>
      </div>
    </section>
    <section class="content-section cases-section" aria-label="Проекты">
      <div class="filter-list" role="group" aria-label="Фильтр кейсов">${categories.map(({ id, label }, index) => `<button class="filter-button" type="button" data-filter="${id}" aria-pressed="${index === 0}">${escapeHtml(label)}</button>`).join("")}</div>
      <div class="case-grid">${catalog.map(makeCaseCard).join("")}</div>
      <p class="empty-state" hidden>В этой категории пока нет проектов.</p>
    </section>
    ${footer()}
  </main>`;
}

function contactsPage() {
  const longTitle = "Связывайтесь удобным способом и стартанём делать крутые проекты!";
  const description = "Если вы ищете UX/UI дизайнера, вам нужно сделать сайт или лендинг, хотите найти автора и редактора статей по дизайну или же у вас какой-то специфичный проект — пишите, всё обсудим и договоримся. Если я не помогу, то смогу посоветовать другого специалиста.";
  return `<main class="page-content contacts-content">
    <section class="contacts-panel panel">
      ${header()}
      <div class="contact-intro">
        <img src="/images/contacts-photo.jpeg" alt="Илья Поликарпов в Петербурге" width="160" height="160" />
        <h1>${longTitle}</h1>
        <p>${description}</p>
      </div>
      <div class="contact-grid">${contactCards.map(contactLinkMarkup).join("")}</div>
    </section>
  </main>`;
}

const detailSlug = location.pathname.match(/^\/cases\/([a-z0-9-]+)\/?$/)?.[1];
const detailCase = detailSlug ? cases.find((item) => caseHrefFor(item) === `/cases/${detailSlug}/`) : null;
root.innerHTML = page === "cases" ? casesPage() : page === "contacts" ? contactsPage() : ["loginom-case", "event-case", "case-detail"].includes(page) ? caseDetailPage(detailCase, header, footer) : homePage();
if (page === "case-detail" && detailCase?.detail) {
  document.title = `${detailCase.detail.title} — Илья Поликарпов`;
  document.querySelector('meta[name="description"]')?.setAttribute("content", Array.isArray(detailCase.detail.description) ? detailCase.detail.description.map(run => run.text).join("") : detailCase.detail.description);
}

const originalNav = root.querySelector(".site-nav");
if (originalNav) {
  const floatingNav = document.createElement("div");
  floatingNav.className = "floating-nav-shell";
  floatingNav.setAttribute("aria-hidden", "true");
  floatingNav.inert = true;
  const returningHeader = originalNav.cloneNode(true);
  if (detailCase?.detail) {
    const back = document.createElement("a");
    back.className = "nav-back";
    back.href = "/cases/";
    back.innerHTML = '<picture aria-hidden="true"><source media="(max-width: 767px)" srcset="/images/nav-back-mobile.svg"><img src="/images/nav-back-desktop.svg" alt=""></picture>Назад';
    returningHeader.querySelector(".nav-links").prepend(back);
  }
  floatingNav.append(returningHeader);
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
