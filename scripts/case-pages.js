import { linkedText, safeUrl } from "./linked-text.js";
import { caseDetailFor } from "./case-detail-data.js";

const escape = (text = "") => String(text).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const imageSource = (src = "") => src.startsWith("r2:") ? `/media/${encodeURIComponent(src.slice(3))}` : src;

function textCards(task) {
  return `<div class="case-detail__text-grid">${[
    ["Проблема", task.problem],
    ["Задача", task.task],
    ["Процесс работы", task.process],
  ].map(([label, body]) => `<article class="case-detail__text-card"><h3>${label}</h3><p>${escape(body)}</p></article>`).join("")}</div>`;
}

function mediaSection(section) {
  const title = section.title || "Изображения проекта";
  const images = Array.isArray(section.images) ? section.images : [];
  const buttons = Array.isArray(section.buttons) ? section.buttons : [];
  const columns = Number(section.columns) === 4 ? 4 : 3;
  return `<section class="case-detail__media">
    ${section.title ? `<h3>${escape(section.title)}</h3>` : ""}
    ${images.length ? `<div class="case-detail__gallery${columns === 4 ? " case-detail__gallery--ads" : ""}" aria-label="${escape(title)}">${images.map((image, index) => {
      const alt = escape(image.alt || `${title} — изображение ${index + 1}`);
      return `<figure><button type="button" class="gallery-open" aria-label="Увеличить: ${alt}" aria-haspopup="dialog"><img src="${escape(imageSource(image.src))}" alt="${alt}" loading="lazy" decoding="async" /></button></figure>`;
    }).join("")}</div>` : ""}
  </section>${buttons.length ? `<div class="case-detail__landing-links" aria-label="Ссылки проекта">${buttons.map((button) => `<a class="case-detail__landing-button" href="${escape(button.href)}" target="_blank" rel="noopener noreferrer">${escape(button.label)}</a>`).join("")}</div>` : ""}`;
}

function taskSection(task, index, multipleTasks) {
  return `<section class="case-detail__task"${multipleTasks ? ` aria-labelledby="case-task-${index + 1}"` : ""}>
    ${multipleTasks ? `<div class="case-detail__task-heading"><span>Задача</span><h2 id="case-task-${index + 1}">${escape(task.title)}</h2></div>` : ""}
    ${textCards(task)}
    ${(task.sections || []).map(mediaSection).join("")}
    <section class="case-detail__result"><h3>Итог</h3><p>${escape(task.result)}</p></section>
  </section>`;
}

function stagesPage(detail, header, footer, { cover, related }) {
  const task = detail.tasks[0];
  const titleLines = detail.slug === "figma-channel" && detail.title.match(/^(Телеграм-канал)\s+(«Фигма для редакторов»:)\s+(с нуля до 1,5к подписчиков)$/u);
  const title = titleLines ? titleLines.slice(1).map(escape).map(line => `<span>${line}</span>`).join(" ") : escape(detail.title);
  const result = (heading, text, stage = false) => `<section class="case-detail__result${stage ? " stage-result" : ""}"><h3>${heading}</h3><p class="stage-copy">${linkedText(text)}</p></section>`;
  const cta = detail.cta;
  const variant = cta?.href === "https://loginom.ru/" ? "button-secondary" : "button-primary";
  return `<main class="page-content case-detail-content staged-case">
    <section class="design-cover detail-cover">${header()}<div class="design-cover__body">
      <div class="detail-cover__headline${titleLines ? " detail-cover__headline--three-lines" : ""}">
        ${cover ? `<img class="detail-cover__image" src="${escape(imageSource(cover))}" alt="">` : ""}
        <img class="detail-cover__shape" src="/images/portfolio-v2/case-shape-0.svg" alt="">
        <h1>${title}</h1>
      </div>
      <p class="stage-copy">${linkedText(detail.description)}</p>
      ${safeUrl(cta?.href) ? `<a class="button ${variant}" href="${escape(safeUrl(cta.href))}" target="_blank" rel="noopener noreferrer">${escape(cta.label)}</a>` : ""}</div></section>
    <div class="case-detail__task"><div class="case-detail__text-grid">${[["Проблема",task.problem],["Задача",task.task],["Процесс работы",task.process]].map(([label,body]) => `<article class="case-detail__text-card"><h3>${label}</h3><p class="stage-copy">${linkedText(body)}</p></article>`).join("")}</div>
    ${task.sections.map(section => `<div class="case-stage">${mediaSection(section)}${result("Результат", section.result, true)}</div>`).join("")}
    ${result("Общий итог", task.result)}</div>
    ${related ? `<section class="design-section" aria-labelledby="related-title"><h2 class="section-title" id="related-title">Другие проекты</h2><div class="case-grid">${related}</div></section>` : ""}
    ${footer()}</main>`;
}

