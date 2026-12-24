(() => {
  "use strict";

  const script = document.currentScript;
  if (!script || script.dataset.aeroLoaded) return;
  script.dataset.aeroLoaded = "1";

  const PDFJS_VERSION = "3.11.174";
  const DB_NAME = "AeroReaderCache";
  const DB_VERSION = 1;
  const STORE = "books";
  const TOKEN_KEY = "aero_github_token";
  const REPO_KEY = "aero_github_repo";
  const HISTORY_KEY = "aero_reading_history";
  const EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;

  const pdfUrl = script.getAttribute("filesrc") || "";
  const bookModeValue = (script.getAttribute("bookmode") || "null").trim();
  const repoUrl = bookModeValue.toLowerCase() === "null" ? "" : bookModeValue;
  const widthValue = (script.getAttribute("width") || "devicewidth").trim().toLowerCase();
  const heightValue = (script.getAttribute("height") || "750").trim().toLowerCase();

  const dimension = (value, keyword, fallback) => {
    if (value === keyword) return fallback;
    const n = Number.parseFloat(value);
    return Number.isFinite(n) && n > 0 ? `${n}px` : fallback;
  };

  const root = document.createElement("div");
  root.className = "aero-app";
  root.style.width = dimension(widthValue, "devicewidth", "100%");
  root.style.height = dimension(heightValue, "deviceheight", "100vh");

  const style = document.createElement("style");
  style.textContent = `
    .aero-app{position:relative;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;font-family:"Segoe UI",Tahoma,sans-serif;color:#edf5ff;background:#171c25;border:1px solid #65788c;border-radius:7px;box-shadow:inset 0 1px 0 #ffffff38,0 5px 18px #0006;isolation:isolate}
    .aero-app *{box-sizing:border-box}
    .aero-toolbar{min-height:47px;padding:7px 11px;display:flex;align-items:center;justify-content:space-between;gap:10px;background:linear-gradient(180deg,#53677b,#263849 14%,#172532 48%,#101923 50%,#273a4c);border-bottom:1px solid #080e15;box-shadow:inset 0 1px 0 #ffffff52;flex-shrink:0}
    .aero-controls,.aero-zoom{display:flex;align-items:center;gap:7px}
    .aero-app button{min-width:29px;min-height:28px;padding:4px 9px;color:#f3f7fc;font:12px "Segoe UI",sans-serif;cursor:pointer;border:1px solid #8195a7;border-radius:4px;background:linear-gradient(180deg,#60798e,#354d62 45%,#1d3041 52%,#405b72);box-shadow:inset 0 1px 0 #ffffff59,0 1px 2px #0008;text-shadow:0 1px 2px #000}
    .aero-app button:hover{background:linear-gradient(180deg,#8ca9bf,#49677e 48%,#2b455b);border-color:#c1d9eb}
    .aero-app button:disabled{opacity:.4;cursor:default}
    .aero-app button:focus-visible,.aero-app input:focus-visible{outline:2px solid #9bd5ff;outline-offset:2px}
    .aero-page{display:flex;align-items:center;gap:5px;font-size:12px;white-space:nowrap}
    .aero-page input{width:46px;height:25px;padding:2px 4px;color:#172331;text-align:center;border:1px solid #9aabba;border-radius:3px;background:linear-gradient(#fff,#dce5ed)}
    .aero-total{opacity:.85}.aero-zoom-label{min-width:40px;text-align:center;font-size:12px}
    .aero-stage{position:relative;flex:1;min-height:0;overflow:auto;padding:24px;display:flex;align-items:flex-start;justify-content:center;background:radial-gradient(ellipse at 50% 0%,#6787a02e,transparent 65%),linear-gradient(135deg,#252d38,#111720 70%);overscroll-behavior:contain;touch-action:pan-x pan-y}
    .aero-page-wrap{position:relative;flex:none;line-height:0;box-shadow:0 5px 22px #000a,0 0 0 1px #ffffff2e}
    .aero-page-wrap canvas{display:block;position:relative;z-index:1;background:white}
    .aero-links{position:absolute;inset:0;z-index:5;pointer-events:none}
    .aero-links a{position:absolute;display:block;pointer-events:auto;cursor:pointer;background:transparent}
    .aero-links a:hover{background:#4a9bd51c;outline:1px solid #65b9f5a6}
    .aero-loading{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);color:#c5d4e2;font-size:13px;text-shadow:0 1px 3px #000;white-space:nowrap;z-index:10}
    .aero-library{flex:1;min-height:0;overflow:auto;padding:25px;background:radial-gradient(ellipse at 50% 0%,#7595b53b,transparent 65%),linear-gradient(145deg,#26394c,#101720)}
    .aero-library-heading{font-size:25px;font-weight:300;margin:0 0 18px;text-shadow:0 2px 5px #000}
    .aero-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:15px}
    .aero-status{margin:0 0 16px;font-size:12px;color:#c1d0df;overflow-wrap:anywhere}
    .aero-shelf{min-height:174px;padding:12px 16px 0;margin:0 0 38px;display:flex;align-items:flex-end;gap:9px;overflow-x:auto;background:linear-gradient(90deg,#55371f,#98683c 15%,#754624 50%,#a77748 85%,#4c301d);border:1px solid #c49a6b;border-bottom:12px solid #422919;border-radius:4px;box-shadow:0 10px 15px #0009,inset 0 2px 5px #ffffff38}
    .aero-book{position:relative;flex:0 0 100px;height:145px;margin:0;padding:0;display:flex;align-items:center;justify-content:center;overflow:hidden;color:#fff;cursor:pointer;border:1px solid #ffffff70;border-radius:3px 5px 0 0;box-shadow:0 3px 8px #0009;background:#f5f5f5;writing-mode:horizontal-tb;transition:transform .15s,filter .15s}
    .aero-book:hover{transform:translateY(-8px);filter:brightness(1.08)}
    .aero-book canvas{display:block;width:100%;height:100%;object-fit:contain;background:#fff}
    .aero-book-title{position:absolute;left:0;right:0;bottom:0;padding:15px 4px 5px;color:#fff;background:linear-gradient(transparent,#000d);font:10px "Segoe UI",sans-serif;text-align:center;line-height:1.2;overflow-wrap:anywhere;max-height:42px;overflow:hidden}
    .aero-empty{padding:25px;color:#c7d6e5;text-align:center}
    .aero-upload-panel{max-width:720px;padding:18px;border:1px solid #61788d;border-radius:7px;background:#172634aa;box-shadow:inset 0 1px 0 #ffffff22}
    .aero-field{display:block;width:100%;margin:6px 0 13px;padding:10px;border:1px solid #8195a7;border-radius:4px;background:#edf3f8;color:#172331;font:13px "Segoe UI",sans-serif}
    .aero-drop{padding:30px 15px;margin:12px 0;text-align:center;border:2px dashed #91a8bd;border-radius:8px;background:#26394c;cursor:pointer}
    .aero-file-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;margin:8px 0;padding:9px;background:#26394c;border-radius:5px}
    .aero-small{font-size:11px;color:#b8c9d9;line-height:1.5}
    .aero-danger{background:linear-gradient(#a64b43,#61231f)!important;border-color:#d18a7e!important}
    .aero-app input[type=checkbox]{accent-color:#4e86b2}
    @media(max-width:520px){.aero-toolbar{padding:6px;gap:4px}.aero-stage{padding:10px}.aero-library{padding:13px}.aero-library-heading{font-size:21px}.aero-book{flex-basis:60px;height:115px}}
  `;

  script.parentNode.insertBefore(root, script);
  document.head.appendChild(style);

  let dbPromise = null;
  let pdf = null;
  let currentUrl = "";
  let pageNumber = 1;
  let zoom = 1;
  let renderTask = null;
  let renderVersion = 0;
  let bookshelfItems = [];
  let touchStart = null;
  let pinchStart = null;

  const DB = {
    open() {
      if (dbPromise) return dbPromise;
      dbPromise = new Promise((resolve, reject) => {
        if (!("indexedDB" in window)) return reject(new Error("IndexedDB unavailable"));
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, {keyPath:"url"});
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return dbPromise;
    },
    async get(url) {
      const d = await this.open();
      return new Promise((resolve,reject) => {
        const req = d.transaction(STORE).objectStore(STORE).get(url);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    },
    async put(item) {
      const d = await this.open();
      return new Promise((resolve,reject) => {
        const tx = d.transaction(STORE,"readwrite");
        tx.objectStore(STORE).put(item);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    },
    async all() {
      const d = await this.open();
      return new Promise((resolve,reject) => {
        const req = d.transaction(STORE).objectStore(STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    },
    async remove(url) {
      const d = await this.open();
      return new Promise((resolve,reject) => {
        const tx = d.transaction(STORE,"readwrite");
        tx.objectStore(STORE).delete(url);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    },
    async clean() {
      const items = await this.all();
      const now = Date.now();
      for (const item of items) {
        if (!item.lastRead || now - item.lastRead > EXPIRY_MS) await this.remove(item.url);
      }
    },
    async burn() {
      if (dbPromise) {
        try { (await dbPromise).close(); } catch (_) {}
        dbPromise = null;
      }
      await new Promise((resolve,reject) => {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = resolve;
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error("Close other Aero Reader tabs before burning cached books."));
      });
    }
  };

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (_) { return ""; }
  }
  function saveToken(token) {
    try { localStorage.setItem(TOKEN_KEY,token); return true; } catch (_) { return false; }
  }
  function forgetToken() {
    try { localStorage.removeItem(TOKEN_KEY); } catch (_) {}
  }
  function getHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch (_) { return []; }
  }
  function saveHistory(url,title) {
    try {
      const history = getHistory().filter(x => x.url !== url);
      history.unshift({url,title,lastRead:Date.now()});
      localStorage.setItem(HISTORY_KEY,JSON.stringify(history.slice(0,100)));
    } catch (_) {}
  }

  async function loadPdfJs() {
    if (!window.pdfjsLib) {
      await new Promise((resolve,reject) => {
        const s = document.createElement("script");
        s.src = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.min.js`;
        s.onload = resolve;
        s.onerror = () => reject(new Error("Could not load PDF.js. Check your internet connection."));
        document.head.appendChild(s);
      });
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.worker.min.js`;
  }

  async function getPdfBytes(url) {
    let cached = null;
    try { cached = await DB.get(url); } catch (_) {}

    if (!navigator.onLine) {
      if (!cached || Date.now() - cached.lastRead > EXPIRY_MS) {
        throw new Error("This PDF is not available in the offline cache.");
      }
      cached.lastRead = Date.now();
      await DB.put(cached);
      saveHistory(url,cached.title || url);
      return new Uint8Array(await cached.blob.arrayBuffer());
    }

    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`PDF request failed: HTTP ${response.status}`);
      const blob = await response.blob();
      if (blob.size === 0) throw new Error("The PDF response was empty.");
      const title = decodeURIComponent(url.split("/").pop().split("?")[0] || "PDF");
      try { await DB.put({url,title,blob,lastRead:Date.now()}); } catch (e) {
        console.warn("Could not cache PDF:",e);
      }
      saveHistory(url,title);
      return new Uint8Array(await blob.arrayBuffer());
    } catch (error) {
      if (cached && Date.now() - cached.lastRead <= EXPIRY_MS) {
        cached.lastRead = Date.now();
        await DB.put(cached);
        saveHistory(url,cached.title || url);
        return new Uint8Array(await cached.blob.arrayBuffer());
      }
      throw error;
    }
  }

  root.innerHTML = `
    <div class="aero-toolbar">
      <div class="aero-controls">
        <button data-action="back" title="Bookshelf" style="display:none">▤</button>
        <button data-action="prev" title="Previous page">◀</button>
        <span class="aero-page"><input type="number" min="1" value="1" aria-label="Page number"><span class="aero-total">/ —</span></span>
        <button data-action="next" title="Next page">▶</button>
      </div>
      <div class="aero-zoom">
        <button data-action="minus" title="Zoom out">−</button>
        <span class="aero-zoom-label">100%</span>
        <button data-action="plus" title="Zoom in">+</button>
      </div>
    </div>
    <div class="aero-stage">
      <div class="aero-loading">Loading…</div>
      <div class="aero-page-wrap" style="display:none"><canvas></canvas><div class="aero-links"></div></div>
    </div>
    <div class="aero-library" style="display:none"></div>
  `;

  const toolbar = root.querySelector(".aero-toolbar");
  const stage = root.querySelector(".aero-stage");
  const library = root.querySelector(".aero-library");
  const loading = root.querySelector(".aero-loading");
  const wrap = root.querySelector(".aero-page-wrap");
  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const linkLayer = root.querySelector(".aero-links");
  const pageInput = root.querySelector(".aero-page input");
  const totalLabel = root.querySelector(".aero-total");
  const zoomLabel = root.querySelector(".aero-zoom-label");
  const backButton = root.querySelector('[data-action="back"]');

  function updateControls() {
    pageInput.value = pageNumber;
    pageInput.max = pdf ? pdf.numPages : 1;
    totalLabel.textContent = pdf ? `/ ${pdf.numPages}` : "/ —";
    zoomLabel.textContent = `${Math.round(zoom*100)}%`;
    root.querySelector('[data-action="prev"]').disabled = !pdf || pageNumber <= 1;
    root.querySelector('[data-action="next"]').disabled = !pdf || pageNumber >= pdf.numPages;
  }

  async function goToDestination(destination) {
    if (!pdf || !destination) return;
    try {
      let dest = destination;
      if (typeof dest === "string") dest = await pdf.getDestination(dest);
      if (!dest || !dest[0]) return;
      pageNumber = (await pdf.getPageIndex(dest[0])) + 1;
      await renderPage();
    } catch (e) { console.warn("PDF destination error:",e); }
  }

  async function buildLinks(page,viewport,version) {
    linkLayer.innerHTML = "";
    const annotations = await page.getAnnotations({intent:"display"});
    if (version !== renderVersion) return;
    for (const annotation of annotations) {
      if (annotation.subtype !== "Link" || !annotation.rect) continue;
      const rect = viewport.convertToViewportRectangle(annotation.rect);
      const a = document.createElement("a");
      a.style.left = `${Math.min(rect[0],rect[2])}px`;
      a.style.top = `${Math.min(rect[1],rect[3])}px`;
      a.style.width = `${Math.abs(rect[2]-rect[0])}px`;
      a.style.height = `${Math.abs(rect[3]-rect[1])}px`;
      const url = annotation.url || annotation.unsafeUrl;
      if (url) {
        a.href = url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.title = url;
      } else if (annotation.dest) {
        a.href = "#pdf-internal-link";
        a.addEventListener("click",e => { e.preventDefault(); goToDestination(annotation.dest); });
      } else continue;
      linkLayer.appendChild(a);
    }
  }

  async function renderPage() {
    if (!pdf) return;
    const version = ++renderVersion;
    if (renderTask) { try { renderTask.cancel(); } catch (_) {} renderTask = null; }
    loading.style.display = "block";
    loading.textContent = "Rendering page…";
    linkLayer.innerHTML = "";
    try {
      const page = await pdf.getPage(pageNumber);
      if (version !== renderVersion) return;
      const viewport = page.getViewport({scale:zoom});
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      wrap.style.width = `${viewport.width}px`;
      wrap.style.height = `${viewport.height}px`;
      linkLayer.style.width = `${viewport.width}px`;
      linkLayer.style.height = `${viewport.height}px`;
      renderTask = page.render({canvasContext:ctx,viewport});
      await renderTask.promise;
      if (version !== renderVersion) return;
      await buildLinks(page,viewport,version);
      if (version !== renderVersion) return;
      wrap.style.display = "block";
      loading.style.display = "none";
      updateControls();
    } catch (e) {
      if (e.name === "RenderingCancelledException" || version !== renderVersion) return;
      loading.textContent = "Unable to render page: " + e.message;
      console.error("Aero render error:",e);
    }
  }
