
(function () {
  const script = document.currentScript;

  const pdfURL = script.getAttribute("filesrc");
  const widthValue = script.getAttribute("width") || "devicewidth";
  const heightValue = script.getAttribute("height") || "750";

  const width = widthValue.toLowerCase() === "devicewidth"
    ? "100%"
    : Number(widthValue) + "px";

  const height = Number(heightValue) + "px";

  if (!pdfURL) {
    console.error("Aero PDF: Missing filesrc.");
    return;
  }

  if (!/^\d+$/.test(heightValue) ||
      (widthValue.toLowerCase() !== "devicewidth" &&
       !/^\d+$/.test(widthValue))) {
    console.error("Aero PDF: Width and height must be pixels or devicewidth.");
    return;
  }

  const root = document.createElement("div");

  root.style.cssText = `
    width:${width};
    height:${height};
    display:block;
    overflow:hidden;
    font-family:'Segoe UI',Tahoma,sans-serif;
    color:#e7f3ff;
    isolation:isolate;
    border:1px solid #7894a9;
    border-radius:9px;
    background:#101a27;
    box-shadow:0 8px 24px #0009,inset 0 1px #fff9;
  `;

  root.innerHTML = `
    <div style="
      display:flex;align-items:center;gap:10px;
      flex-wrap:wrap;padding:10px;
      min-height:49px;
      background:linear-gradient(180deg,
        #a8c5d866,#526b8288,#172b40ee,
        #071322f5,#344e63);
      border-bottom:1px solid #90b8d5;
      box-shadow:inset 0 1px #ffffffaa;
    ">
      <button data-action="prev">◀</button>
      <input data-page type="number" min="1" value="1">
      <span data-count>of 0</span>
      <button data-action="next">▶</button>
      <span style="width:1px;height:25px;background:#8195a855"></span>
      <button data-action="minus">−</button>
      <span data-zoom>100%</span>
      <button data-action="plus">＋</button>
      <button data-action="full">⛶</button>
    </div>

    <div data-status style="
      height:23px;padding:4px 9px;
      font-size:11px;color:#c2d7e8;
      background:linear-gradient(#263b50,#101f30);
      border-bottom:1px solid #526b80;
    ">Loading document...</div>

    <div data-area style="
      height:calc(100% - 75px);
      overflow:auto;
      padding:25px 12px;
      text-align:center;
      background:
        radial-gradient(ellipse at 50% 0%,#405b73,transparent 65%),
        linear-gradient(#172a3e,#0b1725 65%,#070e18);
    ">
      <canvas data-canvas style="
        display:block;margin:0 auto 20px;
        max-width:100%;height:auto;
        background:white;
        border:1px solid #c5d1dc;
        box-shadow:0 10px 28px #000c;
      "></canvas>
    </div>
  `;

  const style = document.createElement("style");

  style.textContent = `
    .aero-embed button {
      cursor:pointer;
      min-width:29px;
      height:27px;
      padding:3px 10px;
      color:#eaf7ff;
      font:600 12px 'Segoe UI',sans-serif;
      text-shadow:0 1px 2px #000;
      border:1px solid #718ca2;
      border-radius:4px;
      background:linear-gradient(180deg,
        #e2f4ff,#91b4ce 5%,#49657e 15%,
        #203950 48%,#0b1c30 51%,#7895aa);
      box-shadow:inset 0 1px #fff9,0 2px 3px #0009;
    }
    .aero-embed button:hover {
      border-color:#c0e8ff;
      background:linear-gradient(#fff,#b6e3fc,#214967,#8cbad4);
      box-shadow:0 0 7px #8bd6ff88;
    }
    .aero-embed input {
      width:44px;height:24px;
      padding:3px;text-align:center;
      color:#f0f8ff;
      background:linear-gradient(#071321,#263e52);
      border:1px solid #7791a5;
      border-radius:3px;
    }
    .aero-embed [data-count],
    .aero-embed [data-zoom] {
      font-size:12px;color:#e0f0fc;
      white-space:nowrap;
    }
    .aero-embed [data-area]::-webkit-scrollbar {
      width:14px;
    }
    .aero-embed [data-area]::-webkit-scrollbar-track {
      background:#101c2a;
    }
    .aero-embed [data-area]::-webkit-scrollbar-thumb {
      border:1px solid #819caf;
      background:linear-gradient(90deg,#263f56,#91aabb,#354e64);
    }
    .aero-embed:fullscreen {
      width:100%!important;
      height:100vh!important;
      border-radius:0;
    }
    .aero-embed:fullscreen [data-area] {
      height:calc(100% - 75px)!important;
    }
  `;

  root.classList.add("aero-embed");

  script.parentNode.insertBefore(root, script);
  root.appendChild(style);

  const $ = selector => root.querySelector(selector);

  let pdf = null;
  let page = 1;
  let zoom = 1;
  let busy = false;
  let pending = null;

  const canvas = $("[data-canvas]");
  const ctx = canvas.getContext("2d");

  function render(n) {
    if (busy) {
      pending = n;
      return;
    }

    busy = true;

    pdf.getPage(n).then(p => {
      const v = p.getViewport({scale: zoom});
      const d = window.devicePixelRatio || 1;

      canvas.width = Math.floor(v.width * d);
      canvas.height = Math.floor(v.height * d);
      canvas.style.width = v.width + "px";
      canvas.style.height = v.height + "px";

      return p.render({
        canvasContext: ctx,
        viewport: v,
        transform: d !== 1 ? [d,0,0,d,0,0] : null
      }).promise;
    }).then(() => {
      page = n;
      $("[data-page]").value = n;
      $("[data-zoom]").textContent = Math.round(zoom*100)+"%";
      $("[data-status]").textContent = "Page "+n+" of "+pdf.numPages;
    }).catch(e => {
      $("[data-status]").textContent = "Unable to render PDF page.";
      console.error(e);
    }).finally(() => {
      busy = false;
      if (pending !== null) {
        const next = pending;
        pending = null;
        render(next);
      }
    });
  }

  function loadPDF() {
    pdfjsLib.getDocument(pdfURL).promise.then(doc => {
      pdf = doc;
      $("[data-count]").textContent = "of "+doc.numPages;
      render(1);
    }).catch(e => {
      $("[data-status]").textContent = "PDF failed to load. Check URL and permissions.";
      console.error(e);
    });
  }

  root.addEventListener("click", e => {
    const button = e.target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;

    if (action === "prev" && page > 1) render(page-1);
    if (action === "next" && page < pdf.numPages) render(page+1);

    if (action === "plus") {
      zoom = Math.min(3,zoom+.2);
      render(page);
    }

    if (action === "minus") {
      zoom = Math.max(.4,zoom-.2);
      render(page);
    }

    if (action === "full") {
      if (!document.fullscreenElement) root.requestFullscreen();
      else document.exitFullscreen();
    }
  });

  $("[data-page]").addEventListener("change", () => {
    const n = Number($("[data-page]").value);
    if (pdf && n >= 1 && n <= pdf.numPages) render(n);
  });

  function start() {
    if (window.pdfjsLib) {
      pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      loadPDF();
      return;
    }

    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";

    s.onload = () => {
      pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      loadPDF();
    };

    s.onerror = () => {
      $("[data-status]").textContent = "PDF.js failed to load.";
    };

    document.head.appendChild(s);
  }

  start();
})();
