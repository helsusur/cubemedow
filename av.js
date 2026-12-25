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
  const repoUrls = bookModeValue.toLowerCase() === "null" ? [] : bookModeValue.split(/[;\n,]+/).map(x => x.trim()).filter(Boolean);
  const repoUrl = repoUrls[0] || "";
  const REPO_LIMIT_BYTES = Math.floor(9.8 * 1024 * 1024 * 1024);
  const CACHE_LIMIT = 10;
  const widthValue = (script.getAttribute("width") || "devicewidth").trim().toLowerCase();
  const heightValue = (script.getAttribute("height") || "750").trim().toLowerCase();

  const dimension = (value, keyword, fallback) => {
    if (value === keyword) return fallback;
    const n = Number.parseFloat(value);
    return Number.isFinite(n) && n > 0 ? `${n}px` : fallback;
  };

  const root = document.createElement("div");
  root.className = "aero-app";

  const useDeviceWidth = widthValue === "devicewidth";
  const useDeviceHeight = heightValue === "deviceheight";

  root.style.width = useDeviceWidth ? "100vw" : dimension(widthValue, "devicewidth", "100%");
  root.style.height = useDeviceHeight ? "100dvh" : dimension(heightValue, "deviceheight", "100vh");
  root.style.maxWidth = useDeviceWidth ? "100vw" : "none";
  root.style.margin = "0";

  if (useDeviceWidth || useDeviceHeight) {
    document.documentElement.style.cssText += ";width:100%;height:100%;margin:0!important;padding:0!important;overflow:hidden!important";
    document.body.style.cssText += ";width:100%;height:100%;margin:0!important;padding:0!important;overflow:hidden!important";
    root.classList.add("aero-device-fill");
    Object.assign(root.style, {position:"fixed", inset:"0", width:"100vw", height:"100dvh", maxWidth:"none", maxHeight:"none", margin:"0", zIndex:"999999"});
  }

  const style = document.createElement("style");
  style.textContent = `
    .aero-app {
      position:relative;
      display:flex;
      flex-direction:column;
      overflow:hidden;
      box-sizing:border-box;
      font-family:"Segoe UI",Tahoma,sans-serif;
      color:#edf5ff;
      background:#171c25;
      border:1px solid #65788c;
      border-radius:7px;
      box-shadow:inset 0 1px 0 #ffffff38,0 5px 18px #0006;
      isolation:isolate;
      min-width:0;
      min-height:0;
    }

    .aero-app.aero-device-fill {
      border-radius:0;
      box-shadow:none;
    }

    .aero-app * { box-sizing:border-box; }

    .aero-toolbar {
      min-height:47px;
      padding:7px 11px;
      display:flex;
      align-items:center;
      justify-content:space-between;
      gap:10px;
      background:linear-gradient(180deg,#53677b,#263849 14%,#172532 48%,#101923 50%,#273a4c);
      border-bottom:1px solid #080e15;
      box-shadow:inset 0 1px 0 #ffffff52;
      flex-shrink:0;
    }

    .aero-controls,.aero-zoom {
      display:flex;
      align-items:center;
      gap:7px;
    }

    .aero-app button {
      min-width:29px;
      min-height:28px;
      padding:4px 9px;
      color:#f3f7fc;
      font:12px "Segoe UI",sans-serif;
      cursor:pointer;
      border:1px solid #8195a7;
      border-radius:4px;
      background:linear-gradient(180deg,#60798e,#354d62 45%,#1d3041 52%,#405b72);
      box-shadow:inset 0 1px 0 #ffffff59,0 1px 2px #0008;
      text-shadow:0 1px 2px #000;
    }

    .aero-app button:hover {
      background:linear-gradient(180deg,#8ca9bf,#49677e 48%,#2b455b);
      border-color:#c1d9eb;
    }

    .aero-app button:disabled {
      opacity:.4;
      cursor:default;
    }

    .aero-app button:focus-visible,
    .aero-app input:focus-visible {
      outline:2px solid #9bd5ff;
      outline-offset:2px;
    }

    .aero-page {
      display:flex;
      align-items:center;
      gap:5px;
      font-size:12px;
      white-space:nowrap;
    }

    .aero-page input {
      width:46px;
      height:25px;
      padding:2px 4px;
      color:#172331;
      text-align:center;
      border:1px solid #9aabba;
      border-radius:3px;
      background:linear-gradient(#fff,#dce5ed);
    }

    .aero-total { opacity:.85; }

    .aero-zoom-label {
      min-width:40px;
      text-align:center;
      font-size:12px;
    }

    .aero-stage {
      position:relative;
      flex:1;
      min-height:0;
      overflow:auto;
      padding:24px;
      display:flex;
      align-items:flex-start;
      justify-content:center;
      background:radial-gradient(ellipse at 50% 0%,#6787a02e,transparent 65%),linear-gradient(135deg,#252d38,#111720 70%);
      overscroll-behavior:contain;
      touch-action:pan-x pan-y;
    }

    .aero-page-wrap {
      position:relative;
      flex:none;
      line-height:0;
      box-shadow:0 5px 22px #000a,0 0 0 1px #ffffff2e;
    }

    .aero-page-wrap canvas {
      display:block;
      position:relative;
      z-index:1;
      background:white;
    }

    .aero-links {
      position:absolute;
      inset:0;
      z-index:5;
      pointer-events:none;
    }

    .aero-links a {
      position:absolute;
      display:block;
      pointer-events:auto;
      cursor:pointer;
      background:transparent;
    }

    .aero-links a:hover {
      background:#4a9bd51c;
      outline:1px solid #65b9f5a6;
    }

    .aero-loading {
      position:absolute;
      top:50%;
      left:50%;
      transform:translate(-50%,-50%);
      color:#c5d4e2;
      font-size:13px;
      text-shadow:0 1px 3px #000;
      white-space:nowrap;
      z-index:10;
    }

    .aero-library {
      flex:1;
      min-height:0;
      overflow:auto;
      padding:25px;
      background:radial-gradient(ellipse at 50% 0%,#7595b53b,transparent 65%),linear-gradient(145deg,#26394c,#101720);
    }

    .aero-library-heading {
      font-size:25px;
      font-weight:300;
      margin:0 0 18px;
      text-shadow:0 2px 5px #000;
    }

    .aero-tabs {
      display:flex;
      gap:8px;
      flex-wrap:wrap;
      margin-bottom:15px;
    }

    .aero-status {
      margin:0 0 16px;
      font-size:12px;
      color:#c1d0df;
      overflow-wrap:anywhere;
    }

    .aero-shelf {
      position:relative;
      width:100%;
      min-height:174px;
      padding:18px 16px 0;
      margin:0 0 30px;
      display:flex;
      align-items:flex-end;
      gap:9px;
      overflow-x:auto;
      overflow-y:hidden;
      background:linear-gradient(90deg,#55371f,#98683c 15%,#754624 50%,#a77748 85%,#4c301d);
      border:1px solid #c49a6b;
      border-bottom:12px solid #422919;
      border-radius:4px;
      box-shadow:0 10px 15px #0009,inset 0 2px 5px #ffffff38;
      scrollbar-color:#9b7655 #392719;
      scrollbar-width:thin;
    }

    .aero-shelf-label {
      position:absolute;
      top:3px;
      left:12px;
      z-index:4;
      color:#f2d7b5;
      font:10px "Segoe UI",sans-serif;
      letter-spacing:.08em;
      text-transform:uppercase;
      text-shadow:0 1px 2px #000;
      pointer-events:none;
    }

    .aero-book {
      position:relative;
      flex:0 0 105px;
      height:145px;
      margin:0;
      padding:0;
      display:flex;
      align-items:center;
      justify-content:flex-end;
      overflow:hidden;
      color:#fff5dc;
      font:bold 12px Georgia,serif;
      text-align:center;
      text-shadow:0 2px 3px #000;
      cursor:pointer;
      border:1px solid #ffffff50;
      border-radius:3px 5px 0 0;
      box-shadow:inset 4px 0 5px #ffffff26,inset -4px 0 5px #0005,3px 0 5px #0007;
      background:#26394c;
      transition:transform .15s,filter .15s;
    }

    .aero-book:hover {
      transform:translateY(-10px);
      filter:brightness(1.25);
    }

    .aero-book:before {
      content:"";
      position:absolute;
      z-index:2;
      left:4px;
      right:4px;
      top:7px;
      height:2px;
      background:#ffffff6b;
      pointer-events:none;
    }

    .aero-book:after {
      content:"";
      position:absolute;
      z-index:2;
      bottom:8px;
      left:5px;
      right:5px;
      height:2px;
      background:#ffffff65;
      pointer-events:none;
    }

    .aero-book-thumb {
      position:absolute;
      inset:0;
      width:100%;
      height:100%;
      object-fit:cover;
      background:linear-gradient(135deg,#536d82,#172b3b);
      display:block;
    }

    .aero-book-title {
      position:relative;
      z-index:3;
      display:block;
      width:100%;
      padding:18px 5px 7px;
      color:#fff;
      text-align:center;
      font:bold 11px Georgia,serif;
      line-height:1.2;
      text-shadow:0 1px 3px #000;
      overflow-wrap:anywhere;
    }

    .aero-book-thumb-loading {
      position:absolute;
      inset:0;
      display:flex;
      align-items:center;
      justify-content:center;
      color:#e5edf5;
      font-size:11px;
      background:linear-gradient(135deg,#536d82,#172b3b);
    }

    .aero-empty {
      padding:25px;
      color:#c7d6e5;
      text-align:center;
    }

    .aero-upload-panel {
      max-width:720px;
      padding:18px;
      border:1px solid #61788d;
      border-radius:7px;
      background:#172634aa;
      box-shadow:inset 0 1px 0 #ffffff22;
    }

    .aero-field {
      display:block;
      width:100%;
      margin:6px 0 13px;
      padding:10px;
      border:1px solid #8195a7;
      border-radius:4px;
      background:#edf3f8;
      color:#172331;
      font:13px "Segoe UI",sans-serif;
    }

    .aero-drop {
      padding:30px 15px;
      margin:12px 0;
      text-align:center;
      border:2px dashed #91a8bd;
      border-radius:8px;
      background:#26394c;
      cursor:pointer;
    }

    .aero-file-row {
      display:grid;
      grid-template-columns:minmax(0,1fr) auto;
      gap:8px;
      align-items:center;
      margin:8px 0;
      padding:9px;
      background:#26394c;
      border-radius:5px;
    }

    .aero-small {
      font-size:11px;
      color:#b8c9d9;
      line-height:1.5;
    }

    .aero-danger {
      background:linear-gradient(#a64b43,#61231f)!important;
      border-color:#d18a7e!important;
    }

    .aero-app input[type=checkbox] {
      accent-color:#4e86b2;
    }

    .aero-book-spread {
      position:relative;
      display:flex;
      flex:none;
      align-items:stretch;
      gap:0;
      line-height:0;
      transform-style:preserve-3d;
      perspective:1800px;
      box-shadow:0 10px 28px #000b,0 0 0 1px #ffffff30;
      isolation:isolate;
      cursor:pointer;
    }

    .aero-book-page {
      position:relative;
      flex:0 0 50%;
      min-width:0;
      overflow:hidden;
      background:#fff;
      box-shadow:inset 0 0 12px #0002;
    }

    .aero-book-page:first-child {
      box-shadow:inset -9px 0 12px -10px #0008;
    }

    .aero-book-page:last-child {
      box-shadow:inset 9px 0 12px -10px #0008;
    }

    .aero-book-page canvas {
      display:block;
      width:100%;
      height:auto;
      background:#fff;
    }

    .aero-book-page .aero-links { inset:0; }

    .aero-book-spread:after {
      content:"";
      position:absolute;
      z-index:4;
      top:0;
      bottom:0;
      left:50%;
      width:12px;
      transform:translateX(-50%);
      pointer-events:none;
      background:linear-gradient(90deg,#0002,#fff6 48%,#0002);
    }

    .aero-flip-sheet {
      position:absolute;
      z-index:8;
      top:0;
      bottom:0;
      width:50%;
      left:50%;
      transform-origin:left center;
      transform-style:preserve-3d;
      pointer-events:none;
      background:#fff;
      box-shadow:0 0 18px #0005;
    }

    .aero-flip-sheet.turning {
      animation:aero-page-turn .52s ease-in-out forwards;
    }

    @keyframes aero-page-turn {
      0% { transform:rotateY(0); }
      45% { box-shadow:-12px 0 22px #0006; }
      100% { transform:rotateY(-180deg); box-shadow:0 0 0 #0000; }
    }

    @media(max-width:520px) {
      .aero-toolbar { padding:6px; gap:4px; }
      .aero-stage { justify-content:flex-start; overflow-x:hidden; padding:10px 0 10px 8px; }
      .aero-library { padding:13px; }
      .aero-library-heading { font-size:21px; }
      .aero-book { flex-basis:88px; height:125px; }
      .aero-book-spread { width:130vw; max-width:none; transform:translateX(-2vw); }
      .aero-book-page { flex-basis:50%; }
      .aero-book-page canvas { width:100%; height:auto; }
      .aero-flip-sheet { display:none; }
    }

    @media(min-width:521px) {
      .aero-book-spread { max-width:calc(100% - 8px); }
      .aero-book-page canvas { max-width:100%; }
    }
  `;

  script.parentNode.insertBefore(root, script);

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
  let isTurning = false;

  const DB = {
    open() {
      if (dbPromise) return dbPromise;

      dbPromise = new Promise((resolve, reject) => {
        if (!("indexedDB" in window)) {
          return reject(new Error("IndexedDB unavailable"));
        }

        const req = indexedDB.open(DB_NAME, DB_VERSION);

        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE, { keyPath:"url" });
          }
        };

        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });

      return dbPromise;
    },

    async get(url) {
      const db = await this.open();

      return new Promise((resolve, reject) => {
        const req = db.transaction(STORE).objectStore(STORE).get(url);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    },

    async put(item) {
      const db = await this.open();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(item);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      const items = await this.all();
      items.sort((a, b) => (b.lastRead || 0) - (a.lastRead || 0));
      for (const stale of items.slice(CACHE_LIMIT)) await this.remove(stale.url);
    },

    async all() {
      const db = await this.open();

      return new Promise((resolve, reject) => {
        const req = db.transaction(STORE).objectStore(STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    },

    async remove(url) {
      const db = await this.open();

      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).delete(url);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    },

    async clean() {
      const items = await this.all();
      const now = Date.now();

      for (const item of items) {
        if (!item.lastRead || now - item.lastRead > EXPIRY_MS) {
          await this.remove(item.url);
        }
      }
    },

    async burn() {
      if (dbPromise) {
        try {
          (await dbPromise).close();
        } catch (_) {}
        dbPromise = null;
      }

      await new Promise((resolve, reject) => {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = resolve;
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(
          new Error("Close other Aero Reader tabs before burning cached books.")
        );
      });
    }
  };

  function forgetToken() { try { localStorage.removeItem(TOKEN_KEY); } catch (_) {} }

  function getHistory() {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    } catch (_) {
      return [];
    }
  }

  function saveHistory(url, title) {
    try {
      const history = getHistory().filter(x => x.url !== url);
      history.unshift({ url, title, lastRead:Date.now() });
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 100)));
    } catch (_) {}
  }

  async function loadPdfJs() {
    if (!window.pdfjsLib) {
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.min.js`;
        s.onload = resolve;
        s.onerror = () => reject(
          new Error("Could not load PDF.js. Check your internet connection.")
        );
        document.head.appendChild(s);
      });
    }

    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.worker.min.js`;
  }

  async function getPdfBytes(url, shouldCache = true) {
    let cached = null;

    try {
      cached = await DB.get(url);
    } catch (_) {}

    if (!navigator.onLine) {
      if (!cached || Date.now() - cached.lastRead > EXPIRY_MS) {
        throw new Error("This PDF is not available in the offline cache.");
      }

      if (shouldCache) {
        cached.lastRead = Date.now();
        await DB.put(cached);
        saveHistory(url, cached.title || url);
      }
      return new Uint8Array(await cached.blob.arrayBuffer());
    }

    let lastError;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const response = await fetch(url, {
          cache:"no-store",
          headers:{ "Cache-Control":"no-cache" }
        });

        if (!response.ok) {
          throw new Error(`PDF request failed: HTTP ${response.status}`);
        }

        const blob = await response.blob();

        if (!blob.size) {
          throw new Error("The PDF response was empty.");
        }

        const bytes = new Uint8Array(await blob.arrayBuffer());

        if (
          bytes.length < 5 ||
          bytes[0] !== 0x25 ||
          bytes[1] !== 0x50 ||
          bytes[2] !== 0x44 ||
          bytes[3] !== 0x46 ||
          bytes[4] !== 0x2d
        ) {
          throw new Error("The downloaded response does not contain a valid PDF header.");
        }

        const title = decodeURIComponent(
          url.split("/").pop().split("?")[0] || "PDF"
        );

        if (shouldCache) {
          try {
            await DB.put({ url, title, blob, lastRead:Date.now() });
          } catch (e) {
            console.warn("Could not cache PDF:", e);
          }
          saveHistory(url, title);
        }
        return bytes;
      } catch (error) {
        lastError = error;

        if (attempt < 3) {
          await new Promise(resolve => setTimeout(resolve, attempt * 500));
        }
      }
    }

    if (cached && Date.now() - cached.lastRead <= EXPIRY_MS) {
      if (shouldCache) {
        cached.lastRead = Date.now();
        await DB.put(cached);
        saveHistory(url, cached.title || url);
      }
      return new Uint8Array(await cached.blob.arrayBuffer());
    }

    throw lastError || new Error("Could not download the PDF.");
  }

  root.innerHTML = `
    <div class="aero-toolbar">
      <div class="aero-controls">
        <button data-action="back" title="Bookshelf" style="display:none">▤ Library</button>
        <button data-action="prev" title="Previous spread">◀</button>
        <span class="aero-page">
          <input type="number" min="1" value="1" aria-label="Page number">
          <span class="aero-total">/ —</span>
        </span>
        <button data-action="next" title="Next spread">▶</button>
      </div>
      <div class="aero-zoom">
        <button data-action="minus" title="Zoom out">−</button>
        <span class="aero-zoom-label">100%</span>
        <button data-action="plus" title="Zoom in">+</button>
      </div>
    </div>
    <div class="aero-stage">
      <div class="aero-loading">Loading…</div>
      <div class="aero-book-spread" style="display:none">
        <div class="aero-book-page" data-side="left">
          <canvas></canvas>
          <div class="aero-links"></div>
        </div>
        <div class="aero-book-page" data-side="right">
          <canvas></canvas>
          <div class="aero-links"></div>
        </div>
      </div>
    </div>
    <div class="aero-library" style="display:none"></div>
  `;

  root.appendChild(style);

  const toolbar = root.querySelector(".aero-toolbar");
  const stage = root.querySelector(".aero-stage");
  const library = root.querySelector(".aero-library");
  const loading = root.querySelector(".aero-loading");
  const wrap = root.querySelector(".aero-book-spread");
  const pagePanels = [...root.querySelectorAll(".aero-book-page")];
  const canvases = pagePanels.map(panel => panel.querySelector("canvas"));
  const contexts = canvases.map(canvas => canvas.getContext("2d"));
  const linkLayers = pagePanels.map(panel => panel.querySelector(".aero-links"));
  const pageInput = root.querySelector(".aero-page input");
  const totalLabel = root.querySelector(".aero-total");
  const zoomLabel = root.querySelector(".aero-zoom-label");
  const backButton = root.querySelector('[data-action="back"]');

  function updateControls() {
    pageInput.value = pageNumber;
    pageInput.max = pdf ? pdf.numPages : 1;
    totalLabel.textContent = pdf ? `/ ${pdf.numPages}` : "/ —";
    zoomLabel.textContent = `${Math.round(zoom * 100)}%`;

    root.querySelector('[data-action="prev"]').disabled =
      !pdf || pageNumber <= 1;

    root.querySelector('[data-action="next"]').disabled =
      !pdf || pageNumber + 1 >= pdf.numPages;
  }

  async function goToDestination(destination) {
    if (!pdf || !destination) return;

    try {
      let dest = destination;

      if (typeof dest === "string") {
        dest = await pdf.getDestination(dest);
      }

      if (!dest || !dest[0]) return;

      pageNumber = (await pdf.getPageIndex(dest[0])) + 1;
      await renderPage();
    } catch (e) {
      console.warn("PDF destination error:", e);
    }
  }

  async function buildLinks(page, viewport, version, side) {
    const layer = linkLayers[side];
    layer.innerHTML = "";

    const annotations = await page.getAnnotations({ intent:"display" });

    if (version !== renderVersion) return;

    for (const annotation of annotations) {
      if (annotation.subtype !== "Link" || !annotation.rect) continue;

      const rect = viewport.convertToViewportRectangle(annotation.rect);
      const a = document.createElement("a");

      a.style.left = `${Math.min(rect[0], rect[2])}px`;
      a.style.top = `${Math.min(rect[1], rect[3])}px`;
      a.style.width = `${Math.abs(rect[2] - rect[0])}px`;
      a.style.height = `${Math.abs(rect[3] - rect[1])}px`;

      const url = annotation.url || annotation.unsafeUrl;

      if (url) {
        a.href = url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.title = url;
      } else if (annotation.dest) {
        a.href = "#pdf-internal-link";
        a.addEventListener("click", event => {
          event.preventDefault();
          goToDestination(annotation.dest);
        });
      } else {
        continue;
      }

      layer.appendChild(a);
    }
  }

  async function renderOnePage(pageNo, side, version) {
    const panel = pagePanels[side];
    const canvas = canvases[side];
    const ctx = contexts[side];
    const layer = linkLayers[side];

    layer.innerHTML = "";

    if (pageNo > pdf.numPages) {
      panel.style.visibility = "hidden";
      panel.style.width = "0px";
      canvas.width = 1;
      canvas.height = 1;
      return null;
    }

    panel.style.visibility = "visible";
    panel.style.width = "";

    const page = await pdf.getPage(pageNo);
    if (version !== renderVersion) return null;

    const baseViewport = page.getViewport({ scale:1 });
    const mobile = window.matchMedia("(max-width:520px)").matches;
    const availableWidth = Math.max(
      280,
      stage.clientWidth - (mobile ? 18 : 60)
    );

    const availableHeight = Math.max(300, stage.clientHeight - 48);
    const pageCount = mobile ? 1 : 2;

    const fitScale = Math.min(
      availableWidth / (baseViewport.width * pageCount),
      availableHeight / baseViewport.height
    );

    const scale = fitScale * zoom;
    const viewport = page.getViewport({ scale });
    const outputScale = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.max(1, Math.floor(viewport.width * outputScale));
    canvas.height = Math.max(1, Math.floor(viewport.height * outputScale));
    canvas.style.width = `${viewport.width}px`;
    canvas.style.height = `${viewport.height}px`;

    panel.style.flex = mobile ? "0 0 100%" : "0 0 50%";

    const renderViewport = page.getViewport({
      scale:scale * outputScale
    });

    renderTask = page.render({
      canvasContext:ctx,
      viewport:renderViewport
    });

    try {
      await renderTask.promise;
    } catch (e) {
      if (e.name === "RenderingCancelledException") return null;
      throw e;
    }

    if (version !== renderVersion) return null;

    await buildLinks(page, viewport, version, side);
    return viewport;
  }

  async function renderPage() {
    if (!pdf) return;

    const version = ++renderVersion;

    if (renderTask) {
      try {
        renderTask.cancel();
      } catch (_) {}
      renderTask = null;
    }

    loading.style.display = "block";
    loading.textContent = "Rendering pages…";
    wrap.style.display = "none";

    const mobile = window.matchMedia("(max-width:520px)").matches;
    const pages = mobile
      ? [pageNumber]
      : [pageNumber, pageNumber + 1];

    try {
      await renderOnePage(pages[0], 0, version);

      if (version !== renderVersion) return;

      if (pages[1] <= pdf.numPages) {
        await renderOnePage(pages[1], 1, version);
      } else {
        pagePanels[1].style.visibility = "hidden";
        pagePanels[1].style.width = "0px";
      }

      if (version !== renderVersion) return;

      wrap.style.display = "flex";
      loading.style.display = "none";
      updateControls();
    } catch (e) {
      if (version !== renderVersion) return;
      loading.style.display = "block";
      loading.textContent = "Could not render PDF: " + e.message;
      console.error("Aero render error:", e);
    }
  }

  async function turnPage(direction) {
    if (!pdf || isTurning) return;

    const mobile = window.matchMedia("(max-width:520px)").matches;
    const step = mobile ? 1 : 2;
    const next = pageNumber + direction * step;

    if (next < 1 || next > pdf.numPages) return;

    isTurning = true;

    if (!mobile) {
      const sheet = document.createElement("div");
      sheet.className = "aero-flip-sheet";
      wrap.appendChild(sheet);

      requestAnimationFrame(() => sheet.classList.add("turning"));
      await new Promise(resolve => setTimeout(resolve, 520));
      sheet.remove();
    } else {
      wrap.style.transition = "transform .18s ease";
      wrap.style.transform = direction > 0
        ? "translateX(-18px)"
        : "translateX(18px)";

      await new Promise(resolve => setTimeout(resolve, 180));
      wrap.style.transition = "";
      wrap.style.transform = "";
    }

    pageNumber = next;
    isTurning = false;
    await renderPage();
  }

  async function openBook(url, title) {
    currentUrl = url;
    pdf = null;
    pageNumber = 1;
    zoom = 1;
    renderVersion++;

    wrap.style.display = "none";
    linkLayers.forEach(layer => layer.innerHTML = "");
    library.style.display = "none";
    stage.style.display = "flex";
    toolbar.style.display = "flex";
    backButton.style.display = repoUrls.length ? "inline-block" : "none";
    loading.style.display = "block";
    loading.textContent = `Loading ${title || "document"}…`;

    updateControls();

    try {
      await loadPdfJs();
      const bytes = await getPdfBytes(url);

      const task = window.pdfjsLib.getDocument({
        data:bytes,
        disableRange:true,
        disableStream:true,
        disableAutoFetch:true
      });

      pdf = await task.promise;
      updateControls();
      await renderPage();
    } catch (e) {
      loading.textContent = "Could not open PDF: " + e.message;
      console.error("Aero PDF error:", e);
    }
  }

  function parseRepo(url) {
    const match = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/?#]+)/i);
    if (!match) throw new Error(`Invalid GitHub repository URL: ${url}`);
    return { owner:match[1], repo:match[2].replace(/\.git$/, "") };
  }

  function getConfiguredRepos() {
    return repoUrls.map(url => ({ ...parseRepo(url), url, label:parseRepo(url).repo }));
  }

  async function inspectRepository(repo, headers = {}) {
    const api = `https://api.github.com/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}`;
    const response = await fetch(api, { cache:"no-store", headers });
    if (!response.ok) throw new Error(`Repository ${repo.repo}: HTTP ${response.status}`);
    const info = await response.json();
    const treeResponse = await fetch(`${api}/git/trees/${encodeURIComponent(info.default_branch)}?recursive=1`, { cache:"no-store", headers });
    if (!treeResponse.ok) throw new Error(`File listing for ${repo.repo}: HTTP ${treeResponse.status}`);
    const tree = await treeResponse.json();
    if (tree.truncated) console.warn(`GitHub returned a truncated listing for ${repo.repo}.`);
    const pdfs = (tree.tree || []).filter(item => item.type === "blob" && /\.pdf$/i.test(item.path));
    const usedBytes = pdfs.reduce((sum, item) => sum + (Number(item.size) || 0), 0);
    const books = pdfs.map(item => ({
      title:item.path.split("/").pop().replace(/\.pdf$/i, ""),
      path:item.path,
      repo:repo.repo,
      repoUrl:repo.url,
      size:Number(item.size) || 0,
      url:`https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/${info.default_branch}/${item.path.split("/").map(encodeURIComponent).join("/")}`
    }));
    return { ...repo, api, branch:info.default_branch, usedBytes, books };
  }

  async function fetchRepoBooks() {
    const configured = getConfiguredRepos();
    if (!configured.length) throw new Error("No repositories are configured in bookmode.");
    const results = await Promise.all(configured.map(async repo => {
      try { return await inspectRepository(repo); }
      catch (error) { return { ...repo, usedBytes:0, books:[], error:error.message }; }
    }));
    const failed = results.filter(x => x.error);
    if (failed.length === results.length) throw new Error(failed.map(x => x.error).join("; "));
    return { repositories:results, books:results.flatMap(x => x.books) };
  }

  const thumbnailPromises = new Map();

  async function makePdfThumbnail(url) {
    if (thumbnailPromises.has(url)) {
      return thumbnailPromises.get(url);
    }

    const promise = (async () => {
      await loadPdfJs();

      const bytes = await getPdfBytes(url, false);

      const thumbTask = window.pdfjsLib.getDocument({
        data:bytes,
        disableRange:true,
        disableStream:true,
        disableAutoFetch:true
      });

      const thumbPdf = await thumbTask.promise;

      try {
        const page = await thumbPdf.getPage(1);
        const base = page.getViewport({ scale:1 });
        const targetWidth = 210;
        const scale = Math.min(0.42, targetWidth / base.width);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { alpha:false });

        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));

        await page.render({
          canvasContext:context,
          viewport
        }).promise;

        const image = canvas.toDataURL("image/jpeg", 0.78);

        canvas.width = 1;
        canvas.height = 1;

        return image;
      } finally {
        await thumbPdf.destroy();
      }
    })();

    thumbnailPromises.set(url, promise);

    try {
      return await promise;
    } catch (error) {
      thumbnailPromises.delete(url);
      throw error;
    }
  }

  function attachBookThumbnail(button, book) {
    const placeholder = document.createElement("span");
    placeholder.className = "aero-book-thumb-loading";
    placeholder.textContent = "Loading preview…";

    const image = document.createElement("img");
    image.className = "aero-book-thumb";
    image.alt = "";
    image.loading = "lazy";
    image.style.display = "none";

    const title = document.createElement("span");
    title.className = "aero-book-title";
    title.textContent = book.title || "PDF";

    button.append(placeholder, image, title);
    const repoTag = document.createElement("span");
    repoTag.textContent = book.repo || "PDF";
    repoTag.style.cssText = "position:absolute;z-index:4;left:3px;right:3px;bottom:2px;padding:2px 3px;background:#071522d9;color:#d9edff;font:9px Segoe UI,sans-serif;line-height:1.1;border-radius:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
    button.appendChild(repoTag);

    makePdfThumbnail(book.url)
      .then(src => {
        if (!button.isConnected) return;
        image.src = src;
        image.style.display = "block";
        placeholder.remove();
      })
      .catch(error => {
        if (!button.isConnected) return;
        placeholder.textContent = "Preview unavailable";
        console.warn("Aero thumbnail error:", book.url, error);
      });
  }

  function renderBooks(books, status, repositories = []) {
    library.innerHTML = `
      <h1 class="aero-library-heading">My Bookshelf</h1>
      <div class="aero-tabs">
        <button data-tab="books">▤ Bookshelf</button>
        <button data-tab="upload">＋ Upload Books</button>
      </div>
      <input class="aero-field" data-book-search type="search"
        placeholder="Search your books by title or folder…"
        aria-label="Search library" style="max-width:520px;margin:0 0 12px">
      <div class="aero-status"></div>
      <div class="aero-library-content"></div>
    `;

    const statusEl = library.querySelector(".aero-status");
    statusEl.textContent = status || `${books.length} books`;

    const content = library.querySelector(".aero-library-content");
    const search = library.querySelector("[data-book-search]");

    function drawBooks() {
      const query = search.value.trim().toLocaleLowerCase();

      const filtered = books.filter(book => {
        const title = (book.title || "").toLocaleLowerCase();
        const path = (book.path || "").toLocaleLowerCase();
        return title.includes(query) || path.includes(query);
      });

      content.innerHTML = "";

      const count = document.createElement("div");
      count.className = "aero-status";
      count.textContent = `${filtered.length} of ${books.length} books`;
      content.appendChild(count);

      const groups = repositories.length ? repositories : [{repo:"Offline cache",books:filtered}];
      for (const repository of groups) {
        const repoBooks = repositories.length ? filtered.filter(book => book.repo === repository.repo) : filtered;
        const section = document.createElement("section");
        section.style.marginBottom = "24px";
        const heading = document.createElement("h2");
        heading.style.cssText = "font:16px Segoe UI,sans-serif;color:#dcecff;margin:12px 0 8px;text-shadow:0 1px 2px #000";
        heading.textContent = repository.repo + (repository.error ? " · UNAVAILABLE" : "");
        section.appendChild(heading);
        if (!repoBooks.length) {
          const blank = document.createElement("div");
          blank.className = "aero-empty";
          blank.textContent = repository.error ? `Could not list this repository: ${repository.error}` : "BLANK — no PDF books yet";
          section.appendChild(blank);
        } else {
          const BOOKS_PER_SHELF = 15;
          for (let i = 0; i < repoBooks.length; i += BOOKS_PER_SHELF) {
            const shelf = document.createElement("div");
            shelf.className = "aero-shelf";
            const shelfLabel = document.createElement("span");
            shelfLabel.className = "aero-shelf-label";
            shelfLabel.textContent = `${repository.repo} · Shelf ${Math.floor(i / BOOKS_PER_SHELF) + 1}`;
            shelf.appendChild(shelfLabel);
            for (const book of repoBooks.slice(i, i + BOOKS_PER_SHELF)) {
              const button = document.createElement("button");
              button.className = "aero-book";
              button.title = `${book.title} — stored in ${book.repo} (${book.path})`;
              attachBookThumbnail(button, book);
              button.addEventListener("click", () => openBook(book.url, book.title));
              shelf.appendChild(button);
            }
            section.appendChild(shelf);
          }
        }
        content.appendChild(section);
      }
      if (!repositories.length && !filtered.length) {
        const empty = document.createElement("div");
        empty.className = "aero-empty";
        empty.textContent = query ? `No books match “${search.value.trim()}”.` : "No PDF books found.";
        content.appendChild(empty);
      }
    }

    function drawUpload() {
      search.style.display = "none";

      content.innerHTML = `
        <div class="aero-upload-panel">
          <h2 style="font-weight:400;margin-top:0">Add books to your library</h2>
          <p class="aero-small">Files automatically go to the first configured repository with room under the 9.8 GB rollover target.</p>

          <label>GitHub write token</label>
          <input class="aero-field" data-token type="password"
            autocomplete="off" placeholder="Paste your GitHub write token">

          <label>Repository folder</label>
          <input class="aero-field" data-folder value="books" placeholder="books">

          <label>PDF files</label>
          <div class="aero-drop" data-drop>
            <strong>Drop PDF files here</strong>
            <p class="aero-small">or tap to browse your device</p>
            <input data-files type="file" accept="application/pdf,.pdf" multiple hidden>
          </div>

          <div data-file-list></div>
          <button type="button" data-upload>Upload to GitHub</button>
          <button type="button" class="aero-danger" data-burn style="margin-left:7px">🔥 BURN THIS SESSION</button>
          <p class="aero-status" data-upload-status aria-live="polite"></p>
          <p class="aero-small">Use a fine-grained GitHub token with Contents read/write access to all configured repositories. The token is used for this upload session and is not saved. GitHub may enforce repository and individual-file limits before the 9.8 GB rollover target.</p>
        </div>
      `;

      const tokenInput = content.querySelector("[data-token]");
      const folderInput = content.querySelector("[data-folder]");
      const fileInput = content.querySelector("[data-files]");
      const drop = content.querySelector("[data-drop]");
      const fileList = content.querySelector("[data-file-list]");
      const uploadStatus = content.querySelector("[data-upload-status]");
      const uploadButton = content.querySelector("[data-upload]");

      let selected = [];

      function addFiles(files) {
        for (const file of files) {
          if (!/\.pdf$/i.test(file.name)) continue;

          if (file.size > 20 * 1024 * 1024) {
            uploadStatus.textContent =
              `${file.name} is larger than 20 MB and was not added.`;
            continue;
          }

          if (!selected.some(x => x.name === file.name && x.size === file.size)) {
            selected.push(file);
          }
        }

        drawFiles();
      }

      function drawFiles() {
        fileList.innerHTML = "";

        selected.forEach((file, index) => {
          const row = document.createElement("div");
          row.className = "aero-file-row";

          const input = document.createElement("input");
          input.className = "aero-field";
          input.style.margin = "0";
          input.dataset.filename = String(index);
          input.value = file.name.replace(/\.pdf$/i, "");

          const remove = document.createElement("button");
          remove.type = "button";
          remove.textContent = "Remove";

          remove.addEventListener("click", () => {
            selected.splice(index, 1);
            drawFiles();
          });

          row.append(input, remove);
          fileList.appendChild(row);
        });
      }

      drop.addEventListener("click", () => fileInput.click());

      fileInput.addEventListener("change", () => {
        addFiles(fileInput.files);
        fileInput.value = "";
      });

      drop.addEventListener("dragover", event => {
        event.preventDefault();
        drop.style.background = "#405c74";
      });

      drop.addEventListener("dragleave", () => {
        drop.style.background = "#26394c";
      });

      drop.addEventListener("drop", event => {
        event.preventDefault();
        drop.style.background = "#26394c";
        addFiles(event.dataTransfer.files);
      });

      content.querySelector("[data-burn]").addEventListener("click", burnAeroData);

      uploadButton.addEventListener("click", async () => {
        const token = tokenInput.value.trim();
        const folder = folderInput.value.trim().replace(/^\/+|\/+$/g, "");

        if (!token) {
          uploadStatus.textContent = "Enter your GitHub write token first.";
          tokenInput.focus();
          return;
        }

        if (!selected.length) {
          uploadStatus.textContent = "Choose at least one PDF.";
          return;
        }

        uploadButton.disabled = true;
        tokenInput.disabled = true;

        try {
          const headers = {
            Authorization:`Bearer ${token}`,
            Accept:"application/vnd.github+json",
            "X-GitHub-Api-Version":"2022-11-28"
          };
          const repositories = getConfiguredRepos();
          if (!repositories.length) throw new Error("Configure at least one repository in bookmode.");
          const inspected = [];
          for (const repo of repositories) {
            uploadStatus.textContent = `Checking ${repo.repo}…`;
            try { inspected.push(await inspectRepository(repo, headers)); }
            catch (error) { inspected.push({ ...repo, usedBytes:REPO_LIMIT_BYTES, error:error.message }); }
          }
          if (inspected.every(repo => repo.error)) throw new Error("Could not access any configured repository. Check the token permissions and repository URLs.");
          for (let i = 0; i < selected.length; i++) {
            const file = selected[i];
            const nameInput = fileList.querySelector(`[data-filename="${i}"]`);
            const filename = (nameInput?.value || "").trim();
            if (!filename || /[\\/]/.test(filename) || filename === "." || filename === "..") throw new Error(`Invalid filename for ${file.name}.`);
            if (file.size > 20 * 1024 * 1024) throw new Error(`${file.name} is over 20 MB.`);
            const target = inspected.find(repo => !repo.error && repo.usedBytes + file.size <= REPO_LIMIT_BYTES);
            if (!target) throw new Error(`No configured repository has room for ${filename}.pdf under the 9.8 GB rollover target.`);
            const path = `${folder ? folder + "/" : ""}${filename}.pdf`;
            const encodedPath = path.split("/").map(encodeURIComponent).join("/");
            const endpoint = `${target.api}/contents/${encodedPath}`;
            let sha;
            const existing = await fetch(`${endpoint}?ref=${encodeURIComponent(target.branch)}`, { headers });
            if (existing.ok) sha = (await existing.json()).sha;
            else if (existing.status !== 404) throw new Error(`Could not check ${target.repo}/${path}: HTTP ${existing.status}`);
            uploadStatus.textContent = `Uploading ${i + 1} of ${selected.length} to ${target.repo}: ${filename}.pdf`;
            const bytes = new Uint8Array(await file.arrayBuffer());
            let binary = "";
            const chunk = 0x8000;
            for (let offset = 0; offset < bytes.length; offset += chunk) binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunk, bytes.length)));
            const payload = { message:`Add or update ${path} via Aero Reader`, content:btoa(binary), branch:target.branch };
            if (sha) payload.sha = sha;
            const response = await fetch(endpoint, { method:"PUT", headers:{ ...headers, "Content-Type":"application/json" }, body:JSON.stringify(payload) });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || `GitHub upload to ${target.repo} failed: HTTP ${response.status}`);
            if (!sha) target.usedBytes += file.size;
          }
          uploadStatus.textContent = "All books uploaded successfully across the configured repositories!";
          tokenInput.value = "";
          selected = [];
          drawFiles();
          setTimeout(openShelf, 1200);
        } catch (e) {
          uploadStatus.textContent = "Upload error: " + e.message;
          console.error("Aero upload error:", e);
        } finally {
          uploadButton.disabled = false;
          tokenInput.disabled = false;
        }
      });
    }

    library.querySelector('[data-tab="books"]').addEventListener("click", () => {
      search.style.display = "block";
      drawBooks();
    });

    library.querySelector('[data-tab="upload"]').addEventListener("click", drawUpload);
    search.addEventListener("input", drawBooks);

    drawBooks();
  }

  async function openShelf() {
    pdf = null;
    renderVersion++;

    toolbar.style.display = "flex";
    stage.style.display = "none";
    library.style.display = "block";
    backButton.style.display = "none";
    library.innerHTML = '<div class="aero-empty">Opening your bookshelf…</div>';

    try {
      const scan = await fetchRepoBooks();
      const onlineBooks = scan.books;
      bookshelfItems = onlineBooks;

      let cached = [];

      try {
        cached = await DB.all();
      } catch (_) {}

      const cachedUrls = new Set(
        cached
          .filter(x => Date.now() - x.lastRead <= EXPIRY_MS)
          .map(x => x.url)
      );

      const books = onlineBooks.map(book => ({
        ...book,
        cached:cachedUrls.has(book.url)
      }));

      renderBooks(
        books,
        `${books.length} PDFs across ${scan.repositories.length} repositories · ${cachedUrls.size} cached (maximum 10)`,
        scan.repositories
      );
    } catch (e) {
      let cached = [];

      try {
        cached = await DB.all();
      } catch (_) {}

      const valid = cached.filter(
        x => Date.now() - x.lastRead <= EXPIRY_MS
      );

      const offlineBooks = valid.map(x => ({
        title:x.title,
        url:x.url,
        path:x.title,
        cached:true
      }));

      renderBooks(
        offlineBooks,
        `Offline bookshelf · ${offlineBooks.length} cached PDFs · ${e.message}`
      );
    }
  }

  async function burnAeroData() {
    const ok = window.confirm(
      "BURN THIS SESSION?\n\nThis removes Aero's saved GitHub token, reading history and cached PDFs from this browser. It does not delete GitHub files, browser history, downloaded files or other browser data."
    );

    if (!ok) return;

    forgetToken();

    try {
      localStorage.removeItem(REPO_KEY);
      localStorage.removeItem(HISTORY_KEY);
      localStorage.removeItem("aero_preferences");
    } catch (_) {}

    pdf = null;
    currentUrl = "";
    renderVersion++;

    if (renderTask) {
      try {
        renderTask.cancel();
      } catch (_) {}
      renderTask = null;
    }

    try {
      await DB.burn();

      root.innerHTML = "";
      root.style.display = "flex";
      root.style.alignItems = "center";
      root.style.justifyContent = "center";

      const message = document.createElement("div");
      message.style.cssText =
        "color:#d8e6f2;font:15px Segoe UI;text-align:center;padding:25px";
      message.textContent = "🔥 Aero session burned. Local Aero data cleared.";

      root.appendChild(message);
    } catch (e) {
      alert(
        "Some cache data could not be deleted: " +
        e.message +
        "\nClose other Aero tabs and try again."
      );
    }
  }

  root.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const action = button.dataset.action;

    if (action === "back") {
      openShelf();
      return;
    }

    if (!pdf) return;

    if (action === "prev") {
      turnPage(-1);
      return;
    }

    if (action === "next") {
      turnPage(1);
      return;
    }

    if (action === "plus") {
      zoom = Math.min(zoom + 0.15, 3);
    } else if (action === "minus") {
      zoom = Math.max(zoom - 0.15, 0.4);
    } else {
      return;
    }

    renderPage();
  });

  wrap.addEventListener("click", event => {
    if (event.target.closest("a")) return;

    const rect = wrap.getBoundingClientRect();
    const x = event.clientX - rect.left;

    if (window.matchMedia("(max-width:520px)").matches) {
      turnPage(1);
    } else {
      turnPage(x < rect.width / 2 ? -1 : 1);
    }
  });

  pageInput.addEventListener("change", () => {
    if (!pdf) return;

    const n = Number(pageInput.value);
    if (!Number.isFinite(n)) return updateControls();

    pageNumber = Math.max(1, Math.min(pdf.numPages, Math.floor(n)));

    if (pageNumber > 1 && pageNumber % 2 === 1) {
      pageNumber--;
    }

    renderPage();
  });

  root.tabIndex = 0;

  root.addEventListener("keydown", event => {
    if (event.target.matches("input,button,a,textarea,select")) return;
    if (!pdf) return;

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        stage.scrollBy({ top:85, behavior:"smooth" });
        break;

      case "ArrowUp":
        event.preventDefault();
        stage.scrollBy({ top:-85, behavior:"smooth" });
        break;

      case "ArrowRight":
        event.preventDefault();
        turnPage(1);
        break;

      case "ArrowLeft":
        event.preventDefault();
        turnPage(-1);
        break;

      case "PageDown":
        event.preventDefault();
        stage.scrollBy({
          top:stage.clientHeight * 0.85,
          behavior:"smooth"
        });
        break;

      case "PageUp":
        event.preventDefault();
        stage.scrollBy({
          top:-stage.clientHeight * 0.85,
          behavior:"smooth"
        });
        break;

      case "Home":
        event.preventDefault();
        pageNumber = 1;
        renderPage();
        break;

      case "End":
        event.preventDefault();
        pageNumber = Math.max(1, pdf.numPages - 1);

        if (pageNumber > 1 && pageNumber % 2 === 1) {
          pageNumber--;
        }

        renderPage();
        break;
    }
  });

  stage.addEventListener("touchstart", event => {
    if (event.touches.length === 1) {
      touchStart = {
        x:event.touches[0].clientX,
        y:event.touches[0].clientY
      };
      pinchStart = null;
    } else if (event.touches.length === 2 && pdf) {
      const a = event.touches[0];
      const b = event.touches[1];

      pinchStart = {
        distance:Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        zoom
      };

      touchStart = null;
    }
  }, { passive:true });

  stage.addEventListener("touchmove", event => {
    if (event.touches.length !== 2 || !pinchStart || !pdf) return;

    const a = event.touches[0];
    const b = event.touches[1];
    const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

    const next = Math.max(
      0.4,
      Math.min(3, pinchStart.zoom * distance / pinchStart.distance)
    );

    if (Math.abs(next - zoom) > 0.08) {
      zoom = next;
      renderPage();
    }
  }, { passive:true });

  stage.addEventListener("touchend", event => {
    if (pinchStart) {
      if (event.touches.length < 2) pinchStart = null;
      return;
    }

    if (!touchStart || !pdf) return;

    const t = event.changedTouches[0];
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;

    touchStart = null;

    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) {
        turnPage(1);
      } else if (dx > 0) {
        turnPage(-1);
      }
    }
  }, { passive:true });

  updateControls();
  DB.clean().catch(() => {});

  if (repoUrl) {
    openShelf();
  } else if (pdfUrl) {
    openBook(pdfUrl, "Document");
  } else {
    loading.textContent = "No PDF URL provided.";
  }
})();
