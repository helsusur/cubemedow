(() => {
  "use strict";

  const script = document.currentScript;
  if (!script || script.dataset.aeroLoaded) return;
  script.dataset.aeroLoaded = "1";

  const PDFJS = "3.11.174";
  const DB_NAME = "AeroReaderCache";
  const STORE = "books";
  const TOKEN_KEY = "aero_github_token";
  const HISTORY_KEY = "aero_reading_history";
  const EXPIRY = 30 * 24 * 60 * 60 * 1000;

  const pdfUrl = script.getAttribute("filesrc") || "";
  const mode = (script.getAttribute("bookmode") || "null").trim();
  const repoUrl = mode.toLowerCase() === "null" ? "" : mode;

  function dimension(value, keyword, fallback) {
    if (value === keyword) return fallback;
    const n = parseFloat(value);
    return Number.isFinite(n) && n > 0 ? `${n}px` : fallback;
  }

  const root = document.createElement("div");
  root.className = "aero-app";
  root.style.width = dimension(script.getAttribute("width") || "devicewidth", "devicewidth", "100%");
  root.style.height = dimension(script.getAttribute("height") || "750", "deviceheight", "100vh");

  const style = document.createElement("style");
  style.textContent = `
    .aero-app{
      position:relative;display:flex;flex-direction:column;overflow:hidden;
      box-sizing:border-box;font-family:"Segoe UI",Tahoma,sans-serif;
      color:#edf5ff;background:#171c25;border:1px solid #65788c;
      border-radius:7px;box-shadow:inset 0 1px 0 #ffffff38,0 5px 18px #0006;
      isolation:isolate
    }
    .aero-app *{box-sizing:border-box}
    .aero-toolbar{
      min-height:47px;padding:7px 11px;display:flex;align-items:center;
      justify-content:space-between;gap:10px;flex-shrink:0;
      background:linear-gradient(180deg,#53677b,#263849 14%,#172532 48%,#101923 50%,#273a4c);
      border-bottom:1px solid #080e15;box-shadow:inset 0 1px 0 #ffffff52
    }
    .aero-controls,.aero-zoom{display:flex;align-items:center;gap:7px}
    .aero-app button{
      min-width:29px;min-height:28px;padding:4px 9px;color:#f3f7fc;
      font:12px "Segoe UI",sans-serif;cursor:pointer;
      border:1px solid #8195a7;border-radius:4px;
      background:linear-gradient(180deg,#60798e,#354d62 45%,#1d3041 52%,#405b72);
      box-shadow:inset 0 1px 0 #ffffff59,0 1px 2px #0008;text-shadow:0 1px 2px #000
    }
    .aero-app button:hover{
      background:linear-gradient(180deg,#8ca9bf,#49677e 48%,#2b455b);
      border-color:#c1d9eb
    }
    .aero-app button:disabled{opacity:.4;cursor:default}
    .aero-app button:focus-visible,.aero-app input:focus-visible{
      outline:2px solid #9bd5ff;outline-offset:2px
    }
    .aero-page{display:flex;align-items:center;gap:5px;font-size:12px;white-space:nowrap}
    .aero-page input{
      width:46px;height:25px;padding:2px 4px;color:#172331;
      text-align:center;border:1px solid #9aabba;border-radius:3px;
      background:linear-gradient(#fff,#dce5ed)
    }
    .aero-total{opacity:.85}
    .aero-zoom-label{min-width:40px;text-align:center;font-size:12px}
    .aero-stage{
      position:relative;flex:1;min-height:0;overflow:auto;padding:24px;
      display:flex;align-items:flex-start;justify-content:center;
      background:radial-gradient(ellipse at 50% 0%,#6787a02e,transparent 65%),
      linear-gradient(135deg,#252d38,#111720 70%);
      overscroll-behavior:contain;touch-action:pan-x pan-y
    }
    .aero-loading{
      position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);
      color:#c5d4e2;font-size:13px;text-shadow:0 1px 3px #000;
      white-space:nowrap;z-index:10
    }

    /* BOOKSHELF */
    .aero-library{
      flex:1;min-height:0;overflow:auto;padding:25px;
      background:radial-gradient(ellipse at 50% 0%,#7595b53b,transparent 65%),
      linear-gradient(145deg,#26394c,#101720)
    }
    .aero-library-heading{
      font-size:25px;font-weight:300;margin:0 0 18px;
      text-shadow:0 2px 5px #000
    }
    .aero-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:15px}
    .aero-status{
      margin:0 0 16px;font-size:12px;color:#c1d0df;overflow-wrap:anywhere
    }
    .aero-shelf{
      min-height:225px;padding:12px 16px 0;margin:0 0 38px;
      display:flex;align-items:flex-end;gap:13px;overflow-x:auto;
      background:linear-gradient(90deg,#55371f,#98683c 15%,#754624 50%,#a77748 85%,#4c301d);
      border:1px solid #c49a6b;border-bottom:12px solid #422919;
      border-radius:4px;box-shadow:0 10px 15px #0009,inset 0 2px 5px #ffffff38
    }

    /* ACTUAL PDF COVER THUMBNAILS */
    .aero-book{
      position:relative;flex:0 0 145px;height:205px;margin:0;padding:7px;
      display:flex;flex-direction:column;align-items:center;justify-content:flex-start;
      gap:6px;overflow:hidden;color:#fff5dc;font:12px "Segoe UI",sans-serif;
      text-align:center;text-shadow:0 1px 2px #000;cursor:pointer;
      border:1px solid #ffffff50;border-radius:5px 5px 0 0;
      box-shadow:inset 0 1px 5px #ffffff26,0 3px 5px #0007;
      background:linear-gradient(145deg,#53677b,#263849);
      writing-mode:horizontal-tb;transition:transform .15s,filter .15s
    }
    .aero-book:hover{transform:translateY(-8px);filter:brightness(1.2)}
    .aero-book img{
      display:block;width:100%;height:158px;object-fit:contain;
      background:#fff;border-radius:2px
    }
    .aero-book-title{
      width:100%;overflow:hidden;white-space:nowrap;
      text-overflow:ellipsis;font-weight:600
    }
    .aero-book-loading{
      width:100%;height:158px;display:flex;align-items:center;
      justify-content:center;background:#26394c;color:#dce8f2;font-size:12px
    }
    .aero-empty{padding:25px;color:#c7d6e5;text-align:center}

    /* UPLOAD */
    .aero-upload-panel{
      max-width:720px;padding:18px;border:1px solid #61788d;
      border-radius:7px;background:#172634aa;box-shadow:inset 0 1px 0 #ffffff22
    }
    .aero-field{
      display:block;width:100%;margin:6px 0 13px;padding:10px;
      border:1px solid #8195a7;border-radius:4px;
      background:#edf3f8;color:#172331;font:13px "Segoe UI",sans-serif
    }
    .aero-drop{
      padding:30px 15px;margin:12px 0;text-align:center;
      border:2px dashed #91a8bd;border-radius:8px;background:#26394c;cursor:pointer
    }
    .aero-file-row{
      display:grid;grid-template-columns:minmax(0,1fr) auto;
      gap:8px;align-items:center;margin:8px 0;padding:9px;
      background:#26394c;border-radius:5px
    }
    .aero-small{font-size:11px;color:#b8c9d9;line-height:1.5}
    .aero-danger{
      background:linear-gradient(#a64b43,#61231f)!important;
      border-color:#d18a7e!important
    }
    .aero-app input[type=checkbox]{accent-color:#4e86b2}

    /* TWO-PAGE READER */
    .aero-book-spread{
      position:relative;display:flex;flex:none;align-items:stretch;
      gap:0;line-height:0;transform-style:preserve-3d;
      perspective:1800px;box-shadow:0 10px 28px #000b,0 0 0 1px #ffffff30;
      isolation:isolate;cursor:pointer
    }
    .aero-book-page{
      position:relative;flex:0 0 50%;min-width:0;overflow:hidden;
      background:#fff;box-shadow:inset 0 0 12px #0002
    }
    .aero-book-page:first-child{box-shadow:inset -9px 0 12px -10px #0008}
    .aero-book-page:last-child{box-shadow:inset 9px 0 12px -10px #0008}
    .aero-book-page canvas{display:block;background:#fff}
    .aero-links{position:absolute;inset:0;z-index:5;pointer-events:none}
    .aero-links a{
      position:absolute;display:block;pointer-events:auto;cursor:pointer;
      background:transparent
    }
    .aero-links a:hover{background:#4a9bd51c;outline:1px solid #65b9f5a6}
    .aero-book-spread:after{
      content:"";position:absolute;z-index:4;top:0;bottom:0;left:50%;
      width:12px;transform:translateX(-50%);pointer-events:none;
      background:linear-gradient(90deg,#0002,#fff6 48%,#0002)
    }
    .aero-flip-sheet{
      position:absolute;z-index:8;top:0;bottom:0;width:50%;left:50%;
      transform-origin:left center;transform-style:preserve-3d;
      pointer-events:none;background:#fff;box-shadow:0 0 18px #0005
    }
    .aero-flip-sheet.turning{animation:aero-page-turn .52s ease-in-out forwards}
    @keyframes aero-page-turn{
      0%{transform:rotateY(0)}
      45%{box-shadow:-12px 0 22px #0006}
      100%{transform:rotateY(-180deg);box-shadow:0 0 0 #0000}
    }

    @media(max-width:520px){
      .aero-toolbar{padding:6px;gap:4px}
      .aero-stage{justify-content:flex-start;overflow-x:hidden;padding:10px 0 10px 8px}
      .aero-library{padding:13px}
      .aero-library-heading{font-size:21px}
      .aero-book{flex-basis:125px;height:185px}
      .aero-book img,.aero-book-loading{height:138px}
      .aero-book-spread{
        width:130vw;max-width:none;transform:translateX(-2vw)
      }
      .aero-flip-sheet{display:none}
    }
    @media(min-width:521px){
      .aero-book-spread{max-width:calc(100% - 8px)}
    }
  `;

  script.parentNode.insertBefore(root, script);

  let dbPromise = null;
  let pdf = null;
  let pageNumber = 1;
  let zoom = 1;
  let renderVersion = 0;
  let renderTask = null;
  let isTurning = false;
  let touchStart = null;
  let pinchStart = null;

  const DB = {
    open() {
      if (dbPromise) return dbPromise;
      dbPromise = new Promise((resolve,reject) => {
        const req = indexedDB.open(DB_NAME,1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(STORE)) {
            req.result.createObjectStore(STORE,{keyPath:"url"});
          }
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
      for (const item of items) {
        if (!item.lastRead || Date.now()-item.lastRead > EXPIRY) {
          await this.remove(item.url);
        }
      }
    },
    async burn() {
      if (dbPromise) {
        try {(await dbPromise).close();} catch (_) {}
        dbPromise = null;
      }
      await new Promise((resolve,reject) => {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = resolve;
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error("Close other Aero tabs first."));
      });
    }
  };

  function getToken() {
    try {return localStorage.getItem(TOKEN_KEY) || "";} catch (_) {return "";}
  }

  function saveToken(token) {
    try {localStorage.setItem(TOKEN_KEY,token);return true;} catch (_) {return false;}
  }

  function forgetToken() {
    try {localStorage.removeItem(TOKEN_KEY);} catch (_) {}
  }

  function getHistory() {
    try {return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");}
    catch (_) {return [];}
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
        s.src = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS}/pdf.min.js`;
        s.onload = resolve;
        s.onerror = () => reject(new Error("Could not load PDF.js."));
        document.head.appendChild(s);
      });
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS}/pdf.worker.min.js`;
  }

  async function getPdfBytes(url) {
    let cached = null;
    try {cached = await DB.get(url);} catch (_) {}

    if (!navigator.onLine) {
      if (!cached || Date.now()-cached.lastRead > EXPIRY) {
        throw new Error("This PDF is not available offline.");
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
      if (!blob.size) throw new Error("The PDF was empty.");
      const title = decodeURIComponent(url.split("/").pop().split("?")[0] || "PDF");
      try {await DB.put({url,title,blob,lastRead:Date.now()});} catch (_) {}
      saveHistory(url,title);
      return new Uint8Array(await blob.arrayBuffer());
    } catch (error) {
      if (cached && Date.now()-cached.lastRead <= EXPIRY) {
        cached.lastRead = Date.now();
        await DB.put(cached);
        return new Uint8Array(await cached.blob.arrayBuffer());
      }
      throw error;
    }
  }

  /* GENERATE A REAL THUMBNAIL FROM PAGE ONE OF A PDF */
  async function createBookThumbnail(url) {
    try {
      await loadPdfJs();

      let bytes;
      try {
        const cached = await DB.get(url);
        if (cached && cached.blob && Date.now()-cached.lastRead <= EXPIRY) {
          bytes = new Uint8Array(await cached.blob.arrayBuffer());
        }
      } catch (_) {}

      if (!bytes) {
        const response = await fetch(url);
        if (!response.ok) throw new Error("Could not fetch PDF for thumbnail.");
        bytes = new Uint8Array(await response.arrayBuffer());
      }

      const task = window.pdfjsLib.getDocument({data:bytes});
      const pdfDocument = await task.promise;
      const page = await pdfDocument.getPage(1);
      const viewport = page.getViewport({scale:0.45});

      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");

      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);

      await page.render({
        canvasContext:context,
        viewport
      }).promise;

      const image = canvas.toDataURL("image/jpeg",0.82);
      await pdfDocument.destroy();
      return image;
    } catch (error) {
      console.warn("Aero thumbnail error:",error);
      return "";
    }
  }

  root.innerHTML = `
    <div class="aero-toolbar">
      <div class="aero-controls">
        <button data-action="back" title="Bookshelf" style="display:none">▤</button>
        <button data-action="prev" title="Previous spread">◀</button>
        <span class="aero-page">
          <input type="number" min="1" value="1" aria-label="Page number">
          <span class="aero-total">/ —</span>
        </span>
        <button data-action="next" title="Next spread">▶</button>
      </div>
      <div class="aero-zoom">
        <button data-action="minus">−</button>
        <span class="aero-zoom-label">100%</span>
        <button data-action="plus">+</button>
      </div>
    </div>
    <div class="aero-stage">
      <div class="aero-loading">Loading…</div>
      <div class="aero-book-spread" style="display:none">
        <div class="aero-book-page">
          <canvas></canvas><div class="aero-links"></div>
        </div>
        <div class="aero-book-page">
          <canvas></canvas><div class="aero-links"></div>
        </div>
      </div>
    </div>
    <div class="aero-library" style="display:none"></div>
  `;

  /* THE STYLE IS ADDED AFTER innerHTML SO IT IS NOT DELETED */
  root.appendChild(style);

  const toolbar = root.querySelector(".aero-toolbar");
  const stage = root.querySelector(".aero-stage");
  const library = root.querySelector(".aero-library");
  const loading = root.querySelector(".aero-loading");
  const wrap = root.querySelector(".aero-book-spread");
  const panels = [...root.querySelectorAll(".aero-book-page")];
  const canvases = panels.map(p => p.querySelector("canvas"));
  const contexts = canvases.map(c => c.getContext("2d"));
  const linkLayers = panels.map(p => p.querySelector(".aero-links"));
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
    root.querySelector('[data-action="next"]').disabled = !pdf || pageNumber+1 >= pdf.numPages;
  }

  async function buildLinks(page,viewport,version,side) {
    const layer = linkLayers[side];
    layer.innerHTML = "";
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
      } else if (annotation.dest) {
        a.href = "#";
        a.addEventListener("click",e => {
          e.preventDefault();
          goToDestination(annotation.dest);
        });
      } else continue;

      layer.appendChild(a);
    }
  }

  async function goToDestination(destination) {
    if (!pdf || !destination) return;
    try {
      let dest = destination;
      if (typeof dest === "string") dest = await pdf.getDestination(dest);
      if (!dest || !dest[0]) return;
      pageNumber = await pdf.getPageIndex(dest[0]) + 1;
      await renderPage();
    } catch (e) {
      console.warn("PDF destination error:",e);
    }
  }

  async function renderOnePage(number,side,version) {
    const panel = panels[side];
    const canvas = canvases[side];
    const context = contexts[side];
    const layer = linkLayers[side];

    layer.innerHTML = "";

    if (number > pdf.numPages) {
      panel.style.visibility = "hidden";
      panel.style.width = "0px";
      canvas.width = 1;
      canvas.height = 1;
      return null;
    }

    panel.style.visibility = "visible";
    const page = await pdf.getPage(number);
    if (version !== renderVersion) return null;

    const viewport = page.getViewport({scale:zoom});
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    canvas.style.width = `${viewport.width}px`;
    canvas.style.height = `${viewport.height}px`;
    panel.style.width = `${viewport.width}px`;
    panel.style.height = `${viewport.height}px`;
    layer.style.width = `${viewport.width}px`;
    layer.style.height = `${viewport.height}px`;

    const task = page.render({canvasContext:context,viewport});
    renderTask = task;
    await task.promise;

    if (version !== renderVersion) return null;
    await buildLinks(page,viewport,version,side);
    return viewport;
  }

  async function renderPage() {
    if (!pdf || isTurning) return;

    const version = ++renderVersion;

    if (renderTask) {
      try {renderTask.cancel();} catch (_) {}
      renderTask = null;
    }

    loading.style.display = "block";
    loading.textContent = "Rendering pages…";

    try {
      const left = await renderOnePage(pageNumber,0,version);
      if (version !== renderVersion) return;
      const right = await renderOnePage(pageNumber+1,1,version);
      if (version !== renderVersion) return;

      const leftW = left ? left.width : 0;
      const rightW = right ? right.width : 0;
      const height = Math.max(left ? left.height : 0,right ? right.height : 0);

      wrap.style.width = `${leftW+rightW}px`;
      wrap.style.height = `${height}px`;
      panels[0].style.flex = `0 0 ${leftW}px`;
      panels[1].style.flex = `0 0 ${rightW}px`;

      wrap.style.display = "flex";
      loading.style.display = "none";
      updateControls();
    } catch (e) {
      if (e.name === "RenderingCancelledException" || version !== renderVersion) return;
      loading.textContent = "Unable to render: " + e.message;
      console.error(e);
    }
  }

  async function turnPage(direction) {
    if (!pdf || isTurning) return;

    const next = direction > 0
      ? Math.min(pdf.numPages,pageNumber+2)
      : Math.max(1,pageNumber-2);

    if (next === pageNumber) return;
    isTurning = true;

    if (!matchMedia("(max-width:520px)").matches) {
      const sheet = document.createElement("div");
      sheet.className = "aero-flip-sheet";
      wrap.appendChild(sheet);
      requestAnimationFrame(() => sheet.classList.add("turning"));
      await new Promise(resolve => setTimeout(resolve,520));
      sheet.remove();
    } else {
      wrap.style.transition = "transform .18s ease";
      wrap.style.transform = direction > 0 ? "translateX(-18px)" : "translateX(18px)";
      await new Promise(resolve => setTimeout(resolve,180));
      wrap.style.transition = "";
    }

    pageNumber = next;
    isTurning = false;
    await renderPage();
  }

  async function openBook(url,title) {
    pdf = null;
    pageNumber = 1;
    zoom = 1;
    renderVersion++;

    wrap.style.display = "none";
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
      await renderPage();
    } catch (e) {
      loading.textContent = "Could not load PDF: " + e.message;
      console.error(e);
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
    const treeResponse = await fetch(
      `${api}/git/trees/${encodeURIComponent(info.default_branch)}?recursive=1`
    );
    if (!treeResponse.ok) throw new Error(`GitHub listing failed: HTTP ${treeResponse.status}`);

    const tree = await treeResponse.json();
    return (tree.tree || [])
      .filter(item => item.type === "blob" && /\.pdf$/i.test(item.path))
      .map(item => ({
        title:item.path.split("/").pop().replace(/\.pdf$/i,""),
        path:item.path,
        url:`https://raw.githubusercontent.com/${owner}/${repo}/${info.default_branch}/${item.path.split("/").map(encodeURIComponent).join("/")}`
      }));
  }

  /* FUZZY SEARCH */
  function editDistance(a,b) {
    const row = Array.from({length:b.length+1},(_,i)=>i);
    for (let i=1;i<=a.length;i++) {
      let previous = row[0];
      row[0] = i;
      for (let j=1;j<=b.length;j++) {
        const old = row[j];
        row[j] = Math.min(
          row[j]+1,
          row[j-1]+1,
          previous+(a[i-1] === b[j-1] ? 0 : 1)
        );
        previous = old;
      }
    }
    return row[b.length];
  }

  function matchesSearch(book,query) {
    if (!query) return true;
    const text = `${book.title} ${book.path}`.toLowerCase();
    if (text.includes(query)) return true;

    const words = text.split(/[\s/_.-]+/);
    return query.split(/\s+/).every(q =>
      words.some(word => word.startsWith(q) || editDistance(word,q) <= Math.max(1,Math.floor(q.length*.3)))
    );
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
      <div class="aero-status" data-main-status></div>
      <div class="aero-library-content"></div>
    `;

    const statusEl = library.querySelector("[data-main-status]");
    statusEl.textContent = status || `${books.length} books`;

    const content = library.querySelector(".aero-library-content");
    const search = library.querySelector("[data-book-search]");

    function drawBooks() {
      const query = search.value.trim().toLowerCase();
      const filtered = books.filter(book => matchesSearch(book,query));
      content.innerHTML = "";

      const count = document.createElement("div");
      count.className = "aero-status";
      count.textContent = `${filtered.length} of ${books.length} books`;
      content.appendChild(count);

      if (!filtered.length) {
        const empty = document.createElement("div");
        empty.className = "aero-empty";
        empty.textContent = query
          ? `No books match “${search.value.trim()}”.`
          : "No PDF books found.";
        content.appendChild(empty);
        return;
      }

      for (let i=0;i<filtered.length;i+=5) {
        const shelf = document.createElement("div");
        shelf.className = "aero-shelf";

        for (const book of filtered.slice(i,i+5)) {
          const button = document.createElement("button");
          button.className = "aero-book";
          button.title = book.path || book.url;

          const placeholder = document.createElement("div");
          placeholder.className = "aero-book-loading";
          placeholder.textContent = "Loading cover…";

          const title = document.createElement("div");
          title.className = "aero-book-title";
          title.textContent = book.title || "PDF";

          button.append(placeholder,title);
          button.addEventListener("click",() => openBook(book.url,book.title));
          shelf.appendChild(button);

          /* Render the real first-page thumbnail */
          createBookThumbnail(book.url).then(imageUrl => {
            if (!button.isConnected) return;

            if (imageUrl) {
              const img = document.createElement("img");
              img.src = imageUrl;
              img.alt = `${book.title} first-page thumbnail`;
              placeholder.replaceWith(img);
            } else {
              placeholder.textContent = "Cover unavailable";
            }
          });
        }

        content.appendChild(shelf);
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
          <p class="aero-small">
            Use a fine-grained token restricted to this repository with Contents read/write permission.
            Remembered tokens are stored in browser local storage.
          </p>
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

      content.querySelector("[data-forget]").addEventListener("click",() => {
        forgetToken();
        tokenInput.value = "";
        uploadStatus.textContent = "Saved login forgotten.";
      });

      function addFiles(files) {
        for (const file of files) {
          if (/\.pdf$/i.test(file.name) &&
              !selected.some(x => x.name === file.name && x.size === file.size)) {
            selected.push(file);
          }
        }
        drawFiles();
      }

      function drawFiles() {
        fileList.innerHTML = "";
        selected.forEach((file,index) => {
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
          remove.addEventListener("click",() => {
            selected.splice(index,1);
            drawFiles();
          });

          row.append(input,remove);
          fileList.appendChild(row);
        });
      }

      drop.addEventListener("click",() => fileInput.click());
      fileInput.addEventListener("change",() => {
        addFiles(fileInput.files);
        fileInput.value = "";
      });
      drop.addEventListener("dragover",e => {
        e.preventDefault();
        drop.style.background = "#405c74";
      });
      drop.addEventListener("dragleave",() => drop.style.background = "#26394c");
      drop.addEventListener("drop",e => {
        e.preventDefault();
        drop.style.background = "#26394c";
        addFiles(e.dataTransfer.files);
      });

      content.querySelector("[data-burn]").addEventListener("click",burnAeroData);

      uploadButton.addEventListener("click",async () => {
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
            uploadStatus.textContent = "Could not save login.";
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

          const repoResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}`,{headers});
          if (!repoResponse.ok) throw new Error(`Repository access failed: HTTP ${repoResponse.status}`);

          const repoInfo = await repoResponse.json();

          for (let i=0;i<selected.length;i++) {
            const file = selected[i];
            const nameInput = fileList.querySelector(`[data-filename="${i}"]`);
            const filename = (nameInput?.value || "").trim();

            if (!filename || /[\\/]/.test(filename) || filename === "." || filename === "..") {
              throw new Error(`Invalid filename for ${file.name}.`);
            }
            if (file.size > 20*1024*1024) {
              throw new Error(`${file.name} is over 20 MB.`);
            }

            const path = `${folder ? folder+"/" : ""}${filename}.pdf`;
            const encoded = path.split("/").map(encodeURIComponent).join("/");
            const check = await fetch(
              `https://api.github.com/repos/${owner}/${repo}/contents/${encoded}?ref=${encodeURIComponent(repoInfo.default_branch)}`,
              {headers}
            );

            if (check.ok) throw new Error(`${path} already exists.`);
            if (check.status !== 404) throw new Error(`Could not check ${path}: HTTP ${check.status}`);

            uploadStatus.textContent = `Uploading ${i+1} of ${selected.length}: ${filename}.pdf`;

            const bytes = new Uint8Array(await file.arrayBuffer());
            let binary = "";
            for (let offset=0;offset<bytes.length;offset+=0x8000) {
              binary += String.fromCharCode(...bytes.subarray(offset,Math.min(offset+0x8000,bytes.length)));
            }

            const response = await fetch(
              `https://api.github.com/repos/${owner}/${repo}/contents/${encoded}`,
              {
                method:"PUT",
                headers:{...headers,"Content-Type":"application/json"},
                body:JSON.stringify({
                  message:`Add book: ${filename}.pdf`,
                  content:btoa(binary),
                  branch:repoInfo.default_branch
                })
              }
            );

            if (!response.ok) {
              const details = await response.json().catch(() => ({}));
              throw new Error(details.message || `Upload failed: HTTP ${response.status}`);
            }
          }

          uploadStatus.textContent = "All books uploaded successfully!";
          selected = [];
          drawFiles();
          setTimeout(openShelf,1200);
        } catch (e) {
          uploadStatus.textContent = "Upload error: " + e.message;
          console.error(e);
        } finally {
          uploadButton.disabled = false;
        }
      });
    }

    library.querySelector('[data-tab="books"]').addEventListener("click",() => {
      search.style.display = "block";
      drawBooks();
    });
    library.querySelector('[data-tab="upload"]').addEventListener("click",drawUpload);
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
      const books = await fetchRepoBooks();
      let cached = [];
      try {cached = await DB.all();} catch (_) {}

      const cachedUrls = new Set(
        cached.filter(x => Date.now()-x.lastRead <= EXPIRY).map(x => x.url)
      );

      renderBooks(books,`${books.length} PDFs · ${cachedUrls.size} cached for offline reading`);
    } catch (e) {
      let cached = [];
      try {cached = await DB.all();} catch (_) {}

      const valid = cached.filter(x => Date.now()-x.lastRead <= EXPIRY);
      renderBooks(
        valid.map(x => ({title:x.title,url:x.url,path:x.title})),
        `Offline bookshelf · ${valid.length} cached PDFs · ${e.message}`
      );
    }
  }

  async function burnAeroData() {
    if (!confirm(
      "BURN THIS SESSION?\n\nThis removes Aero's saved token, reading history and cached PDFs. It does not delete GitHub files, browser history or downloaded files."
    )) return;

    forgetToken();
    try {
      localStorage.removeItem(HISTORY_KEY);
      localStorage.removeItem("aero_preferences");
    } catch (_) {}

    pdf = null;
    renderVersion++;

    if (renderTask) {
      try {renderTask.cancel();} catch (_) {}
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
      alert("Some cache data could not be deleted: " + e.message);
    }
  }

  root.addEventListener("click",event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const action = button.dataset.action;
    if (action === "back") return openShelf();
    if (!pdf) return;

    if (action === "prev") return turnPage(-1);
    if (action === "next") return turnPage(1);
    if (action === "plus") zoom = Math.min(zoom+.15,3);
    else if (action === "minus") zoom = Math.max(zoom-.15,.4);
    else return;

    renderPage();
  });

  wrap.addEventListener("click",event => {
    if (event.target.closest("a")) return;
    const rect = wrap.getBoundingClientRect();
    const x = event.clientX-rect.left;

    if (matchMedia("(max-width:520px)").matches) {
      turnPage(1);
    } else {
      turnPage(x < rect.width/2 ? -1 : 1);
    }
  });

  pageInput.addEventListener("change",() => {
    if (!pdf) return;
    let n = Number(pageInput.value);
    if (!Number.isFinite(n)) return updateControls();

    n = Math.max(1,Math.min(pdf.numPages,Math.floor(n)));
    if (n > 1 && n % 2 === 1) n--;
    pageNumber = n;
    renderPage();
  });

  root.tabIndex = 0;
  root.addEventListener("keydown",event => {
    if (event.target.matches("input,button,a,textarea,select") || !pdf) return;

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
        turnPage(1);
        break;
      case "ArrowLeft":
        event.preventDefault();
        turnPage(-1);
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
        pageNumber = 1;
        renderPage();
        break;
      case "End":
        event.preventDefault();
        pageNumber = Math.max(1,pdf.numPages-1);
        if (pageNumber > 1 && pageNumber % 2 === 1) pageNumber--;
        renderPage();
        break;
    }
  });

  stage.addEventListener("touchstart",event => {
    if (event.touches.length === 1) {
      touchStart = {x:event.touches[0].clientX,y:event.touches[0].clientY};
      pinchStart = null;
    } else if (event.touches.length === 2 && pdf) {
      const a = event.touches[0], b = event.touches[1];
      pinchStart = {
        distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),
        zoom
      };
      touchStart = null;
    }
  },{passive:true});

  stage.addEventListener("touchmove",event => {
    if (event.touches.length !== 2 || !pinchStart || !pdf) return;

    const a = event.touches[0], b = event.touches[1];
    const distance = Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
    const next = Math.max(.4,Math.min(3,pinchStart.zoom*distance/pinchStart.distance));

    if (Math.abs(next-zoom) > .08) {
      zoom = next;
      renderPage();
    }
  },{passive:true});

  stage.addEventListener("touchend",event => {
    if (pinchStart) {
      if (event.touches.length < 2) pinchStart = null;
      return;
    }
    if (!touchStart || !pdf) return;

    const t = event.changedTouches[0];
    const dx = t.clientX-touchStart.x;
    const dy = t.clientY-touchStart.y;
    touchStart = null;

    if (Math.abs(dx)>70 && Math.abs(dx)>Math.abs(dy)*1.4) {
      turnPage(dx < 0 ? 1 : -1);
    }
  },{passive:true});

  updateControls();
  DB.clean().catch(() => {});

  if (repoUrl) {
    openShelf();
  } else if (pdfUrl) {
    openBook(pdfUrl,"Document");
  } else {
    loading.textContent = "No PDF URL provided.";
  }
})();
