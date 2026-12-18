// Run with node preview/serve.mjs. All writes stay in preview/.local.
import http from "node:http";
import path from "node:path";
import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../",import.meta.url));
const dir = process.env.PORTFOLIO_PREVIEW_DIR || path.join(root,"preview/.local");
const port = Number(process.argv[2] || 8767);
const origin = `http://127.0.0.1:${port}`;
const db = path.join(dir,"state.json");
await mkdir(path.join(dir,"uploads"),{recursive:true});
let state;
try { state=JSON.parse(await readFile(db,"utf8")); }
catch (error) {
  if (error.code !== "ENOENT") throw error;
  state={cases:JSON.parse(await readFile(path.join(root,"content/case-preview.json"),"utf8")),
    categories:[["all","Все"],["uxui","UXUI и продуктовый"],["ai","AI проекты"],["web","Веб-дизайн"],["other","Другое"]].map(([id,label],i)=>({id,label,position:i+1}))};
}
// The editor catalogue has its own persistent state and shares only file uploads.
if (!state.editor) {
  state.editor = JSON.parse(await readFile(path.join(root,"content/editor-catalog.json"),"utf8"));
}
function setHomeCases(cases, ids) {
  for (const item of cases) {
    item.homePosition = ids.indexOf(item.id) + 1;
    item.featured = item.homePosition > 0;
  }
}

