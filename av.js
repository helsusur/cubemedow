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
  .aero-book{position:relative;flex:0 0 75px;height:135px;margin:0;padding:12px 5px;display:flex;align-items:center;justify-content:center;overflow:hidden;color:#fff5dc;font:bold 12px Georgia,serif;text-align:center;text-shadow:0 2px 3px #000;cursor:pointer;border:1px solid #ffffff50;border-radius:3px 5px 0 0;box-shadow:inset 4px 0 5px #ffffff26,inset -4px 0 5px #0005,3px 0 5px #0007;background:linear-gradient(90deg,#0005,transparent 18%,#ffffff20 45%,transparent 75%,#0005),var(--book-color,#37536a);writing-mode:vertical-rl;transition:transform .15s,filter .15s}
  .aero-book:hover{transform:translateY(-10px);filter:brightness(1.25)}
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
