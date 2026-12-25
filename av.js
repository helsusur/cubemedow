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
    .aero-total{opacity:.85}
    .aero-zoom-label{min-width:40px;text-align:center;font-size:12px}
    .aero-stage{position:relative;flex:1;min-height:0;overflow:auto;padding:24px;display:flex;align-items:flex-start;justify-content:center;background:radial-gradient(ellipse at 50% 0%,#6787a02e,transparent 65%),linear-gradient(135deg,#252d38,#111720);overscroll-behavior:contain;touch-action:pan-x pan-y}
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
    .aero-book{position:relative;flex:0 0 75px;height:135px;margin:0;padding:12px 5px;display:flex;align-items:center;justify-content:center;overflow:hidden;color:#fff5dc;font:bold 12px Georgia,serif;text-align:center;text-shadow:0 2px 3px #000;cursor:pointer;border:1px solid #ffffff50;border-radius:3px 5px 0 0;box-shadow:inset 4px 0 5px #ffffff26,inset -4px 0 5px #0005,3px 0 5px #0007;background:linear-gradient(90deg,#0005,transparent 18%,#ffffff20 45%,transparent 75%,#0005),var(--book-color,#37536a);writing-mode:vertical-rl;transition:transform .15s,filter .15s}
    .aero-book:hover{transform:translateY(-10px);filter:brightness(1.25)}
    .aero-book{writing-mode:horizontal-tb;padding:0;flex-basis:105px;height:145px;justify-content:flex-end;background:#26394c}
    .aero-book:before{z-index:2;left:0;right:0;top:0;height:100%;width:7px;background:linear-gradient(90deg,#0008,#ffffff30,transparent);pointer-events:none}
    .aero-book:after{z-index:2;bottom:0;left:0;right:0;height:35px;background:linear-gradient(transparent,#000d);pointer-events:none}
    .aero-book-thumb{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:linear-gradient(135deg,#536d82,#172b3b);display:block}
    .aero-book-title{position:relative;z-index:3;display:block;width:100%;padding:18px 5px 7px;color:#fff;text-align:center;font:bold 11px Georgia,serif;line-height:1.2;text-shadow:0 1px 3px #000;overflow-wrap:anywhere}
    .aero-book-thumb-loading{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#e5edf5;font-size:11px;background:linear-gradient(135deg,#536d82,#172b3b)}
    .aero-book:before{content:"";position:absolute;left:4px;right:4px;top:7px;height:2px;background:#ffffff6b}
    .aero-book:after{content:"";position:absolute;bottom:8px;left:5px;right:5px;height:2px;background:#ffffff65}
    .aero-empty{padding:25px;color:#c7d6e5;text-align:center}
    .aero-upload-panel{max-width:720px;padding:18px;border:1px solid #61788d;border-radius:7px;background:#172634aa;box-shadow:inset 0 1px 0 #ffffff22}
    .aero-field{display:block;width:100%;margin:6px 0 13px;padding:10px;border:1px solid #8195a7;border-radius:4px;background:#edf3f8;color:#172331;font:13px "Segoe UI",sans-serif}
    .aero-drop{padding:30px 15px;margin:12px 0;text-align:center;border:2px dashed #91a8bd;border-radius:8px;background:#26394c;cursor:pointer}
    .aero-file-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;margin:8px 0;padding:9px;background:#26394c;border-radius:5px}
    .aero-small{font-size:11px;color:#b8c9d9;line-height:1.5}
    .aero-danger{background:linear-gradient(#a64b43,#61231f)!important;border-color:#d18a7e!important}
    .aero-app input[type=checkbox]{accent-color:#4e86b2}
    .aero-book-spread{position:relative;display:flex;flex:none;align-items:stretch;gap:0;line-height:0;transform-style:preserve-3d;perspective:1800px;box-shadow:0 10px 28px #000b,0 0 0 1px #ffffff30;isolation:isolate;cursor:pointer}
    .aero-book-page{position:relative;flex:0 0 50%;min-width:0;overflow:hidden;background:#fff;box-shadow:inset 0 0 12px #0002}
    .aero-book-page:first-child{box-shadow:inset -9px 0 12px -10px #0008}
    .aero-book-page:last-child{box-shadow:inset 9px 0 12px -10px #0008}
    .aero-book-page canvas{display:block;width:100%;height:auto;background:#fff}
    .aero-book-page .aero-links{inset:0}
    .aero-book-spread:after{content:"";position:absolute;z-index:4;top:0;bottom:0;left:50%;width:12px;transform:translateX(-50%);pointer-events:none;background:linear-gradient(90deg,#0002,#fff6 48%,#0002)}
    .aero-flip-sheet{position:absolute;z-index:8;top:0;bottom:0;width:50%;left:50%;transform-origin:left center;transform-style:preserve-3d;pointer-events:none;background:#fff;box-shadow:0 0 18px #0005}
    .aero-flip-sheet.turning{animation:aero-page-turn .52s ease-in-out forwards}
    @keyframes aero-page-turn{0%{transform:rotateY(0)}45%{box-shadow:-12px 0 22px #0006}100%{transform:rotateY(-180deg);box-shadow:0 0 0 #0000}}
    @media(max-width:520px){
      .aero-toolbar{padding:6px;gap:4px}
      .aero-stage{justify-content:flex-start;overflow-x:hidden;padding:10px 0 10px 8px}
      .aero-library{padding:13px}
      .aero-library-heading{font-size:21px}
      .aero-book{flex-basis:88px;height:125px}
      .aero-book-spread{width:130vw;max-width:none;transform:translateX(-2vw)}
      .aero-book-page{flex-basis:50%}
      .aero-book-page canvas{width:100%;height:auto}
      .aero-flip-sheet{display:none}
    }
    @media(min-width:521px){
      .aero-book-spread{max-width:calc(100% - 8px)}
      .aero-book-page canvas{max-width:100%}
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
        if (!("indexedDB" in window)) return reject(new Error("IndexedDB unavailable"));
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE, { keyPath: "url" });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return dbPromise;
    },
    async put(item) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(item);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    },
    async get(url) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).get(url);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },
    async all() {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    },
    async clean() {
      const items = await this.all();
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        const store = tx.objectStore(STORE);
        items.forEach(item => {
          if (!item.lastRead || Date.now() - item.lastRead > EXPIRY_MS) {
            store.delete(item.url);
          }
        });
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    },
    async burn() {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).clear();
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    }
  };

  function parseRepo(url) {
    try {
      const u = new URL(url);
      if (u.hostname !== "github.com") return {};
      const parts = u.pathname.split("/").filter(Boolean);
      return { owner: parts[0], repo: parts[1] };
    } catch (_) {
      return {};
    }
  }

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || "";
    } catch (_) {
      return "";
    }
  }

  function saveToken(token) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch (_) {}
  }

  function forgetToken() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  }

  function getHistory() {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    } catch (_) {
      return [];
    }
  }

  function saveHistory(url, title) {
    try {
      const history = getHistory().filter(item => item.url !== url);
      history.unshift({ url, title, time: Date.now() });
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 50)));
    } catch (_) {}
  }

  async function loadPdfJs() {
    if (window.pdfjsLib) return window.pdfjsLib;

    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.min.js`;
      s.onload = resolve;
      s.onerror = () => reject(new Error("Could not load PDF.js"));
      document.head.appendChild(s);
    });

    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.worker.min.js`;

    return window.pdfjsLib;
  }

  async function fetchRepoBooks() {
    const { owner, repo } = parseRepo(repoUrl);
    if (!owner || !repo) throw new Error("Invalid GitHub repository URL.");

    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/HEAD?recursive=1`,
      { headers: { "Accept": "application/vnd.github+json" } }
    );

    if (!response.ok) throw new Error(`GitHub repository request failed: HTTP ${response.status}`);

    const data = await response.json();
    if (data.truncated) throw new Error("GitHub returned an incomplete repository listing.");

    return (data.tree || [])
      .filter(item => item.type === "blob" && /\.pdf$/i.test(item.path))
      .map(item => ({
        title: item.path.split("/").pop().replace(/\.pdf$/i, ""),
        path: item.path,
        url: `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/${item.path
          .split("/").map(encodeURIComponent).join("/")}`
      }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  async function attachBookThumbnail(book, element) {
    const loading = document.createElement("span");
    loading.className = "aero-book-thumb-loading";
    loading.textContent = "Loading…";
    element.appendChild(loading);

    try {
      const lib = await loadPdfJs();
      const cached = await DB.get(book.url);
      let data;

      if (cached && cached.data) {
        data = cached.data;
      } else {
        const response = await fetch(book.url);
        if (!response.ok) throw new Error("Could not load thumbnail PDF");
        data = await response.arrayBuffer();
      }

      const task = lib.getDocument({ data });
      const doc = await task.promise;
      const first = await doc.getPage(1);
      const viewport = first.getViewport({ scale: 0.35 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const context = canvas.getContext("2d");
      await first.render({ canvasContext: context, viewport }).promise;

      const image = document.createElement("img");
      image.className = "aero-book-thumb";
      image.alt = "";
      image.src = canvas.toDataURL("image/jpeg", 0.72);
      element.insertBefore(image, loading);
      loading.remove();
      doc.destroy();
    } catch (_) {
      loading.textContent = "PDF";
    }
  }

  function renderBooks(books, statusText) {
    library.innerHTML = "";

    const heading = document.createElement("h2");
    heading.className = "aero-library-heading";
    heading.textContent = "Aero Library";
    library.appendChild(heading);

    const tabs = document.createElement("div");
    tabs.className = "aero-tabs";
    tabs.innerHTML = `
      <button type="button" data-tab="books">Bookshelf</button>
      <button type="button" data-tab="upload">Upload PDFs</button>
      <button type="button" data-action="burn" class="aero-danger">Burn Aero Data</button>
    `;
    library.appendChild(tabs);

    const status = document.createElement("p");
    status.className = "aero-status";
    status.textContent = statusText;
    library.appendChild(status);

    const search = document.createElement("input");
    search.className = "aero-field";
    search.placeholder = "Search your bookshelf…";
    search.setAttribute("aria-label", "Search bookshelf");
    library.appendChild(search);

    const shelf = document.createElement("div");
    shelf.className = "aero-shelf";
    library.appendChild(shelf);

    const empty = document.createElement("div");
    empty.className = "aero-empty";
    empty.textContent = "No PDF books found.";
    empty.style.display = books.length ? "none" : "block";
    library.appendChild(empty);

    function drawBooks() {
      const query = search.value.trim().toLowerCase();
      const filtered = books.filter(book => book.title.toLowerCase().includes(query));
      shelf.innerHTML = "";
      empty.style.display = filtered.length ? "none" : "block";

      filtered.forEach(book => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "aero-book";
        button.title = book.title;
        button.style.setProperty("--book-color", `hsl(${(book.title.length * 37) % 360} 35% 35%)`);

        const title = document.createElement("span");
        title.className = "aero-book-title";
        title.textContent = book.title;
        button.appendChild(title);

        button.addEventListener("click", () => openBook(book.url, book.title));
        shelf.appendChild(button);
        attachBookThumbnail(book, button);
      });
    }

    function drawUpload() {
      library.innerHTML = "";

      const heading = document.createElement("h2");
      heading.className = "aero-library-heading";
      heading.textContent = "Upload PDFs";
      library.appendChild(heading);

      const panel = document.createElement("div");
      panel.className = "aero-upload-panel";
      library.appendChild(panel);

      panel.innerHTML = `
        <label class="aero-small" for="aero-access-key">GitHub write token</label>
        <input class="aero-field" id="aero-access-key" data-access-key type="password"
          placeholder="Paste your GitHub write token" autocomplete="off" spellcheck="false">
        <label class="aero-small" for="aero-folder">Destination folder in repository</label>
        <input class="aero-field" id="aero-folder" data-folder value="books" placeholder="books">
        <div class="aero-drop" data-drop>
          <strong>Drop PDF files here</strong>
          <div class="aero-small">or click to choose files · PDF only · 20 MB maximum per file</div>
          <input data-files type="file" accept="application/pdf,.pdf" multiple hidden>
        </div>
        <div data-file-list></div>
        <p class="aero-small" data-upload-status>Choose PDFs to upload to this repository.</p>
        <button type="button" data-upload>Upload to GitHub</button>
        <button type="button" data-back>Back to bookshelf</button>
      `;

      const keyInput = panel.querySelector("[data-access-key]");
      const folderInput = panel.querySelector("[data-folder]");
      const fileInput = panel.querySelector("[data-files]");
      const drop = panel.querySelector("[data-drop]");
      const fileList = panel.querySelector("[data-file-list]");
      const uploadStatus = panel.querySelector("[data-upload-status]");
      const uploadButton = panel.querySelector("[data-upload]");
      const backButton = panel.querySelector("[data-back]");

      let selected = [];

      function drawFiles() {
        fileList.innerHTML = "";

        selected.forEach((file, index) => {
          const row = document.createElement("div");
          row.className = "aero-file-row";

          const name = document.createElement("span");
          name.textContent = `${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`;

          const remove = document.createElement("button");
          remove.type = "button";
          remove.textContent = "Remove";
          remove.addEventListener("click", () => {
            selected.splice(index, 1);
            drawFiles();
          });

          row.append(name, remove);
          fileList.appendChild(row);
        });
      }

      function addFiles(files) {
        for (const file of files) {
          if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") continue;
          if (file.size > 20 * 1024 * 1024) {
            uploadStatus.textContent = `${file.name} is larger than 20 MB and was not added.`;
            continue;
          }
          if (!selected.some(item => item.name === file.name && item.size === file.size)) {
            selected.push(file);
          }
        }
        drawFiles();
      }

      drop.addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", () => addFiles(fileInput.files));
      drop.addEventListener("dragover", event => {
        event.preventDefault();
        drop.style.borderColor = "#d8ecff";
      });
      drop.addEventListener("dragleave", () => {
        drop.style.borderColor = "";
      });
      drop.addEventListener("drop", event => {
        event.preventDefault();
        drop.style.borderColor = "";
        addFiles(event.dataTransfer.files);
      });

      backButton.addEventListener("click", openShelf);

      uploadButton.addEventListener("click", async () => {
        const key = keyInput.value.trim();
        const folder = folderInput.value.trim().replace(/^\/+|\/+$/g, "");

        if (!key) {
          uploadStatus.textContent = "Enter your GitHub write token first.";
          keyInput.focus();
          return;
        }

        if (!selected.length) {
          uploadStatus.textContent = "Choose at least one PDF.";
          return;
        }

        const files = [];

        for (const file of selected) {
          const filename = file.name.replace(/\.pdf$/i, "").trim();
          if (!filename || filename === "." || filename === ".." || /[\\/]/.test(filename)) {
            uploadStatus.textContent = `Invalid filename: ${file.name}`;
            return;
          }

          if (file.size > 20 * 1024 * 1024) {
            uploadStatus.textContent = `${file.name} is larger than 20 MB.`;
            return;
          }

          const bytes = new Uint8Array(await file.arrayBuffer());
          let binary = "";
          const chunk = 0x8000;

          for (let offset = 0; offset < bytes.length; offset += chunk) {
            binary += String.fromCharCode(
              ...bytes.subarray(offset, Math.min(offset + chunk, bytes.length))
            );
          }

          files.push({
            filename: `${filename}.pdf`,
            content: btoa(binary)
          });
        }

        uploadButton.disabled = true;
        keyInput.disabled = true;

        try {
          uploadStatus.textContent = "Uploading directly to GitHub…";

          const { owner, repo } = parseRepo(repoUrl);
          if (!owner || !repo) {
            throw new Error("The bookmode attribute must contain a GitHub repository URL.");
          }

          for (const file of files) {
            const path = [folder, file.filename].filter(Boolean).join("/");
            const encodedPath = path.split("/").map(encodeURIComponent).join("/");
            const endpoint = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;

            let sha;
            const existing = await fetch(endpoint, {
              headers: {
                "Accept": "application/vnd.github+json",
                "Authorization": `Bearer ${key}`,
                "X-GitHub-Api-Version": "2022-11-28"
              }
            });

            if (existing.ok) {
              const existingData = await existing.json();
              sha = existingData.sha;
            } else if (existing.status !== 404) {
              const errorData = await existing.json().catch(() => ({}));
              throw new Error(errorData.message || `GitHub check failed: HTTP ${existing.status}`);
            }

            const payload = {
              message: `Add or update ${path} via Aero Reader`,
              content: file.content
            };
            if (sha) payload.sha = sha;

            const response = await fetch(endpoint, {
              method: "PUT",
              headers: {
                "Accept": "application/vnd.github+json",
                "Authorization": `Bearer ${key}`,
                "Content-Type": "application/json",
                "X-GitHub-Api-Version": "2022-11-28"
              },
              body: JSON.stringify(payload)
            });

            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
              throw new Error(result.message || `GitHub upload failed: HTTP ${response.status}`);
            }
          }

          uploadStatus.textContent = "All books uploaded successfully to GitHub!";
          keyInput.value = "";
          selected = [];
          drawFiles();
          setTimeout(openShelf, 1200);
        } catch (e) {
          uploadStatus.textContent = "Upload error: " + e.message;
          console.error("Aero upload error:", e);
        } finally {
          uploadButton.disabled = false;
          keyInput.disabled = false;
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
      const onlineBooks = await fetchRepoBooks();
      bookshelfItems = onlineBooks;

      let cached = [];
      try {
        cached = await DB.all();
      } catch (_) {}

      const cachedUrls = new Set(
        cached.filter(x => Date.now() - x.lastRead <= EXPIRY_MS).map(x => x.url)
      );
      const books = onlineBooks.map(b => ({ ...b, cached: cachedUrls.has(b.url) }));

      renderBooks(books, `${books.length} PDFs · ${cachedUrls.size} cached for offline reading`);
    } catch (e) {
      let cached = [];
      try {
        cached = await DB.all();
      } catch (_) {}

      const valid = cached.filter(x => Date.now() - x.lastRead <= EXPIRY_MS);
      const offlineBooks = valid.map(x => ({
        title: x.title,
        url: x.url,
        path: x.title,
        cached: true
      }));

      renderBooks(offlineBooks, `Offline bookshelf · ${offlineBooks.length} cached PDFs · ${e.message}`);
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
      message.style.cssText = "color:#d8e6f2;font:15px Segoe UI;text-align:center;padding:25px";
      message.textContent = "🔥 Aero session burned. Local Aero data cleared.";
      root.appendChild(message);
    } catch (e) {
      alert("Some cache data could not be deleted: " + e.message + "\nClose other Aero tabs and try again.");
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

    if (action === "burn") {
      burnAeroData();
      return;
    }

    if (!pdf) return;

    if (action === "prev") {
      turnPage(-1);
      return;
    } else if (action === "next") {
      turnPage(1);
      return;
    } else if (action === "plus") {
      zoom = Math.min(zoom + 0.15, 3);
    } else if (action === "minus") {
      zoom = Math.max(zoom - 0.15, 0.4);
    } else {
      return;
    }

    renderPage();
  });

  const toolbar = document.createElement("div");
  toolbar.className = "aero-toolbar";
  toolbar.innerHTML = `
    <div class="aero-controls">
      <button type="button" data-action="back" style="display:none">← Library</button>
      <button type="button" data-action="prev" aria-label="Previous page">◀</button>
      <button type="button" data-action="next" aria-label="Next page">▶</button>
      <div class="aero-page">
        <input type="number" min="1" value="1" aria-label="Page number">
        <span class="aero-total">/ 1</span>
      </div>
    </div>
    <div class="aero-zoom">
      <button type="button" data-action="minus" aria-label="Zoom out">−</button>
      <span class="aero-zoom-label">100%</span>
      <button type="button" data-action="plus" aria-label="Zoom in">+</button>
    </div>
  `;

  const stage = document.createElement("div");
  stage.className = "aero-stage";

  const wrap = document.createElement("div");
  wrap.className = "aero-page-wrap";
  stage.appendChild(wrap);

  const loading = document.createElement("div");
  loading.className = "aero-loading";
  loading.textContent = "Loading PDF…";
  stage.appendChild(loading);

  const library = document.createElement("div");
  library.className = "aero-library";
  library.style.display = "none";

  root.append(toolbar, stage, library);
  root.appendChild(style);

  const pageInput = toolbar.querySelector(".aero-page input");
  const totalLabel = toolbar.querySelector(".aero-total");
  const zoomLabel = toolbar.querySelector(".aero-zoom-label");
  const backButton = toolbar.querySelector('[data-action="back"]');

  function updateControls() {
    pageInput.value = pageNumber;
    totalLabel.textContent = `/ ${pdf ? pdf.numPages : 1}`;
    zoomLabel.textContent = `${Math.round(zoom * 100)}%`;

    toolbar.querySelector('[data-action="prev"]').disabled = !pdf || pageNumber <= 1;
    toolbar.querySelector('[data-action="next"]').disabled = !pdf || pageNumber >= pdf.numPages;
    pageInput.disabled = !pdf;
  }

  async function openBook(url, title) {
    currentUrl = url;
    pageNumber = 1;
    zoom = 1;
    pdf = null;
    renderVersion++;

    library.style.display = "none";
    stage.style.display = "flex";
    toolbar.style.display = "flex";
    backButton.style.display = repoUrl ? "inline-block" : "none";
    loading.style.display = "block";
    loading.textContent = `Loading ${title}…`;
    wrap.innerHTML = "";

    updateControls();

    try {
      const lib = await loadPdfJs();
      let data;

      try {
        const cached = await DB.get(url);
        if (cached && cached.data) data = cached.data;
      } catch (_) {}

      if (!data) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`PDF request failed: HTTP ${response.status}`);
        data = await response.arrayBuffer();

        try {
          await DB.put({
            url,
            title,
            data,
            lastRead: Date.now()
          });
        } catch (_) {}
      }

      const task = lib.getDocument({ data });
      pdf = await task.promise;

      saveHistory(url, title);
      loading.style.display = "none";
      updateControls();
      await renderPage();
    } catch (e) {
      loading.style.display = "block";
      loading.textContent = `Could not open PDF: ${e.message}`;
    }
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

    wrap.innerHTML = "";
    loading.style.display = "block";
    loading.textContent = "Rendering pages…";

    const mobile = window.matchMedia("(max-width:520px)").matches;
    const pages = mobile
      ? [pageNumber]
      : [pageNumber, pageNumber + 1].filter(n => n <= pdf.numPages);

    const spread = document.createElement("div");
    spread.className = "aero-book-spread";

    for (const number of pages) {
      const page = await pdf.getPage(number);
      if (version !== renderVersion) return;

      const baseViewport = page.getViewport({ scale: 1 });
      const availableWidth = Math.max(280, stage.clientWidth - (mobile ? 18 : 60));
      const availableHeight = Math.max(300, stage.clientHeight - 48);
      const pageCount = mobile ? 1 : pages.length;
      const fitScale = Math.min(
        availableWidth / (baseViewport.width * pageCount),
        availableHeight / baseViewport.height
      );
      const scale = fitScale * zoom;
      const viewport = page.getViewport({ scale });

      const pageBox = document.createElement("div");
      pageBox.className = "aero-book-page";

      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { alpha: false });
      const outputScale = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      pageBox.appendChild(canvas);
      spread.appendChild(pageBox);

      const renderViewport = page.getViewport({ scale: scale * outputScale });
      renderTask = page.render({
        canvasContext: context,
        viewport: renderViewport
      });

      try {
        await renderTask.promise;
      } catch (e) {
        if (e.name !== "RenderingCancelledException") throw e;
        return;
      }

      if (version !== renderVersion) return;

      const annotations = await page.getAnnotations();
      const links = document.createElement("div");
      links.className = "aero-links";

      annotations.forEach(annotation => {
        if (annotation.subtype !== "Link" || !annotation.rect) return;

        const rect = viewport.convertToViewportRectangle(annotation.rect);
        const left = Math.min(rect[0], rect[2]);
        const top = Math.min(rect[1], rect[3]);
        const width = Math.abs(rect[0] - rect[2]);
        const height = Math.abs(rect[1] - rect[3]);

        const anchor = document.createElement("a");
        anchor.style.left = `${left}px`;
        anchor.style.top = `${top}px`;
        anchor.style.width = `${width}px`;
        anchor.style.height = `${height}px`;
        anchor.title = "Open PDF link";

        if (annotation.url) {
          anchor.href = annotation.url;
          anchor.target = "_blank";
          anchor.rel = "noopener noreferrer";
        } else if (annotation.dest) {
          anchor.href = "#";
          anchor.addEventListener("click", event => {
            event.preventDefault();
            pdf.getDestination(annotation.dest).then(destination => {
              if (!destination) return;
              pdf.getPageIndex(destination[0]).then(index => {
                pageNumber = index + 1;
                renderPage();
              });
            });
          });
        }

        links.appendChild(anchor);
      });

      pageBox.appendChild(links);
    }

    if (version !== renderVersion) return;

    wrap.appendChild(spread);
    loading.style.display = "none";
    updateControls();
  }

  function turnPage(direction) {
    if (!pdf || isTurning) return;

    const next = pageNumber + direction * (window.matchMedia("(max-width:520px)").matches ? 1 : 2);
    if (next < 1 || next > pdf.numPages) return;

    isTurning = true;
    const sheet = document.createElement("div");
    sheet.className = "aero-flip-sheet";
    wrap.appendChild(sheet);

    requestAnimationFrame(() => sheet.classList.add("turning"));

    setTimeout(() => {
      pageNumber = next;
      renderPage().finally(() => {
        sheet.remove();
        isTurning = false;
      });
    }, 260);
  }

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
    if (pageNumber > 1 && pageNumber % 2 === 1) pageNumber--;
    renderPage();
  });

  root.tabIndex = 0;

  root.addEventListener("keydown", event => {
    if (event.target.matches("input,button,a,textarea,select")) return;
    if (!pdf) return;

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        stage.scrollBy({ top: 85, behavior: "smooth" });
        break;
      case "ArrowUp":
        event.preventDefault();
        stage.scrollBy({ top: -85, behavior: "smooth" });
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
        stage.scrollBy({ top: stage.clientHeight * 0.85, behavior: "smooth" });
        break;
      case "PageUp":
        event.preventDefault();
        stage.scrollBy({ top: -stage.clientHeight * 0.85, behavior: "smooth" });
        break;
      case "Home":
        event.preventDefault();
        pageNumber = 1;
        renderPage();
        break;
      case "End":
        event.preventDefault();
        pageNumber = Math.max(1, pdf.numPages - 1);
        if (pageNumber > 1 && pageNumber % 2 === 1) pageNumber--;
        renderPage();
        break;
    }
  });

  stage.addEventListener("touchstart", event => {
    if (event.touches.length === 1) {
      touchStart = {
        x: event.touches[0].clientX,
        y: event.touches[0].clientY
      };
      pinchStart = null;
    } else if (event.touches.length === 2 && pdf) {
      const a = event.touches[0];
      const b = event.touches[1];
      pinchStart = {
        distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        zoom
      };
      touchStart = null;
    }
  }, { passive: true });

  stage.addEventListener("touchmove", event => {
    if (event.touches.length !== 2 || !pinchStart || !pdf) return;

    const a = event.touches[0];
    const b = event.touches[1];
    const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    const next = Math.max(0.4, Math.min(3, pinchStart.zoom * distance / pinchStart.distance));

    if (Math.abs(next - zoom) > 0.08) {
      zoom = next;
      renderPage();
    }
  }, { passive: true });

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
  }, { passive: true });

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