// Preserve the previous homepage selection when opening an older preview.
if (!state.cases.some(item => Object.hasOwn(item, "homePosition"))) {
  const available = state.cases.filter(item => item.detail?.layout === "stages");
  const ordered = [...available.filter(item => item.featured), ...available.filter(item => !item.featured)];
  setHomeCases(state.cases, ordered.slice(0, 3).map(item => item.id));
}
const types={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".woff2":"font/woff2",".otf":"font/otf",".json":"application/json"};
let writes=Promise.resolve();
function mutate(route,method,data,next,editor = false) {
  const cases=next.cases, cats=next.categories;
  if (route === "home-cases" && method === "PUT") {
    const ids = data.ids;
    if (!Array.isArray(ids) || (editor ? ids.length > 2 : ids.length !== 3) || new Set(ids).size !== ids.length) {
      throw Error(editor ? "Выберите до двух разных кейсов." : "Выберите три разных кейса.");
    }
    if (!ids.every(id => cases.some(item => item.id === id && (editor || item.detail?.layout === "stages")))) {
      throw Error("Один из кейсов недоступен. Обновите список.");
    }
    setHomeCases(cases, ids);
    return { ids };
  }
  if (route==="cases/order" && method==="PUT") {
    const ids=data.ids;
    if (ids.length!==cases.length || new Set(ids).size!==cases.length || cases.some(c=>!ids.includes(c.id))) throw Error("Список изменился. Обновите страницу.");
    next.cases=ids.map(id=>cases.find(c=>c.id===id)); return {ok:true};
  }
  if(route==="cases") {
    const index=cases.findIndex(c=>c.id===data.id);
    if(method!=="POST" && index<0) throw Error("Кейс не найден");
    const homePosition = method === "POST" ? 0 : cases[index]?.homePosition || 0;
    if (!editor && homePosition && (method === "DELETE" || data.detail?.layout !== "stages")) {
      throw Error("Сначала замените этот кейс во вкладке «На главной».");
    }
    if(method==="DELETE") {cases.splice(index,1);return {id:data.id};}
    if(!["PUT","POST"].includes(method)) throw Error("Неизвестный метод");
    if(data.detail && cases.some(c=>c.id!==data.id && c.detail?.slug===data.detail.slug)) throw Error("Такой адрес страницы уже существует");
    const id=method==="POST"?randomUUID():data.id;
    cases.splice(method==="POST"?cases.length:index,method==="POST"?0:1,{...data,id,homePosition,featured: Boolean(homePosition)});return {id,homePosition,featured: Boolean(homePosition)};
  }
  if(route==="categories") {
    if(method==="POST") { const cat={id:randomUUID(),label:data.label,position:cats.length+1};cats.push(cat); return cat; }
    if(method==="PUT") next.categories=data.categories.toSorted((a,b)=>a.position-b.position);
    if(method==="DELETE" && data.id!=="all"){next.categories=cats.filter(c=>c.id!==data.id);for(const c of cases)c.categories=c.categories.filter(id=>id!==data.id);}
    return {ok:true};
  }
  throw Error("Неизвестный маршрут");
}
http.createServer(async(req,res)=>{
  const reply=(status,data)=>{res.writeHead(status,{"Content-Type":"application/json; charset=utf-8"});res.end(JSON.stringify(data));};
  res.setHeader("Cache-Control","no-store"); res.setHeader("X-Content-Type-Options","nosniff");
  if(req.headers.host!==new URL(origin).host) return reply(403,{});
  try {
    const requestUrl = new URL(req.url,origin);
    let pathname=requestUrl.pathname;
    const editor=requestUrl.searchParams.get("portfolio")==="editor";
    if(req.method!=="GET" && req.method!=="HEAD") {
      if(req.headers.origin!==origin || !pathname.startsWith("/api/admin/")) return reply(403,{});
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>11*1024*1024)return reply(413,{});chunks.push(chunk);}
      const body=Buffer.concat(chunks);
      if(pathname==="/api/admin/upload" && req.method==="POST"){
        const form=await new Response(body,{headers:{"Content-Type":req.headers["content-type"]}}).formData();
        const file=form.get("image"),ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[file?.type];
        if(!ext || file.size>10485760) return reply(400,{error:"Проверьте файл изображения"});
        const name=randomUUID()+"."+ext;await writeFile(path.join(dir,"uploads",name),Buffer.from(await file.arrayBuffer()));return reply(201,{image:"/uploads/cases/"+name});
      }
      if(pathname==="/api/admin/session") return reply(200,{});
      const data=JSON.parse(body);
      const operation=writes.then(async()=>{
        const next=structuredClone(state);
        const result=mutate(pathname.slice(11),req.method,data,editor?next.editor:next,editor);
        await writeFile(db+".tmp",JSON.stringify(next));await rename(db+".tmp",db);state=next;return result;
      });
      writes=operation.catch(()=>{});return reply(200,await operation);
    }
    if(pathname==="/api/admin/session") return reply(200,{authenticated:true});
    if(pathname==="/api/cases") return reply(200,(editor?state.editor:state).cases);
    if(pathname==="/api/categories") return reply(200,(editor?state.editor:state).categories);
    if (["/editor","/editor/cases","/editor/contacts"].includes(pathname)) {
      res.writeHead(308,{Location:pathname+"/"});res.end();return;
    }
    if(/^\/editor\/cases\/[a-z0-9-]+\/?$/.test(pathname)) pathname="/editor/cases/detail/index.html";
    if(/^\/cases\/[a-z0-9-]+\/?$/.test(pathname)) pathname="/cases/detail/index.html";
    if(pathname.endsWith("/")) pathname+="index.html";
    const upload=pathname.match(/^\/uploads\/cases\/([a-f0-9-]+\.(?:png|jpg|webp))$/);
    if(!upload && !/^\/(?:index\.html|styles\.css|favicon[^/]*|apple-touch-icon\.png|(?:editor|cases|admin|contacts|content|images|fonts|scripts)\/[a-zA-Z0-9_./-]+)$/.test(pathname))return reply(404,{});
    const mime=types[path.extname(pathname)];if(!mime||pathname.includes(".."))return reply(404,{});
    const file=await readFile(upload?path.join(dir,"uploads",upload[1]):path.join(root,pathname));
    res.writeHead(200,{"Content-Type":mime});res.end(req.method==="HEAD"?undefined:file);
  } catch(error){reply(error.code==="ENOENT"?404:400,{error:error.message});}
}).listen(port,"127.0.0.1",()=>console.log(origin));
