import { escapeHtml, linkedText, safeUrl } from "../scripts/linked-text.js";

const emptyStage = () => ({ title: "", images: [], columns: 3, buttons: [], result: "" });
const emptyDetail = () => ({
  layout: "stages", slug: "", title: "", description: "", cta: { label: "", href: "" },
  multipleTasks: false, tasks: [{ title: "", problem: "", task: "", process: "", result: "", sections: [emptyStage()] }],
});
const field = (label, key, value) => `<label class="admin-field"><span>${label}</span><input data-field="${key}" value="${escapeHtml(value)}"></label>`;
const rich = (label, key, value) => `<div class="admin-field rich-field"><span>${label}</span>
  <div class="stage-copy rich-input" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${label}" data-rich="${key}">${linkedText(value)}</div>
  <div class="admin-detail-card__actions"><button type="button" data-action="link">Вставить ссылку</button><button type="button" data-action="unlink">Снять ссылку</button></div></div>`;

function readText(editor) {
  const runs = [];
  function visit(node, href = "") {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.data) runs.push(href ? { text: node.data, href } : { text: node.data });
    } else if (node.nodeName === "BR") runs.push({ text: "\n" });
    else {
      if (["DIV","P"].includes(node.nodeName) && node.previousSibling) runs.push({ text: "\n" });
      for (const child of node.childNodes) visit(child, node.tagName === "A" ? safeUrl(node.href) : href);
    }
  }
  for (const child of editor.childNodes) visit(child);
  return runs.some(run => run.href) ? runs : runs.map(run => run.text).join("");
}
const hasText = value => Boolean((Array.isArray(value) ? value.map(run => run.text).join("") : value || "").trim());

