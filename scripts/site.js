import { categories as staticCategories, contactCards, experience, links, programs } from "./data.js?v=20261202-stages";
import { caseDetailPage, enableImageViewer } from "./case-pages.js?v=20261210-gallery-nav";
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

function header() {
  const casesCurrent = ["cases", "loginom-case", "event-case", "case-detail"].includes(page) ? ' aria-current="page"' : "";
  const contactsCurrent = page === "contacts" ? ' aria-current="page"' : "";
  return `<header class="site-nav${detailCase?.detail ? " site-nav--case" : ""}">
    <div class="nav-left">
      <a class="brand" href="/">Илья Поликарпов</a>
      <nav class="nav-links" aria-label="Основная навигация">
        ${detailCase?.detail ? '<a class="nav-back" href="/cases/"><picture aria-hidden="true"><source media="(max-width: 767px)" srcset="/images/nav-back-mobile.svg"><img src="/images/nav-back-desktop.svg" alt=""></picture>Назад</a>' : ""}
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
  return `<footer class="footer-panel portfolio-footer">
    <h2>Связаться</h2>
    <div class="portfolio-footer__row">
      <div class="footer-links">
        <a href="${links.telegram}" target="_blank" rel="noopener noreferrer">Телеграм</a>
        <a href="mailto:${links.email}">Почта</a>
        <a href="tel:${links.phoneHref}">Позвонить</a>
      </div>
      <small>Илья Поликарпов 2026©</small>
    </div>
  </footer>`;
}

function folioSection(id, title, slides) {
  return `<section class="content-section folio-section" aria-labelledby="${id}-title">
    <div class="folio-heading">
      <h2 class="section-title" id="${id}-title">${title}</h2>
      <div class="folio-controls">
        <button class="button button-secondary" type="button" data-folio-step="-1" aria-controls="${id}" aria-label="Назад: ${title}" disabled>←</button>
        <button class="button button-secondary" type="button" data-folio-step="1" aria-controls="${id}" aria-label="Далее: ${title}">→</button>
      </div>
    </div>
    <div class="folio-track" id="${id}" tabindex="0" role="group" aria-labelledby="${id}-title">${slides.join("")}</div>
  </section>`;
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
  const entries = [...experience].reverse().flatMap(({ year, entries }) => entries.map(entry => ({ ...entry, year })));
  const makeExperienceCard = entry => `<article class="experience-card${entry.kind === "course" ? " experience-card--course" : ""}">
      <div class="experience-card__meta"><span>${escapeHtml(entry.company)}</span><span>${escapeHtml(entry.year)} · ${escapeHtml(entry.period)}</span></div>
      <h3>${escapeHtml(entry.title)}</h3>
      <p>${escapeHtml(entry.text)}</p>
    </article>`;
  return `<main class="page-content home-content">
    <section class="hero-panel panel">
      <div class="hero-portrait">
        <img src="/images/portrait-redesign.png" alt="Илья Поликарпов" fetchpriority="high">
        <div class="hero-portrait__reveal" aria-hidden="true"><img src="/images/portrait.jpeg" alt=""></div>
      </div>
      ${header()}
      <div class="hero-copy"><div class="hero-copy__text">
        <h1>Senior UX/UI дизайнер B2B и B2C интерфейсов</h1>
      </div></div>
    </section>
    <div class="home-intro"><p>Есть 3 года опыта работы над веб-приложением, где отвечал за весь дизайн-процесс в продуктовой команде с разработчиками, аналитиками, маркетингом и продажами. В течение 7 лет занимаюсь фриланс-проектами, где в основном беру заказы по UX/UI и маркетинговому дизайну в сфере образования. А также много реализованных проектов в сфере ИИ.</p></div>

    <section class="content-section featured-section" aria-labelledby="featured-title">
      <h2 class="section-title" id="featured-title">Кейсы</h2>
      <div class="case-grid">${featured.map(makeCaseCard).join("")}</div>
      <a class="button button-primary all-cases" href="/cases/">Смотреть все кейсы</a>
    </section>

    ${folioSection("work", "Опыт работы", entries.filter(entry => entry.kind === "work").map(makeExperienceCard))}
    ${folioSection("education", "Образование", entries.filter(entry => entry.kind === "course").map(makeExperienceCard))}
    ${folioSection("programs", "Программы", programs.map(name => `<span class="program-slide">${escapeHtml(name)}</span>`))}

    <section class="about-section" aria-label="Немного обо мне">
      <div class="about-copy">
        <p>Мне нравится делать проекты с нуля, разбирать задачи на части и делать результат, который вдохновляет. Так я создал пет-проект по обучению редакторов, который сейчас превратился в целое комьюнити: сайт, телеграм-канал (более 1,5 тыс. подписчиков), курсы и подкасты.</p>
        <img src="/images/about.jpeg" alt="Илья за работой над проектом" loading="lazy" />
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
    ${footer()}
  </main>`;
}

const detailSlug = location.pathname.match(/^\/cases\/([a-z0-9-]+)\/?$/)?.[1];
const detailCase = detailSlug ? cases.find((item) => caseHrefFor(item) === `/cases/${detailSlug}/`) : null;
root.innerHTML = page === "cases" ? casesPage() : page === "contacts" ? contactsPage() : ["loginom-case", "event-case", "case-detail"].includes(page) ? caseDetailPage(detailCase, header, footer) : homePage();
if (page === "case-detail" && detailCase?.detail) {
  document.title = `${detailCase.detail.title} — Илья Поликарпов`;
  document.querySelector('meta[name="description"]')?.setAttribute("content", Array.isArray(detailCase.detail.description) ? detailCase.detail.description.map(run => run.text).join("") : detailCase.detail.description);
}

const cover = root.querySelector(".hero-portrait");
if (cover) {
  const hero = cover.closest(".hero-panel");
  hero.addEventListener("pointermove", event => {
    if (event.pointerType === "touch") return;
    const rect = cover.getBoundingClientRect();
    cover.style.setProperty("--portrait-x", `${event.clientX - rect.left}px`);
    cover.style.setProperty("--portrait-y", `${event.clientY - rect.top}px`);
  });
}

for (const section of root.querySelectorAll(".folio-section")) {
  const track = section.querySelector(".folio-track");
  const [previous, next] = section.querySelectorAll("[data-folio-step]");
  const update = () => {
    previous.disabled = track.scrollLeft < 2;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
  };
  const pageTrack = direction => {
    const card = track.firstElementChild;
    const step = card.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap);
    const visible = Math.max(1, Math.round(track.clientWidth / step));
    const target = Math.round(track.scrollLeft / step) + direction * visible;
    track.scrollTo({ left: target * step, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };
  previous.addEventListener("click", () => pageTrack(-1));
  next.addEventListener("click", () => pageTrack(1));
  track.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    pageTrack(event.key === "ArrowLeft" ? -1 : 1);
  });
  track.addEventListener("scroll", update, { passive: true });
  new ResizeObserver(update).observe(track);
  update();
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
