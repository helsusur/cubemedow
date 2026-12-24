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
    .aero-book{position:relative;flex:0 0 100px;height:145px;margin:0;padding:0 0 22px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;overflow:hidden;color:#fff5dc;text-align:center;cursor:pointer;border:1px solid #ffffff70;border-radius:3px 5px 0 0;box-shadow:0 3px 8px #0009;background:var(--book-color,#37536a);writing-mode:horizontal-tb;transition:transform .15s,filter .15s}
    .aero-book:hover{transform:translateY(-8px);filter:brightness(1.12)}
    .aero-book canvas{display:block;width:100%;height:105px;object-fit:contain;background:#f4f1e9;box-shadow:0 2px 5px #0008}
    .aero-book-title{display:-webkit-box;width:100%;padding:0 4px;overflow:hidden;text-overflow:ellipsis;-webkit-line-clamp:2;-webkit-box-orient:vertical;font:11px Georgia,serif;line-height:1.2;overflow-wrap:anywhere}
    .aero-book:before{content:"";position:absolute;left:4px;right:4px;top:7px;height:2px;background:#ffffff6b;z-index:2;pointer-events:none}
    .aero-empty{padding:25px;color:#c7d6e5;text-align:center}
    .aero-upload-panel{max-width:720px;padding:18px;border:1px solid #61788d;border-radius:7px;background:#172634aa;box-shadow:inset 0 1px 0 #ffffff22}
    .aero-field{display:block;width:100%;margin:6px 0 13px;padding:10px;border:1px solid #8195a7;border-radius:4px;background:#edf3f8;color:#172331;font:13px "Segoe UI",sans-serif}
    .aero-drop{padding:30px 15px;margin:12px 0;text-align:center;border:2px dashed #91a8bd;border-radius:8px;background:#26394c;cursor:pointer}
    .aero-file-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;margin:8px 0;padding:9px;background:#26394c;border-radius:5px}
    .aero-small{font-size:11px;color:#b8c9d9;line-height:1.5}
    .aero-danger{background:linear-gradient(#a64b43,#61231f)!important;border-color:#d18a7e!important}
    .aero-app input[type=checkbox]{accent-color:#4e86b2}
    @media(max-width:520px){.aero-toolbar{padding:6px;gap:4px}.aero-stage{padding:10px}.aero-library{padding:13px}.aero-library-heading{font-size:21px}.aero-book{flex-basis:75px;height:125px}.aero-book canvas{height:85px}}
  `;

  script.parentNode.insertBefore(root, script);
  root.appendChild(style);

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
      dbPromise = new Promise((resolve,reject) => {
        if (!("indexedDB" in window)) return reject(new Error("IndexedDB unavailable"));
        const req = indexedDB.open(DB_NAME,DB_VERSION);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE,{keyPath:"url"});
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
        if (!item.lastRead || now-item.lastRead>EXPIRY_MS) await this.remove(item.url);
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
      if (!cached || Date.now()-cached.lastRead>EXPIRY_MS) {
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
      if (!blob.size) throw new Error("The PDF response was empty.");
      const title = decodeURIComponent(url.split("/").pop().split("?")[0] || "PDF");
      try { await DB.put({url,title,blob,lastRead:Date.now()}); }
      catch (e) { console.warn("Could not cache PDF:",e); }
      saveHistory(url,title);
      return new Uint8Array(await blob.arrayBuffer());
    } catch (error) {
      if (cached && Date.now()-cached.lastRead<=EXPIRY_MS) {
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
    root.querySelector('[data-action="prev"]').disabled = !pdf || pageNumber<=1;
    root.querySelector('[data-action="next"]').disabled = !pdf || pageNumber>=pdf.numPages;
  }

  async function goToDestination(destination) {
    if (!pdf || !destination) return;
    try {
      let dest = destination;
      if (typeof dest === "string") dest = await pdf.getDestination(dest);
      if (!dest || !dest[0]) return;
      pageNumber = (await pdf.getPageIndex(dest[0]))+1;
      await renderPage();
    } catch (e) { console.warn("PDF destination error:",e); }
  }

  async function buildLinks(page,viewport,version) {
    linkLayer.innerHTML = "";
    const annotations = await page.getAnnotations({intent:"display"});
    if (version!==renderVersion) return;
    for (const annotation of annotations) {
      if (annotation.subtype!=="Link" || !annotation.rect) continue;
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
        a.addEventListener("click",e => {
          e.preventDefault();
          goToDestination(annotation.dest);
        });
      } else continue;
      linkLayer.appendChild(a);
    }
  }

  async function renderPage() {
    if (!pdf) return;
    const version = ++renderVersion;
    if (renderTask) {
      try { renderTask.cancel(); } catch (_) {}
      renderTask = null;
    }
    loading.style.display = "block";
    loading.textContent = "Rendering page…";
    linkLayer.innerHTML = "";
    try {
      const page = await pdf.getPage(pageNumber);
      if (version!==renderVersion) return;
      const viewport = page.getViewport({scale:zoom});
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      wrap.style.width = `${viewport.width}px`;
      wrap.style.height = `${viewport.height}px`;
      linkLayer.style.width = `${viewport.width}px`;
      linkLayer.style.height = `${viewport.height}px`;
      renderTask = page.render({canvasContext:ctx,viewport});
      await renderTask.promise;
      if (version!==renderVersion) return;
      await buildLinks(page,viewport,version);
      if (version!==renderVersion) return;
      wrap.style.display = "block";
      loading.style.display = "none";
      updateControls();
    } catch (e) {
      if (e.name==="RenderingCancelledException" || version!==renderVersion) return;
      loading.textContent = "Unable to render page: " + e.message;
      console.error("Aero render error:",e);
    }
  }
    async function openBook(url,title) {
    currentUrl = url;
    pdf = null;
    pageNumber = 1;
    zoom = 1;
    renderVersion++;
    wrap.style.display = "none";
    linkLayer.innerHTML = "";
    library.style.display = "none";
    stage.style.display = "flex";
    toolbar.style.display = "flex";
    backButton.style.display = repoUrl ? "inline-block" : "none";
    loading.style.display = "block";
    loading.textContent = `Loading ${title || "document"}…`;
    updateControls();
    try {
      await loadPdfJs();
      const data = await getPdfBytes(url);
      const task = window.pdfjsLib.getDocument({data});
      pdf = await task.promise;
      updateControls();
      await renderPage();
    } catch (e) {
      loading.textContent = "Could not load PDF: " + e.message;
      console.error("Aero PDF error:",e);
    }
  }

  function parseRepo(url) {
    const match = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/?#]+)/i);
    if (!match) throw new Error("bookmode must be a GitHub repository URL.");
    return {owner:match[1],repo:match[2].replace(/\.git$/,"")};
  }

  async function fetchRepoBooks() {
    const {owner,repo} = parseRepo(repoUrl);
    const api = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const response = await fetch(api);
    if (!response.ok) throw new Error(`GitHub repository request failed: HTTP ${response.status}`);
    const info = await response.json();
    const treeResponse = await fetch(`${api}/git/trees/${encodeURIComponent(info.default_branch)}?recursive=1`);
    if (!treeResponse.ok) throw new Error(`GitHub file listing failed: HTTP ${treeResponse.status}`);
    const tree = await treeResponse.json();
    if (tree.truncated) console.warn("GitHub returned a truncated repository listing.");
    return (tree.tree || [])
      .filter(item => item.type==="blob" && /\.pdf$/i.test(item.path))
      .map(item => ({
        title:item.path.split("/").pop().replace(/\.pdf$/i,""),
        path:item.path,
        url:`https://raw.githubusercontent.com/${owner}/${repo}/${info.default_branch}/${item.path.split("/").map(encodeURIComponent).join("/")}`
      }));
  }

  // Cache thumbnail jobs so multiple redraws don't download/render a PDF repeatedly.
  const thumbnailJobs = new Map();

  async function createBookThumbnail(book,coverCanvas) {
    const context = coverCanvas.getContext("2d");

    function placeholder(message) {
      context.fillStyle = "#f2f2f2";
      context.fillRect(0,0,coverCanvas.width,coverCanvas.height);
      context.fillStyle = "#555";
      context.font = "11px Segoe UI";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(message,coverCanvas.width/2,coverCanvas.height/2);
    }

    placeholder("Loading preview…");

    try {
      let job = thumbnailJobs.get(book.url);

      if (!job) {
        job = (async () => {
          await loadPdfJs();

          // Fetch PDF bytes directly, then let PDF.js render its first page.
          const bytes = await getPdfBytes(book.url);
          const task = window.pdfjsLib.getDocument({data:bytes});
          const document = await task.promise;

          try {
            const page = await document.getPage(1);
            const base = page.getViewport({scale:1});
            const scale = Math.min(176/base.width,220/base.height);
            const viewport = page.getViewport({scale});

            const temp = document.createElement("canvas");
            temp.width = Math.max(1,Math.ceil(viewport.width));
            temp.height = Math.max(1,Math.ceil(viewport.height));

            const tempContext = temp.getContext("2d",{alpha:false});
            tempContext.fillStyle = "#fff";
            tempContext.fillRect(0,0,temp.width,temp.height);

            await page.render({
              canvasContext:tempContext,
              viewport
            }).promise;

            return temp;
          } finally {
            await document.destroy();
          }
        })();

        thumbnailJobs.set(book.url,job);
      }

      const rendered = await job;
      context.fillStyle = "#fff";
      context.fillRect(0,0,coverCanvas.width,coverCanvas.height);

      const scale = Math.min(
        coverCanvas.width/rendered.width,
        coverCanvas.height/rendered.height
      );
      const width = rendered.width*scale;
      const height = rendered.height*scale;

      context.drawImage(
        rendered,
        (coverCanvas.width-width)/2,
        (coverCanvas.height-height)/2,
        width,
        height
      );
    } catch (error) {
      thumbnailJobs.delete(book.url);
      placeholder("Preview unavailable");
      console.warn("Aero thumbnail error:",book.title,error);
    }
  }

  function normalizeSearchText(value) {
    return String(value || "")
      .toLocaleLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g,"")
      .replace(/[^a-z0-9]+/g," ")
      .trim();
  }

  function editDistance(a,b) {
    if (a===b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;

    let previous = Array.from({length:b.length+1},(_,i)=>i);

    for (let i=1;i<=a.length;i++) {
      const current = [i];

      for (let j=1;j<=b.length;j++) {
        current[j] = Math.min(
          current[j-1]+1,
          previous[j]+1,
          previous[j-1]+(a[i-1]===b[j-1] ? 0 : 1)
        );
      }
      previous = current;
    }

    return previous[b.length];
  }

  function fuzzyBookScore(query,book) {
    const q = normalizeSearchText(query);
    if (!q) return 1;

    const combined = normalizeSearchText(
      `${book.title || ""} ${book.path || ""}`
    );

    if (combined.includes(q)) {
      return 1000-Math.max(0,combined.length-q.length);
    }

    const queryWords = q.split(/\s+/).filter(Boolean);
    const candidateWords = combined.split(/\s+/).filter(Boolean);
    if (!queryWords.length || !candidateWords.length) return 0;

    let total = 0;

    for (const word of queryWords) {
      let best = 0;

      for (const candidate of candidateWords) {
        let score = 0;

        if (candidate===word) score = 120;
        else if (candidate.startsWith(word)) score = 95;
        else if (candidate.includes(word)) score = 75;
        else {
          const distance = editDistance(word,candidate);
          const allowed = word.length<=4
            ? 1
            : Math.max(1,Math.floor(word.length*0.3));

          if (distance<=allowed) score = 65-distance*12;
        }

        best = Math.max(best,score);
      }

      if (!best) return 0;
      total += best;
    }

    return total/queryWords.length;
  }

  function renderBooks(books,status) {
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
    let thumbnailObserver = null;

    function drawBooks() {
      if (thumbnailObserver) {
        thumbnailObserver.disconnect();
        thumbnailObserver = null;
      }

      const query = search.value.trim();
      const filtered = books
        .map(book => ({
          book,
          score:fuzzyBookScore(query,book)
        }))
        .filter(item => item.score>0)
        .sort((a,b)=>b.score-a.score)
        .map(item=>item.book);

      content.innerHTML = "";

      const count = document.createElement("div");
      count.className = "aero-status";
      count.textContent = `${filtered.length} of ${books.length} books`;
      content.appendChild(count);

      if (!filtered.length) {
        const empty = document.createElement("div");
        empty.className = "aero-empty";
        empty.textContent = query
          ? `No close matches for “${query}”.`
          : "No PDF books found in this repository.";
        content.appendChild(empty);
        return;
      }

      if ("IntersectionObserver" in window) {
        thumbnailObserver = new IntersectionObserver(entries => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;

            thumbnailObserver.unobserve(entry.target);
            createBookThumbnail(
              entry.target._aeroBook,
              entry.target._aeroCover
            );
          }
        },{
          root:library,
          rootMargin:"300px"
        });
      }

      for (let i=0;i<filtered.length;i+=6) {
        const shelf = document.createElement("div");
        shelf.className = "aero-shelf";
        const shelfButtons = [];

        for (const book of filtered.slice(i,i+6)) {
          const button = document.createElement("button");
          button.className = "aero-book";
          button.title = book.path || book.url;

          button.style.setProperty(
            "--book-color",
            ["#71433c","#315a70","#5e5034","#485a43","#59446b","#814d34"][
              Math.floor(Math.random()*6)
            ]
          );

          const cover = document.createElement("canvas");
          cover.width = 176;
          cover.height = 220;
          cover.setAttribute(
            "aria-label",
            `First-page preview of ${book.title || "PDF"}`
          );

          const title = document.createElement("span");
          title.className = "aero-book-title";
          title.textContent = book.title || "PDF";

          button.append(cover,title);
          button._aeroBook = book;
          button._aeroCover = cover;

          button.addEventListener("click",()=>{
            openBook(book.url,book.title);
          });

          shelf.appendChild(button);
          shelfButtons.push(button);
        }

        // Attach shelf first, then observe its books.
        content.appendChild(shelf);

        for (const button of shelfButtons) {
          if (thumbnailObserver) {
            thumbnailObserver.observe(button);
          } else {
            createBookThumbnail(
              button._aeroBook,
              button._aeroCover
            );
          }
        }
      }
    }

    function drawUpload() {
      search.style.display = "none";
      content.innerHTML = `
        <div class="aero-upload-panel">
          <h2 style="font-weight:400;margin-top:0">Add books to your library</h2>
          <p class="aero-small">Files will be committed to the repository configured in bookmode.</p>
          <label>GitHub fine-grained token</label>
          <input class="aero-field" data-token type="password" autocomplete="off" placeholder="github_pat_…">
          <label><input type="checkbox" data-remember checked> Remember login on this device</label>
          <div style="margin:8px 0 14px">
            <button type="button" data-forget>Forget saved login</button>
          </div>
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
          <p class="aero-small">Use a fine-grained token limited to this repository with Contents read/write permission. Browser storage is not encrypted. Anyone with access to this browser profile may be able to retrieve a remembered token.</p>
        </div>
      `;

      const tokenInput = content.querySelector("[data-token]");
      const remember = content.querySelector("[data-remember]");
      const folderInput = content.querySelector("[data-folder]");
      const fileInput = content.querySelector("[data-files]");
      const drop = content.querySelector("[data-drop]");
      const fileList = content.querySelector("[data-file-list]");
      const uploadStatus = content.querySelector("[data-upload-status]");
      const uploadButton = content.querySelector("[data-upload]");
      let selected = [];

      tokenInput.value = getToken();

      content.querySelector("[data-forget]").addEventListener("click",()=>{
        forgetToken();
        tokenInput.value = "";
        uploadStatus.textContent = "Saved login forgotten.";
      });

      function addFiles(files) {
        for (const file of files) {
          if (!/\.pdf$/i.test(file.name)) continue;
          if (!selected.some(x=>x.name===file.name && x.size===file.size)) {
            selected.push(file);
          }
        }
        drawFiles();
      }

      function drawFiles() {
        fileList.innerHTML = "";

        selected.forEach((file,index)=>{
          const row = document.createElement("div");
          row.className = "aero-file-row";

          const input = document.createElement("input");
          input.className = "aero-field";
          input.style.margin = "0";
          input.dataset.filename = String(index);
          input.value = file.name.replace(/\.pdf$/i,"");

          const remove = document.createElement("button");
          remove.type = "button";
          remove.textContent = "Remove";
          remove.addEventListener("click",()=>{
            selected.splice(index,1);
            drawFiles();
          });

          row.append(input,remove);
          fileList.appendChild(row);
        });
      }

      drop.addEventListener("click",()=>fileInput.click());
      fileInput.addEventListener("change",()=>{
        addFiles(fileInput.files);
        fileInput.value = "";
      });
      drop.addEventListener("dragover",e=>{
        e.preventDefault();
        drop.style.background = "#405c74";
      });
      drop.addEventListener("dragleave",()=>{
        drop.style.background = "#26394c";
      });
      drop.addEventListener("drop",e=>{
        e.preventDefault();
        drop.style.background = "#26394c";
        addFiles(e.dataTransfer.files);
      });

      content.querySelector("[data-burn]").addEventListener("click",burnAeroData);

      uploadButton.addEventListener("click",async()=>{
        const token = tokenInput.value.trim();
        const folder = folderInput.value.trim().replace(/^\/+|\/+$/g,"");

        if (!token) {
          uploadStatus.textContent = "Enter your GitHub token first.";
          return;
        }
        if (!selected.length) {
          uploadStatus.textContent = "Choose at least one PDF.";
          return;
        }

        if (remember.checked) {
          if (!saveToken(token)) {
            uploadStatus.textContent = "Could not save login in browser storage.";
            return;
          }
        } else forgetToken();

        uploadButton.disabled = true;

        try {
          const {owner,repo} = parseRepo(repoUrl);
          const headers = {
            Authorization:`Bearer ${token}`,
            Accept:"application/vnd.github+json",
            "X-GitHub-Api-Version":"2022-11-28"
          };

          const repoResponse = await fetch(
            `https://api.github.com/repos/${owner}/${repo}`,
            {headers}
          );

          if (!repoResponse.ok) {
            throw new Error(`Repository access failed: HTTP ${repoResponse.status}`);
          }

          const repoInfo = await repoResponse.json();
          const branch = repoInfo.default_branch;

          for (let i=0;i<selected.length;i++) {
            const file = selected[i];
            const nameInput = fileList.querySelector(`[data-filename="${i}"]`);
            const filename = (nameInput?.value || "").trim();

            if (!filename || /[\\/]/.test(filename) || filename==="." || filename==="..") {
              throw new Error(`Invalid filename for ${file.name}.`);
            }

            if (file.size>20*1024*1024) {
              throw new Error(`${file.name} is over 20 MB. This uploader is limited to 20 MB per PDF.`);
            }

            const path = `${folder ? folder+"/" : ""}${filename}.pdf`;
            const encodedPath = path.split("/").map(encodeURIComponent).join("/");

            const existing = await fetch(
              `https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,
              {headers}
            );

            if (existing.ok) {
              throw new Error(`${path} already exists. Choose a different filename.`);
            }
            if (existing.status!==404) {
              throw new Error(`Could not check ${path}: HTTP ${existing.status}`);
            }

            uploadStatus.textContent = `Uploading ${i+1} of ${selected.length}: ${filename}.pdf`;

            const bytes = new Uint8Array(await file.arrayBuffer());
            let binary = "";
            const chunk = 0x8000;

            for (let offset=0;offset<bytes.length;offset+=chunk) {
              binary += String.fromCharCode(
                ...bytes.subarray(offset,Math.min(offset+chunk,bytes.length))
              );
            }

            const response = await fetch(
              `https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}`,
              {
                method:"PUT",
                headers:{...headers,"Content-Type":"application/json"},
                body:JSON.stringify({
                  message:`Add book: ${filename}.pdf`,
                  content:btoa(binary),
                  branch
                })
              }
            );

            if (!response.ok) {
              const details = await response.json().catch(()=>({}));
              throw new Error(details.message || `Upload failed: HTTP ${response.status}`);
            }
          }

          uploadStatus.textContent = "All books uploaded successfully!";
          selected = [];
          drawFiles();
          setTimeout(openShelf,1200);
        } catch (e) {
          uploadStatus.textContent = "Upload error: " + e.message;
          console.error("Aero upload error:",e);
        } finally {
          uploadButton.disabled = false;
        }
      });
    }

    library.querySelector('[data-tab="books"]').addEventListener("click",()=>{
      search.style.display = "block";
      drawBooks();
    });

    library.querySelector('[data-tab="upload"]').addEventListener("click",()=>{
      if (thumbnailObserver) {
        thumbnailObserver.disconnect();
        thumbnailObserver = null;
      }
      drawUpload();
    });

    search.addEventListener("input",drawBooks);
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
      const onlineBooks = await fetchRepoBooks();
      bookshelfItems = onlineBooks;

      let cached = [];
      try { cached = await DB.all(); } catch (_) {}

      const cachedUrls = new Set(
        cached
          .filter(x=>Date.now()-x.lastRead<=EXPIRY_MS)
          .map(x=>x.url)
      );

      const books = onlineBooks.map(b=>({
        ...b,
        cached:cachedUrls.has(b.url)
      }));

      renderBooks(
        books,
        `${books.length} PDFs · ${cachedUrls.size} cached for offline reading`
      );
    } catch (e) {
      let cached = [];
      try { cached = await DB.all(); } catch (_) {}

      const valid = cached.filter(x=>Date.now()-x.lastRead<=EXPIRY_MS);
      const offlineBooks = valid.map(x=>({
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
      try { renderTask.cancel(); } catch (_) {}
      renderTask = null;
    }

    try {
      await DB.burn();
      root.innerHTML = "";
      root.style.display = "flex";
      root.style.alignItems = "center";
      root.style.justifyContent = "center";

      const message = document.createElement("div");
      message.style.cssText = "color:#d8e6f2;font:15px Segoe UI;text-align:center;padding:25px";
      message.textContent = "🔥 Aero session burned. Local Aero data cleared.";
      root.appendChild(message);
    } catch (e) {
      alert("Some cache data could not be deleted: " + e.message + "\nClose other Aero tabs and try again.");
    }
  }

  root.addEventListener("click",event=>{
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const action = button.dataset.action;

    if (action==="back") {
      openShelf();
      return;
    }

    if (!pdf) return;

    if (action==="prev" && pageNumber>1) pageNumber--;
    else if (action==="next" && pageNumber<pdf.numPages) pageNumber++;
    else if (action==="plus") zoom = Math.min(zoom+.15,3);
    else if (action==="minus") zoom = Math.max(zoom-.15,.4);
    else return;

    renderPage();
  });

  pageInput.addEventListener("change",()=>{
    if (!pdf) return;

    const n = Number(pageInput.value);
    if (!Number.isFinite(n)) return updateControls();

    pageNumber = Math.max(1,Math.min(pdf.numPages,Math.floor(n)));
    renderPage();
  });

  root.tabIndex = 0;

  root.addEventListener("keydown",event=>{
    if (event.target.matches("input,button,a,textarea,select")) return;
    if (!pdf) return;

    switch(event.key) {
      case "ArrowDown":
        event.preventDefault();
        stage.scrollBy({top:85,behavior:"smooth"});
        break;
      case "ArrowUp":
        event.preventDefault();
        stage.scrollBy({top:-85,behavior:"smooth"});
        break;
      case "ArrowRight":
        event.preventDefault();
        if (pageNumber<pdf.numPages) {
          pageNumber++;
          renderPage();
        }
        break;
      case "ArrowLeft":
        event.preventDefault();
        if (pageNumber>1) {
          pageNumber--;
          renderPage();
        }
        break;
      case "PageDown":
        event.preventDefault();
        stage.scrollBy({top:stage.clientHeight*.85,behavior:"smooth"});
        break;
      case "PageUp":
        event.preventDefault();
        stage.scrollBy({top:-stage.clientHeight*.85,behavior:"smooth"});
        break;
      case "Home":
        event.preventDefault();
        pageNumber=1;
        renderPage();
        break;
      case "End":
        event.preventDefault();
        pageNumber=pdf.numPages;
        renderPage();
        break;
    }
  });

  stage.addEventListener("touchstart",event=>{
    if (event.touches.length===1) {
      touchStart={
        x:event.touches[0].clientX,
        y:event.touches[0].clientY
      };
      pinchStart=null;
    } else if (event.touches.length===2 && pdf) {
      const a=event.touches[0],b=event.touches[1];
      pinchStart={
        distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),
        zoom
      };
      touchStart=null;
    }
  },{passive:true});

  stage.addEventListener("touchmove",event=>{
    if (event.touches.length!==2 || !pinchStart || !pdf) return;

    const a=event.touches[0],b=event.touches[1];
    const distance=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
    const next=Math.max(
      .4,
      Math.min(3,pinchStart.zoom*distance/pinchStart.distance)
    );

    if (Math.abs(next-zoom)>.08) {
      zoom=next;
      renderPage();
    }
  },{passive:true});

  stage.addEventListener("touchend",event=>{
    if (pinchStart) {
      if (event.touches.length<2) pinchStart=null;
      return;
    }

    if (!touchStart || !pdf) return;

    const t=event.changedTouches[0];
    const dx=t.clientX-touchStart.x;
    const dy=t.clientY-touchStart.y;
    touchStart=null;

    if (Math.abs(dx)>70 && Math.abs(dx)>Math.abs(dy)*1.4) {
      if (dx<0 && pageNumber<pdf.numPages) pageNumber++;
      else if (dx>0 && pageNumber>1) pageNumber--;
      else return;

      renderPage();
    }
  },{passive:true});

  updateControls();

  DB.clean().catch(()=>{});

  if (repoUrl) {
    openShelf();
  } else if (pdfUrl) {
    openBook(pdfUrl,"Document");
  } else {
    loading.textContent = "No PDF URL provided.";
  }
})();