export function createStageEditor({ api, message, casePath = "/cases/" }) {
  const mode = document.querySelector("#case-destination");
  const fields = document.querySelector("#case-detail-fields");
  const external = document.querySelector("#case-external-link");
  const content = fields.querySelector("#stage-fields");
  const preview = fields.querySelector("a");
  let detail = emptyDetail();
  let uploads = 0;
  let generation = 0;
  function refresh() {
    fields.hidden = mode.value !== "page";
    external.hidden = !fields.hidden;
    preview.hidden = !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(detail.slug);
    preview.href = casePath + encodeURIComponent(detail.slug) + "/";
  }
  function render() {
    const task = detail.tasks[0];
    content.innerHTML = field("Адрес страницы после " + casePath, "slug", detail.slug) +
      field("Заголовок страницы", "title", detail.title) + rich("Описание под заголовком", "description", detail.description) +
      field("Текст кнопки", "label", detail.cta.label) + field("Ссылка кнопки", "href", detail.cta.href) +
      rich("Проблема", "problem", task.problem) + rich("Задача", "task", task.task) + rich("Решение", "process", task.process) +
      task.sections.map((stage, i) => `<section class="admin-detail-card" data-stage="${i}"><div class="admin-detail-card__heading"><h4>Этап ${i+1}</h4>
        <div class="admin-detail-card__actions"><button type="button" data-action="up" aria-label="Поднять этап" ${i===0?"disabled":""}>↑</button><button type="button" data-action="down" aria-label="Опустить этап" ${i===task.sections.length-1?"disabled":""}>↓</button><button type="button" data-action="remove" ${task.sections.length===1?"disabled":""}>Удалить этап</button></div></div>
        ${field("Заголовок этапа","title",stage.title)}
        <label class="admin-field"><span>Колонки галереи на компьютере</span><select data-field="columns">${[3,4].map(n=>`<option value="${n}" ${n===stage.columns?"selected":""}>${n}</option>`).join("")}</select></label>
        <div class="admin-detail-images">${stage.images.map((image, index) => `<div class="admin-detail-image" data-image="${index}">
          <img src="${escapeHtml(image.src)}" alt="">
          <label class="admin-field">Описание изображения<input data-field="alt" value="${escapeHtml(image.alt)}"></label>
          <div class="admin-detail-card__actions">
            <button type="button" data-action="image-up" aria-label="Поднять изображение" ${index === 0 ? "disabled" : ""}>↑</button>
            <button type="button" data-action="image-down" aria-label="Опустить изображение" ${index === stage.images.length - 1 ? "disabled" : ""}>↓</button>
            <button type="button" data-action="remove-image">Убрать изображение</button>
          </div>
        </div>`).join("")}</div>
        <label class="admin-detail-upload">Добавить фото — одно или несколько<input type="file" accept="image/png,image/jpeg,image/webp" multiple></label>
        ${rich("Результат этапа","result",stage.result)}</section>`).join("") +
      '<button class="admin-add-button" data-action="add" type="button">+ Добавить этап</button>' + rich("Общий итог", "result", task.result);
    refresh();
  }
  mode.addEventListener("change",refresh);
  const stageOf = el => detail.tasks[0].sections[el.closest("[data-stage]")?.dataset.stage];
  content.addEventListener("input", ({target}) => {
    const el = target.closest("[data-field],[data-rich]");
    if (!el) return;
    const key = el.dataset.field || el.dataset.rich;
    const stage = stageOf(el);
    const image = el.closest("[data-image]");
    let owner = stage || detail.tasks[0];
    if (image) owner = stage.images[image.dataset.image];
    else if (!stage && ["title","slug","description"].includes(key)) owner = detail;
    else if (!stage && ["label","href"].includes(key)) owner = detail.cta;
    owner[key] = el.isContentEditable ? readText(el) : key==="columns" ? Number(el.value) : el.value;
    if (key === "slug") refresh();
  });
  content.addEventListener("paste", event => {
    if (!event.target.closest("[data-rich]")) return;
    event.preventDefault();
    document.execCommand("insertText",false,event.clipboardData.getData("text/plain"));
  });
  content.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target.closest("[data-rich]")) {
      event.preventDefault();
      document.execCommand("insertText",false,"\n");
    }
  });
  content.addEventListener("mousedown", event => {
    if (event.target.closest('[data-action="link"],[data-action="unlink"]')) event.preventDefault();
  });
  content.addEventListener("click", event => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "link" || action === "unlink") {
      const editor = button.closest(".rich-field").querySelector("[data-rich]");
      const sel = getSelection();
      if (!sel.rangeCount || !editor.contains(sel.getRangeAt(0).commonAncestorContainer)) return message("Выделите фразу в этом поле.",true);
      const range = sel.getRangeAt(0).cloneRange();
      const anchor = (range.startContainer.parentElement?.closest("a"));
      if (anchor && editor.contains(anchor)) range.selectNodeContents(anchor);
      if (range.collapsed) return message("Выделите текст для ссылки.",true);
      const href = action === "link" ? prompt("Адрес ссылки",anchor?.href || "https://") : "";
      if (href === null) return;
      if (action === "link" && !safeUrl(href)) return message("Введите полный адрес http или https.",true);
      editor.focus(); sel.removeAllRanges(); sel.addRange(range);
      document.execCommand(action === "link" ? "createLink" : "unlink", false, safeUrl(href));
      editor.dispatchEvent(new Event("input",{bubbles:true}));
      return;
    }
    const stages = detail.tasks[0].sections;
    const index = Number(button.closest("[data-stage]")?.dataset.stage);
    if (action==="add") stages.push(emptyStage());
    if (action==="remove") stages.splice(index,1);
    if (action==="up" || action==="down") {
      const target = index + (action==="up" ? -1 : 1);
      [stages[index],stages[target]] = [stages[target],stages[index]];
    }
    if (action === "image-up" || action === "image-down") {
      const images = stages[index].images;
      const imageIndex = Number(button.closest("[data-image]").dataset.image);
      const target = imageIndex + (action === "image-up" ? -1 : 1);
      if (target < 0 || target >= images.length) return;
      [images[imageIndex], images[target]] = [images[target], images[imageIndex]];
      render();
      const row = content.querySelector(`[data-stage="${index}"] [data-image="${target}"]`);
      const sameArrow = row.querySelector(`[data-action="${action}"]`);
      (sameArrow.disabled ? row.querySelector('[data-action^="image-"]:enabled') : sameArrow).focus();
      return;
    }
    if (action==="remove-image") stages[index].images.splice(Number(button.closest("[data-image]").dataset.image),1);
    render();
  });
  content.addEventListener("change", async ({target}) => {
    if (target.type !== "file") return;
    const stage = stageOf(target);
    const version = generation;
    uploads++;
    try {
      for (const file of target.files) {
        if (file.size > 10485760 || !["image/png","image/jpeg","image/webp"].includes(file.type)) throw Error("Подойдут JPG, PNG или WebP до 10 МБ.");
        const body = new FormData(); body.set("image",file);
        const {image} = await api("/api/admin/upload",{method:"POST",body});
        stage.images.push({src:image,alt:""});
      }
    } catch (error) { message(error.message,true); }
    finally { uploads--; if (version === generation) render(); }
  });
  return {
    setCase(item) {
      generation++;
      detail = item?.detail?.layout === "stages" ? structuredClone(item.detail) : emptyDetail();
      mode.value = item && !item.detail ? "external" : "page";
      render();
    },
    collect() {
      if (mode.value !== "page") return null;
      if (uploads) throw Error("Дождитесь загрузки изображений.");
      if (preview.hidden || !hasText(detail.title) || !hasText(detail.description)) throw Error("Проверьте адрес, заголовок и описание страницы.");
      if (detail.cta.href || detail.cta.label) {
        if (!safeUrl(detail.cta.href) || !detail.cta.label.trim()) throw Error("Проверьте ссылку и подпись кнопки.");
      }
      const task = detail.tasks[0];
      if (![task.problem,task.task,task.process,task.result].every(hasText)) throw Error("Заполните проблему, задачу, решение и общий итог.");
      for (const [i,stage] of task.sections.entries()) {
        if (!stage.title.trim() || !hasText(stage.result)) throw Error(`Этап ${i+1}: нужны заголовок и результат.`);
      }
      return structuredClone(detail);
    }, getMode: () => mode.value,
  };
}