export function caseDetailPage(item, header, footer, presentation = {}) {
  const detail = caseDetailFor(item);
  if (detail?.layout === "stages") return stagesPage(detail, header, footer, presentation);
  if (!detail) return `<main class="page-content case-detail-content"><section class="case-detail__cover panel">${header()}<div class="case-detail__intro"><h1>Кейс не найден</h1><p>Проверьте адрес страницы.</p></div></section>${footer()}</main>`;
  const tasks = Array.isArray(detail.tasks) && detail.tasks.length ? detail.tasks : [];
  return `<main class="page-content case-detail-content${detail.multipleTasks ? " case-detail-content--loginom" : " case-detail-content--event"}">
    <div class="case-detail__first-group">
      <section class="case-detail__cover panel">${header()}<div class="case-detail__intro"><h1 class="no-nbsp">${escape(detail.title)}</h1><p>${escape(detail.description)}</p></div></section>
      ${tasks.length ? taskSection(tasks[0], 0, detail.multipleTasks) : ""}
    </div>
    ${tasks.length > 1 ? `<div class="case-detail__tasks">${tasks.slice(1).map((task, index) => taskSection(task, index + 1, detail.multipleTasks)).join("")}</div>` : ""}
    ${footer()}
  </main>`;
}

export function enableImageViewer(root) {
  const buttons = Array.from(root.querySelectorAll(".gallery-open"));
  if (!buttons.length) return;
  const dialog = document.createElement("dialog");
  dialog.className = "image-viewer";
  dialog.setAttribute("aria-label", "Просмотр изображения");
  dialog.innerHTML = `<button type="button" class="button button-primary image-viewer__close" aria-label="Закрыть" autofocus>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
  </button><div class="image-viewer__canvas"><img class="image-viewer__image" alt=""></div>`;
  if (buttons.length > 1) {
    for (const [step, label, path] of [[-1, "Предыдущее изображение", "m15 5-7 7 7 7"], [1, "Следующее изображение", "m9 5 7 7-7 7"]]) {
      dialog.insertAdjacentHTML("beforeend", `<button type="button" class="button button-primary image-viewer__arrow" data-step="${step}" aria-label="${label}">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>
      </button>`);
    }
  }
  document.body.append(dialog);
  const enlarged = dialog.querySelector("img");
  const canvas = enlarged.parentElement;
  let index = 0;
  let opener;
  let touchStart;
  function showImage(next) {
    index = (next + buttons.length) % buttons.length;
    const image = buttons[index].querySelector("img");
    enlarged.src = image.currentSrc || image.src;
    enlarged.alt = image.alt;
    canvas.scrollTop = 0;
  }
  root.addEventListener("click", event => {
    const button = event.target.closest(".gallery-open");
    if (!button) return;
    opener = button;
    showImage(buttons.indexOf(button));
    dialog.showModal();
  });
  dialog.addEventListener("click", event => {
    const arrow = event.target.closest("[data-step]");
    if (arrow) showImage(index + Number(arrow.dataset.step));
    else if (event.target !== enlarged) dialog.close();
  });
  dialog.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    showImage(index + (event.key === "ArrowLeft" ? -1 : 1));
  });
  canvas.addEventListener("touchstart", event => {
    touchStart = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  canvas.addEventListener("touchcancel", () => { touchStart = null; });
  canvas.addEventListener("touchend", event => {
    const start = touchStart;
    touchStart = null;
    if (!start || event.touches.length || buttons.length < 2 || window.visualViewport?.scale > 1) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    if (Math.abs(dx) < 48 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    if (event.cancelable) event.preventDefault();
    showImage(index + (dx < 0 ? 1 : -1));
  }, { passive: false });
  dialog.addEventListener("close", () => {
    enlarged.removeAttribute("src");
    opener?.focus({ preventScroll: true });
  });
}
