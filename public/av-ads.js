/*
 * AI Vista — Adsterra 广告位加载器（v116，仅白名单域名由 /network.json 下发 __AV_ADSTERRA__）
 * 规则：
 *  - 只有 config/network.json ads.byDomain.<域名>.adsterra 有配置的域名才会被注入本脚本
 *  - 必须等 Cookie 同意里 Marketing 打开（或 GPC 未开启且非欧盟拒绝）才加载广告，同意前不请求任何广告脚本
 *  - 每个广告位单独放进自己的 iframe(srcdoc)，避免 Adsterra 脚本的全局 atOptions / document.write 互相打架或弄坏主页面
 *  - 位置：顶部横幅（电脑 728x90 / 手机 320x50）插在 header 后面；300x250 与 Native Banner 插在工具工作区（.workspace）后面，非工具页才插在 footer 前
 *  - 账号、付款、法务等页面不放广告
 */
(function () {
  "use strict";
  var cfg = window.__AV_ADSTERRA__;
  if (!cfg || (!(cfg.banners && cfg.banners.length) && !(cfg.native && cfg.native.length))) return;
  var win = window;
  var doc = document;
  var mounted = false;
  var SKIP = /^\/(account|pricing|checkout|admin|legal|privacy|terms|refund|cookies|login|signup)/i;

  function marketingAllowed() {
    try { return !!(win.AvConsent && win.AvConsent.has("marketing")); } catch (e) { return false; }
  }
  function ready(fn) {
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", fn);
    else fn();
  }
  function mkSlot() {
    var wrap = doc.createElement("div");
    wrap.setAttribute("data-av-ad", "1");
    wrap.style.cssText = "margin:18px auto;display:flex;flex-direction:column;align-items:center;gap:4px;clear:both;max-width:100%;box-sizing:border-box;";
    var label = doc.createElement("span");
    label.textContent = "Sponsored";
    label.style.cssText = "font:600 10px/1.2 system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#9ca3af;";
    wrap.appendChild(label);
    var box = doc.createElement("div");
    box.style.cssText = "position:relative;max-width:100%;overflow:hidden;line-height:0;";
    wrap.appendChild(box);
    return { wrap: wrap, box: box };
  }
  function escAttr(s) { return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); }
  function bannerDoc(u) {
    var opt = JSON.stringify({ key: u.key, format: "iframe", height: u.height, width: u.width, params: {} });
    return '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}</style></head><body>' +
      '<script>atOptions=' + opt + ';<\/script>' +
      '<script src="' + escAttr(u.src) + '"><\/script>' +
      '</body></html>';
  }
  function nativeDoc(n) {
    return '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}</style></head><body>' +
      '<div id="' + escAttr(n.containerId) + '"></div>' +
      '<script async fetchpriority="high" data-cfasync="false" src="' + escAttr(n.src) + '"><\/script>' +
      '<script>(function(){var last=-1;function send(){try{var h=Math.max(document.documentElement.scrollHeight||0,document.body?document.body.scrollHeight:0);if(h>0&&Math.abs(h-last)>2){last=h;parent.postMessage({avAdHeight:h},"*");}}catch(e){}}setInterval(send,600);window.addEventListener("load",send);send();})();<\/script>' +
      '</body></html>';
  }
  function makeFrame(w, h, srcdoc, title) {
    var f = doc.createElement("iframe");
    f.title = title || "Advertisement";
    f.setAttribute("scrolling", "no");
    f.setAttribute("frameborder", "0");
    f.setAttribute("data-av-ad", "1");
    f.style.cssText = "display:block;border:0;width:" + w + "px;height:" + h + "px;max-width:100%;background:transparent;";
    f.srcdoc = srcdoc;
    return f;
  }
  function pickBanner(banners, w, h) {
    for (var i = 0; i < banners.length; i++) {
      if (banners[i].width === w && banners[i].height === h) return banners[i];
    }
    return null;
  }

  function mount() {
    if (mounted) return;
    if (SKIP.test(location.pathname)) return;
    mounted = true;
    ready(function () {
      var banners = cfg.banners || [];
      var natives = cfg.native || [];
      var mobile = false;
      try { mobile = !!(win.matchMedia && win.matchMedia("(max-width: 720px)").matches); } catch (e) {}
      var topUnit = mobile ? (pickBanner(banners, 320, 50) || pickBanner(banners, 300, 250)) : (pickBanner(banners, 728, 90) || pickBanner(banners, 300, 250));
      var midUnit = pickBanner(banners, 300, 250);
      if (midUnit === topUnit) midUnit = null;
      var usedTop = false;

      // 顶部横幅：紧跟 header 后面（没有 header 就放内容底部容器最前）
      if (topUnit) {
        var t = mkSlot();
        t.box.appendChild(makeFrame(topUnit.width, topUnit.height, bannerDoc(topUnit), "Advertisement"));
        var header = doc.querySelector("header");
        if (header && header.parentNode) { header.parentNode.insertBefore(t.wrap, header.nextSibling); usedTop = true; }
      }

      // 广告容器：工具页插在 .workspace 后面（工具结果下方、推荐工具/页脚之前）；其他页面才放 footer 前
      var root = doc.createElement("div");
      root.id = "av-ads-root";
      root.style.cssText = "width:100%;max-width:100%;box-sizing:border-box;";
      if (topUnit && !usedTop) {
        var t2 = mkSlot();
        t2.box.appendChild(makeFrame(topUnit.width, topUnit.height, bannerDoc(topUnit), "Advertisement"));
        root.appendChild(t2.wrap);
      }
      if (midUnit) {
        var m = mkSlot();
        m.box.appendChild(makeFrame(midUnit.width, midUnit.height, bannerDoc(midUnit), "Advertisement"));
        root.appendChild(m.wrap);
      }
      for (var i = 0; i < natives.length; i++) {
        var n = natives[i];
        var s = mkSlot();
        var f = makeFrame(300, 280, nativeDoc(n), "Sponsored links");
        f.style.width = "100%";
        f.style.maxWidth = "360px";
        s.box.appendChild(f);
        root.appendChild(s.wrap);
      }
      if (!root.childNodes.length) return;
      var ws = doc.querySelector("main .workspace, .workspace");
      if (ws && ws.parentNode) {
        ws.parentNode.insertBefore(root, ws.nextSibling);
        return;
      }
      var footer = doc.querySelector("footer");
      if (footer && footer.parentNode) footer.parentNode.insertBefore(root, footer);
      else doc.body.appendChild(root);
    });
  }

  win.addEventListener("message", function (e) {
    var d = e && e.data;
    if (!d || typeof d.avAdHeight !== "number") return;
    try {
      var h = Math.max(60, Math.min(600, Math.round(d.avAdHeight)));
      var all = doc.querySelectorAll('iframe[data-av-ad="1"]');
      for (var i = 0; i < all.length; i++) {
        if (all[i].contentWindow === e.source) { all[i].style.height = h + "px"; break; }
      }
    } catch (err) {}
  });

  if (marketingAllowed()) {
    mount();
  } else {
    doc.addEventListener("av:consent", function () { if (marketingAllowed()) mount(); });
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (marketingAllowed()) { clearInterval(timer); mount(); }
      else if (tries > 30) clearInterval(timer);
    }, 1000);
  }
})();