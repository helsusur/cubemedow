```javascript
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
      .filter(item => item.type === "blob" && /\.pdf$/i.test(item.path))
      .map(item => ({
        title:item.path.split("/").pop().replace(/\.pdf$/i,""),
        path:item.path,
        url:`https://raw.githubusercontent.com/${owner}/${repo}/${info.default_branch}/${item.path.split("/").map(encodeURIComponent).join("/")}`
      }));
  }

  const thumbnailCache = new Map();
  let thumbnailObserver = null;

  function normalizeSearchText(value) {
    return String(value || "").toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }

  function editDistance(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let previous = Array.from({length:b.length + 1}, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const current = [i];
      for (let j = 1; j <= b.length; j++) {
        current[j] = Math.min(
          current[j - 1] + 1,
          previous[j] + 1,
          previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
        );
      }
      previous = current;
    }
    return previous[b.length];
  }

  function fuzzyBookScore(query, book) {
    const q = normalizeSearchText(query);
    if (!q) return 1;
    const title = normalizeSearchText(book.title);
    const path = normalizeSearchText(book.path);
    const combined = `${title} ${path}`.trim();
    if (combined.includes(q)) return 1000 - Math.max(0, combined.length - q.length);

    const queryWords = q.split(/\s+/).filter(Boolean);
    const candidateWords = combined.split(/\s+/).filter(Boolean);
    if (!queryWords.length || !candidateWords.length) return 0;

    let total = 0;
    for (const word of queryWords) {
      let best = 0;
      for (const candidate of candidateWords) {
        let score = 0;
        if (candidate === word) score = 120;
        else if (candidate.startsWith(word)) score = 95;
        else if (candidate.includes(word)) score = 75;
        else {
          const distance = editDistance(word, candidate);
          const allowed = word.length <= 4 ? 1 : Math.max(1, Math.floor(word.length * 0.3));
          if (distance <= allowed) score = 65 - distance * 12;
        }
        if (score > best) best = score;
      }
      if (!best) return 0;
      total += best;
    }
    return total / queryWords.length;
  }

  async function createBookThumbnail(book, canvas) {
    if (thumbnailCache.has(book.url)) {
      try {
        const dataUrl = await thumbnailCache.get(book.url);
        const image = new Image();
        image.src = dataUrl;
        await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = reject;
        });
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        return;
      } catch (_) { thumbnailCache.delete(book.url); }
    }

    const job = (async () => {
      await loadPdfJs();
      const data = await getPdfBytes(book.url);
      const pdfTask = window.pdfjsLib.getDocument({data});
      const pdfDocument = await pdfTask.promise;
      try {
        const page = await pdfDocument.getPage(1);
        const base = page.getViewport({scale:1});
        const scale = Math.min(188 / base.width, 270 / base.height);
        const viewport = page.getViewport({scale});
        const temp = document.createElement("canvas");
        temp.width = Math.max(1, Math.ceil(viewport.width));
        temp.height = Math.max(1, Math.ceil(viewport.height));
        const tempContext = temp.getContext("2d", {alpha:false});
        tempContext.fillStyle = "#fff";
        tempContext.fillRect(0, 0, temp.width, temp.height);
        await page.render({canvasContext:tempContext, viewport}).promise;
        return temp.toDataURL("image/jpeg", 0.82);
      } finally {
        await pdfDocument.destroy();
      }
    })();

    thumbnailCache.set(book.url, job);
    try {
      const dataUrl = await job;
      const image = new Image();
      image.src = dataUrl;
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
      });
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    } catch (error) {
      thumbnailCache.delete(book.url);
      console.warn("Aero thumbnail error:", book.title, error);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#f2f2f2";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#555";
      ctx.font = "12px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText("Preview unavailable", canvas.width / 2, canvas.height / 2);
    }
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

    function drawBooks() {
      if (thumbnailObserver) thumbnailObserver.disconnect();
      thumbnailObserver = "IntersectionObserver" in window
        ? new IntersectionObserver(entries => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              thumbnailObserver.unobserve(entry.target);
              const book = entry.target._aeroBook;
              const cover = entry.target._aeroCover;
              if (book && cover) createBookThumbnail(book, cover);
            }
          }, {root:library, rootMargin:"180px"})
        : null;
      const query = search.value.trim();
      const filtered = books
        .map(book => ({book, score:fuzzyBookScore(query, book)}))
        .filter(item => item.score > 0)
        .sort((a,b) => b.score - a.score)
        .map(item => item.book);

      content.innerHTML = "";
      const count = document.createElement("div");
      count.className = "aero-status";
      count.textContent = `${filtered.length} of ${books.length} books`;
      content.appendChild(count);

      if (!filtered.length) {
        const empty = document.createElement("div");
        empty.className = "aero-empty";
        empty.textContent = query
          ? `No close matches for “${search.value.trim()}”.`
          : "No PDF books found in this repository.";
        content.appendChild(empty);
        return;
      }

      // Render every matching result in finite shelves; no infinite-scroll loading.
      for (let i = 0; i < filtered.length; i += 6) {
        const shelf = document.createElement("div");
        shelf.className = "aero-shelf";
        for (const book of filtered.slice(i, i + 6)) {
          const b = document.createElement("button");
          b.className = "aero-book";
          b.title = book.path || book.url;
          const cover = document.createElement("canvas");
          cover.width = 188;
          cover.height = 270;
          cover.setAttribute("aria-label", `First-page preview of ${book.title || "PDF"}`);
          const title = document.createElement("span");
          title.className = "aero-book-title";
          title.textContent = book.title || "PDF";
          b.append(cover, title);
          b.addEventListener("click", () => openBook(book.url, book.title));
          shelf.appendChild(b);
          if (thumbnailObserver) thumbnailObserver.observe(b);
          else createBookThumbnail(book, cover);
          b._aeroBook = book;
          b._aeroCover = cover;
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

      content.querySelector("[data-forget]").addEventListener("click", () => {
        forgetToken();
        tokenInput.value = "";
        uploadStatus.textContent = "Saved login forgotten.";
      });

      function addFiles(files) {
        for (const file of files) {
          if (!/\.pdf$/i.test(file.name)) continue;
          if (!selected.some(x => x.name === file.name && x.size === file.size)) selected.push(file);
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
          remove.addEventListener("click", () => { selected.splice(index,1); drawFiles(); });
          row.append(input,remove);
          fileList.appendChild(row);
        });
      }

      drop.addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", () => { addFiles(fileInput.files); fileInput.value = ""; });
      drop.addEventListener("dragover", e => { e.preventDefault(); drop.style.background = "#405c74"; });
      drop.addEventListener("dragleave", () => { drop.style.background = "#26394c"; });
      drop.addEventListener("drop", e => { e.preventDefault(); drop.style.background = "#26394c"; addFiles(e.dataTransfer.files); });

      content.querySelector("[data-burn]").addEventListener("click", burnAeroData);

      uploadButton.addEventListener("click", async () => {
        const token = tokenInput.value.trim();
        const folder = folderInput.value.trim().replace(/^\/+|\/+$/g,"");
        if (!token) { uploadStatus.textContent = "Enter your GitHub token first."; return; }
        if (!selected.length) { uploadStatus.textContent = "Choose at least one PDF."; return; }
        if (remember.checked) {
          if (!saveToken(token)) { uploadStatus.textContent = "Could not save login in browser storage."; return; }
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
          const branch = repoInfo.default_branch;

          for (let i=0;i<selected.length;i++) {
            const file = selected[i];
            const nameInput = fileList.querySelector(`[data-filename="${i}"]`);
            const filename = (nameInput?.value || "").trim();
            if (!filename || /[\\/]/.test(filename) || filename === "." || filename === "..") {
              throw new Error(`Invalid filename for ${file.name}.`);
            }
            if (file.size > 20 * 1024 * 1024) {
              throw new Error(`${file.name} is over 20 MB. This uploader is limited to 20 MB per PDF.`);
            }
            const path = `${folder ? folder + "/" : ""}${filename}.pdf`;
            const encodedPath = path.split("/").map(encodeURIComponent).join("/");
            const existing = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,{headers});
            if (existing.ok) throw new Error(`${path} already exists. Choose a different filename.`);
            if (existing.status !== 404) throw new Error(`Could not check ${path}: HTTP ${existing.status}`);

            uploadStatus.textContent = `Uploading ${i+1} of ${selected.length}: ${filename}.pdf`;
            const bytes = new Uint8Array(await file.arrayBuffer());
            let binary = "";
            const chunk = 0x8000;
            for (let offset=0;offset<bytes.length;offset+=chunk) {
              binary += String.fromCharCode(...bytes.subarray(offset,Math.min(offset+chunk,bytes.length)));
            }
            const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}`,{
              method:"PUT",
              headers:{...headers,"Content-Type":"application/json"},
              body:JSON.stringify({
                message:`Add book: ${filename}.pdf`,
                content:btoa(binary),
                branch
              })
            });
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
          console.error("Aero upload error:",e);
        } finally {
          uploadButton.disabled = false;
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
