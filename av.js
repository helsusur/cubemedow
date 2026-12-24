
(() => {
  "use strict";

  const script = document.currentScript;
  if (!script) return;

  const pdfUrl = script.getAttribute("filesrc");
  const w = (script.getAttribute("width") || "devicewidth").toLowerCase();
  const h = (script.getAttribute("height") || "750").toLowerCase();

  if (!pdfUrl) return;

  const dimension = (v, keyword, fallback) => {
    if (v === keyword) return fallback;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? `${n}px` : fallback;
  };

  const root = document.createElement("div");
  root.className = "aero-pdf-viewer";
  root.style.width = dimension(w, "devicewidth", "100%");
  root.style.height = dimension(h, "deviceheight", "100vh");

  root.innerHTML = `
    <div class="aero-toolbar">
      <div class="aero-controls">
        <button data-action="prev" title="Previous page">◀</button>
        <span class="aero-page">
          <input type="number" min="1" value="1" aria-label="Page number">
          <span class="aero-total">/ —</span>
        </span>
        <button data-action="next" title="Next page">▶</button>
      </div>
      <div class="aero-zoom">
        <button data-action="minus" title="Zoom out">−</button>
        <span class="aero-zoom-label">100%</span>
        <button data-action="plus" title="Zoom in">+</button>
      </div>
    </div>
    <div class="aero-stage">
      <div class="aero-loading">Loading document…</div>
      <div class="aero-page-wrap">
        <canvas></canvas>
        <div class="aero-links"></div>
      </div>
    </div>
  `;

  const style = document.createElement("style");
  style.textContent = `
    .aero-pdf-viewer {
      display:flex; flex-direction:column; overflow:hidden;
      box-sizing:border-box; font-family:"Segoe UI",Tahoma,sans-serif;
      color:#eef5ff; background:#171c25;
      border:1px solid #65788c; border-radius:7px;
      box-shadow:inset 0 1px 0 #ffffff38,0 5px 18px #0006;
    }
    .aero-pdf-viewer * { box-sizing:border-box; }
    .aero-toolbar {
      min-height:47px; padding:7px 11px; display:flex;
      align-items:center; justify-content:space-between; gap:12px;
      background:linear-gradient(180deg,#53677b,#263849 14%,#172532 48%,#101923 50%,#273a4c);
      border-bottom:1px solid #080e15;
      box-shadow:inset 0 1px 0 #ffffff52;
    }
    .aero-controls,.aero-zoom {display:flex;align-items:center;gap:7px;}
    .aero-pdf-viewer button {
      min-width:29px;height:27px;padding:0 9px;color:#f3f7fc;
      font:12px "Segoe UI",sans-serif;cursor:pointer;
      border:1px solid #8195a7;border-radius:4px;
      background:linear-gradient(180deg,#60798e,#354d62 45%,#1d3041 52%,#405b72);
      box-shadow:inset 0 1px 0 #ffffff59,0 1px 2px #0008;
      text-shadow:0 1px 2px #000;
    }
    .aero-pdf-viewer button:hover {
      background:linear-gradient(180deg,#8ca9bf,#49677e 48%,#2b455b);
      border-color:#c1d9eb;
    }
    .aero-pdf-viewer button:disabled {opacity:.4;cursor:default;}
    .aero-page {display:flex;align-items:center;gap:5px;font-size:12px;white-space:nowrap;}
    .aero-page input {
      width:43px;height:25px;padding:2px 4px;text-align:center;
      color:#172331;border:1px solid #9aabba;border-radius:3px;
      background:linear-gradient(#fff,#dce5ed);
    }
    .aero-total {opacity:.85;}
    .aero-zoom-label {min-width:40px;text-align:center;font-size:12px;}
    .aero-stage {
      position:relative;flex:1;min-height:0;overflow:auto;
      padding:24px;display:flex;align-items:flex-start;justify-content:center;
      background:radial-gradient(ellipse at 50% 0%,#6787a02e,transparent 65%),
                 linear-gradient(135deg,#252d38,#111720 70%);
    }
    .aero-page-wrap {
      position:relative;flex:none;line-height:0;
      box-shadow:0 5px 22px #000a,0 0 0 1px #ffffff2e;
    }
    .aero-page-wrap canvas {display:block;background:white;}
    .aero-links {
      position:absolute;inset:0;pointer-events:none;
    }
    .aero-links a {
      position:absolute;display:block;pointer-events:auto;
      background:transparent;outline:none;cursor:pointer;
    }
    .aero-links a:hover {
      background:#4a9bd51c;
      outline:1px solid #65b9f5a6;
    }
    .aero-loading {
      position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);
      color:#c5d4e2;font-size:13px;text-shadow:0 1px 3px #000;
      white-space:nowrap;
    }
    @media(max-width:480px) {
      .aero-toolbar {padding:6px;gap:5px;}
      .aero-stage {padding:10px;}
    }
  `;

  script.parentNode.insertBefore(root, script);
  root.appendChild(style);

  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const wrap = root.querySelector(".aero-page-wrap");
  const linkLayer = root.querySelector(".aero-links");
  const loading = root.querySelector(".aero-loading");
  const pageInput = root.querySelector("input");
  const totalLabel = root.querySelector(".aero-total");
  const zoomLabel = root.querySelector(".aero-zoom-label");

  let pdf = null;
  let pageNumber = 1;
  let zoom = 1;
  let renderTask = null;
  let renderVersion = 0;

  function updateControls() {
    pageInput.value = pageNumber;
    pageInput.max = pdf ? pdf.numPages : 1;
    totalLabel.textContent = pdf ? `/ ${pdf.numPages}` : "/ —";
    zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
    root.querySelector('[data-action="prev"]').disabled =
      !pdf || pageNumber <= 1;
    root.querySelector('[data-action="next"]').disabled =
      !pdf || pageNumber >= pdf.numPages;
  }

  async function goToDestination(destination) {
    if (!pdf || !destination) return;

    try {
      let dest = destination;

      if (typeof dest === "string") {
        dest = await pdf.getDestination(dest);
      }

      if (!dest || !dest[0]) return;

      const targetIndex = await pdf.getPageIndex(dest[0]);
      pageNumber = targetIndex + 1;

      updateControls();
      await renderPage();
    } catch (error) {
      console.error("Could not open PDF destination:", error);
    }
  }

  async function buildLinks(page, viewport, version) {
    linkLayer.innerHTML = "";
    linkLayer.style.width = `${viewport.width}px`;
    linkLayer.style.height = `${viewport.height}px`;

    let annotations;

    try {
      annotations = await page.getAnnotations({ intent: "display" });
    } catch (error) {
      console.warn("Could not read PDF links:", error);
      return;
    }

    if (version !== renderVersion) return;

    for (const annotation of annotations) {
      if (annotation.subtype !== "Link" || !annotation.rect) continue;

      const rect = viewport.convertToViewportRectangle(annotation.rect);
      const left = Math.min(rect[0], rect[2]);
      const top = Math.min(rect[1], rect[3]);
      const width = Math.abs(rect[2] - rect[0]);
      const height = Math.abs(rect[3] - rect[1]);

      if (!width || !height) continue;

      const link = document.createElement("a");
      link.style.left = `${left}px`;
      link.style.top = `${top}px`;
      link.style.width = `${width}px`;
      link.style.height = `${height}px`;

      if (annotation.url) {
        link.href = annotation.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.title = annotation.url;
      } else if (annotation.dest) {
        link.href = "#pdf-page";
        link.title = "Go to linked page";
        link.addEventListener("click", event => {
          event.preventDefault();
          goToDestination(annotation.dest);
        });
      } else {
        continue;
      }

      linkLayer.appendChild(link);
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
      if (version !== renderVersion) return;

      const viewport = page.getViewport({ scale: zoom });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      wrap.style.width = `${viewport.width}px`;
      wrap.style.height = `${viewport.height}px`;

      renderTask = page.render({ canvasContext: ctx, viewport });
      await renderTask.promise;

      if (version !== renderVersion) return;

      await buildLinks(page, viewport, version);
      if (version !== renderVersion) return;

      loading.style.display = "none";
      updateControls();
    } catch (error) {
      if (error?.name === "RenderingCancelledException") return;
      if (version !== renderVersion) return;
      loading.textContent = "Unable to render this page.";
      console.error("Aero Viewer render error:", error);
    }
  }

  async function loadPdf() {
    try {
      loading.textContent = "Loading document…";

      if (!window.pdfjsLib) {
        await new Promise((resolve, reject) => {
          const lib = document.createElement("script");
          lib.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
          lib.onload = resolve;
          lib.onerror = reject;
          document.head.appendChild(lib);
        });
      }

      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

      pdf = await window.pdfjsLib.getDocument({ url: pdfUrl }).promise;
      pageNumber = 1;
      updateControls();
      await renderPage();
    } catch (error) {
      loading.textContent =
        "Could not load PDF. Check the URL and CORS settings.";
      console.error("Aero Viewer load error:", error);
    }
  }

  root.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button || !pdf) return;

    switch (button.dataset.action) {
      case "prev":
        if (pageNumber > 1) pageNumber--;
        break;
      case "next":
        if (pageNumber < pdf.numPages) pageNumber++;
        break;
      case "plus":
        zoom = Math.min(zoom + 0.15, 3);
        break;
      case "minus":
        zoom = Math.max(zoom - 0.15, 0.4);
        break;
    }

    updateControls();
    renderPage();
  });

  pageInput.addEventListener("change", () => {
    if (!pdf) return;
    const n = Number(pageInput.value);
    if (!Number.isFinite(n)) return updateControls();

    pageNumber = Math.max(1, Math.min(pdf.numPages, Math.floor(n)));
    renderPage();
  });

  updateControls();
  loadPdf();
})();
