
(() => {
  "use strict";

  const script = document.currentScript;
  if (!script) return;

  const pdfUrl = script.getAttribute("filesrc");
  const widthValue = (script.getAttribute("width") || "devicewidth").trim().toLowerCase();
  const heightValue = (script.getAttribute("height") || "750").trim().toLowerCase();

  if (!pdfUrl) {
    console.error("Aero Viewer: Missing filesrc attribute.");
    return;
  }

  function dimension(value, deviceValue, fallback) {
    if (value === deviceValue) return fallback;
    const number = Number(value);
    return Number.isFinite(number) && number > 0
      ? `${number}px`
      : fallback;
  }

  const viewerWidth = dimension(widthValue, "devicewidth", "100%");
  const viewerHeight = dimension(heightValue, "deviceheight", "100vh");

  const root = document.createElement("div");
  root.className = "aero-pdf-viewer";

  root.style.width = viewerWidth;
  root.style.height = viewerHeight;

  root.innerHTML = `
    <div class="aero-toolbar">
      <div class="aero-controls">
        <button type="button" data-action="prev" title="Previous page">◀</button>
        <span class="aero-page">
          <input type="number" min="1" value="1" aria-label="Page number">
          <span class="aero-total">/ —</span>
        </span>
        <button type="button" data-action="next" title="Next page">▶</button>
      </div>

      <div class="aero-zoom">
        <button type="button" data-action="minus" title="Zoom out">−</button>
        <span class="aero-zoom-label">100%</span>
        <button type="button" data-action="plus" title="Zoom in">+</button>
      </div>
    </div>

    <div class="aero-stage">
      <div class="aero-loading">Loading document…</div>
      <canvas></canvas>
    </div>
  `;

  const style = document.createElement("style");
  style.textContent = `
    .aero-pdf-viewer {
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-sizing: border-box;
      font-family: "Segoe UI", Tahoma, sans-serif;
      color: #eef5ff;
      background: #171c25;
      border: 1px solid #65788c;
      border-radius: 7px;
      box-shadow:
        inset 0 1px 0 rgba(255,255,255,.22),
        0 5px 18px rgba(0,0,0,.4);
    }

    .aero-pdf-viewer *,
    .aero-pdf-viewer *::before,
    .aero-pdf-viewer *::after {
      box-sizing: border-box;
    }

    .aero-pdf-viewer .aero-toolbar {
      min-height: 47px;
      padding: 7px 11px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background:
        linear-gradient(180deg,
          #53677b 0%,
          #263849 13%,
          #172532 48%,
          #101923 50%,
          #273a4c 100%);
      border-bottom: 1px solid #080e15;
      box-shadow:
        inset 0 1px 0 rgba(255,255,255,.32),
        inset 0 -1px 0 rgba(140,190,230,.15);
    }

    .aero-pdf-viewer .aero-controls,
    .aero-pdf-viewer .aero-zoom {
      display: flex;
      align-items: center;
      gap: 7px;
    }

    .aero-pdf-viewer button {
      min-width: 29px;
      height: 27px;
      padding: 0 9px;
      color: #f3f7fc;
      font: 12px "Segoe UI", sans-serif;
      cursor: pointer;
      border: 1px solid #8195a7;
      border-radius: 4px;
      background: linear-gradient(
        180deg,
        #60798e 0%,
        #354d62 45%,
        #1d3041 52%,
        #405b72 100%
      );
      box-shadow:
        inset 0 1px 0 rgba(255,255,255,.35),
        0 1px 2px rgba(0,0,0,.5);
      text-shadow: 0 1px 2px #000;
    }

    .aero-pdf-viewer button:hover {
      background: linear-gradient(
        180deg,
        #8ca9bf,
        #49677e 48%,
        #2b455b
      );
      border-color: #c1d9eb;
    }

    .aero-pdf-viewer button:active {
      background: linear-gradient(180deg, #172633, #40596d);
      box-shadow: inset 0 2px 4px rgba(0,0,0,.6);
    }

    .aero-pdf-viewer button:disabled {
      opacity: .4;
      cursor: default;
    }

    .aero-pdf-viewer .aero-page {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: 12px;
      white-space: nowrap;
    }

    .aero-pdf-viewer .aero-page input {
      width: 43px;
      height: 25px;
      padding: 2px 4px;
      color: #172331;
      text-align: center;
      border: 1px solid #9aabba;
      border-radius: 3px;
      background: linear-gradient(#fff, #dce5ed);
      font: 12px "Segoe UI", sans-serif;
    }

    .aero-pdf-viewer .aero-total {
      opacity: .85;
    }

    .aero-pdf-viewer .aero-zoom-label {
      min-width: 40px;
      text-align: center;
      font-size: 12px;
    }

    .aero-pdf-viewer .aero-stage {
      position: relative;
      flex: 1;
      min-height: 0;
      overflow: auto;
      padding: 24px;
      display: flex;
      align-items: flex-start;
      justify-content: center;
      background:
        radial-gradient(ellipse at 50% 0%,
          rgba(103,135,160,.18),
          transparent 65%),
        linear-gradient(135deg, #252d38, #111720 70%);
    }

    .aero-pdf-viewer canvas {
      display: none;
      max-width: none;
      height: auto;
      background: white;
      box-shadow:
        0 5px 22px rgba(0,0,0,.65),
        0 0 0 1px rgba(255,255,255,.18);
    }

    .aero-pdf-viewer .aero-loading {
      margin: auto;
      color: #c5d4e2;
      font-size: 13px;
      text-shadow: 0 1px 3px #000;
    }

    @media (max-width: 480px) {
      .aero-pdf-viewer .aero-toolbar {
        padding: 6px;
        gap: 5px;
      }

      .aero-pdf-viewer .aero-stage {
        padding: 10px;
      }
    }
  `;

  script.parentNode.insertBefore(root, script);
  root.appendChild(style);

  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const stage = root.querySelector(".aero-stage");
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
    loading.textContent = "Rendering page…";

    try {
      const page = await pdf.getPage(pageNumber);
      if (version !== renderVersion) return;

      const viewport = page.getViewport({ scale: zoom });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);

      renderTask = page.render({
        canvasContext: ctx,
        viewport
      });

      await renderTask.promise;
      if (version !== renderVersion) return;

      canvas.style.display = "block";
      loading.style.display = "none";
      updateControls();
    } catch (error) {
      if (error && error.name === "RenderingCancelledException") return;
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

      const loadingTask = window.pdfjsLib.getDocument({
        url: pdfUrl
      });

      pdf = await loadingTask.promise;
      pageNumber = 1;

      updateControls();
      await renderPage();
    } catch (error) {
      loading.textContent =
        "Could not load PDF. Check the URL and PDF server CORS settings.";
      console.error("Aero Viewer load error:", error);
    }
  }

  root.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button || !pdf) return;

    const action = button.dataset.action;

    if (action === "prev" && pageNumber > 1) {
      pageNumber--;
      renderPage();
    }

    if (action === "next" && pageNumber < pdf.numPages) {
      pageNumber++;
      renderPage();
    }

    if (action === "plus") {
      zoom = Math.min(zoom + 0.15, 3);
      renderPage();
    }

    if (action === "minus") {
      zoom = Math.max(zoom - 0.15, 0.4);
      renderPage();
    }

    updateControls();
  });

  pageInput.addEventListener("change", () => {
    if (!pdf) return;

    const requested = Number(pageInput.value);
    if (!Number.isFinite(requested)) {
      updateControls();
      return;
    }

    pageNumber = Math.max(1, Math.min(pdf.numPages, Math.floor(requested)));
    renderPage();
  });

  updateControls();
  loadPdf();
})();
