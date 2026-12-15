(function () {
  "use strict";

  var OWNER = "CodeXyLabs";
  var REPO = "OpenMarket";
  var BRANCH = "main";
  var API = "https://api.github.com";
  var UPLOADS = "https://uploads.github.com";
  var ADMIN_EMAIL = "admin@openmarket.app";
  var KEY = "OpenMarketVault2026";
  var NEW_PERIOD_MS = 7 * 24 * 3600 * 1000;

  var state = {
    apps: [],
    query: "",
    category: "all",
    sort: "new",
    view: "catalog",
    favorites: loadFavorites(),
    token: "",
    admin: sessionStorage.getItem("om-admin") || "",
    history: loadHistory()
  };

  var els = {
    list: document.getElementById("appList"),
    empty: document.getElementById("emptyState"),
    search: document.getElementById("searchInput"),
    clearSearch: document.getElementById("clearSearch"),
    resultCount: document.getElementById("resultCount"),
    sortBtn: document.getElementById("sortBtn"),
    chips: document.getElementById("categoryChips"),
    tagRow: document.getElementById("tagRow"),
    recentSection: document.getElementById("recentSection"),
    recentRow: document.getElementById("recentRow"),
    homeHeader: document.getElementById("homeHeader"),
    newRow: document.getElementById("newRow"),
    topRow: document.getElementById("topRow"),
    heroSub: document.getElementById("heroSub"),
    modal: document.getElementById("modalBackdrop"),
    modalBody: document.getElementById("appModal"),
    toast: document.getElementById("toast"),
    loginBox: document.getElementById("loginBox"),
    uploadForm: document.getElementById("uploadForm"),
    loginMsg: document.getElementById("loginMsg"),
    uploadMsg: document.getElementById("uploadMsg"),
    progress: document.getElementById("uploadProgress"),
    dock: document.getElementById("dock"),
    viewFavorites: document.getElementById("viewFavorites"),
    viewUpdates: document.getElementById("viewUpdates"),
    viewUpload: document.getElementById("viewUpload"),
    viewAbout: document.getElementById("viewAbout"),
    scroll: document.getElementById("scroll")
  };

  var SORTS = [
    { id: "new", label: "Сначала новые" },
    { id: "name", label: "По названию" },
    { id: "size", label: "По размеру" },
    { id: "popular", label: "По скачиваниям" }
  ];

  function loadFavorites() {
    try { return new Set(JSON.parse(localStorage.getItem("om-favorites") || "[]")); }
    catch (e) { return new Set(); }
  }
  function saveFavorites() {
    try { localStorage.setItem("om-favorites", JSON.stringify(Array.from(state.favorites))); } catch (e) { }
  }
  function loadHistory() {
    try { return JSON.parse(localStorage.getItem("om-history") || "[]").filter(Boolean); }
    catch (e) { return []; }
  }
  function saveHistory() {
    try { localStorage.setItem("om-history", JSON.stringify(state.history.slice(0, 10))); } catch (e) { }
  }

  function toast(text) {
    els.toast.textContent = text;
    els.toast.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { els.toast.classList.add("hidden"); }, 2600);
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function decodeTokenFile(raw) {
    raw = (raw || "").trim();
    if (raw.indexOf("omv1:") !== 0) return "";
    var bin = atob(raw.slice(5));
    var key = new TextEncoder().encode(KEY);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) ^ key[i % key.length];
    return new TextDecoder().decode(bytes).trim();
  }
  function fromBase64Utf8(b64) {
    var bin = atob((b64 || "").replace(/\s/g, ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function toBase64Utf8(text) {
    var bytes = new TextEncoder().encode(text);
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function api(path, options) {
    options = options || {};
    var headers = Object.assign({
      "Accept": "application/vnd.github+json",
      "Authorization": "Bearer " + state.token,
      "X-GitHub-Api-Version": "2022-11-28"
    }, options.headers || {});
    return fetch(API + path, Object.assign({}, options, { headers: headers })).then(function (res) {
      if (!res.ok) {
        return res.text().then(function (text) {
          throw new Error("GitHub " + res.status + ": " + (text || res.statusText));
        });
      }
      return res.json();
    });
  }

  function loadToken() {
    return fetch("token.dat", { cache: "no-store" })
      .then(function (res) { return res.ok ? res.text() : ""; })
      .then(function (text) {
        state.token = decodeTokenFile(text);
        if (!state.token) throw new Error("Токен доступа не найден (token.dat)");
        return state.token;
      });
  }

  function loadMedia() {
    return fetch("assets/apps/media.json", { cache: "no-store" })
      .then(function (res) { return res.ok ? res.json() : {}; })
      .catch(function () { return {}; })
      .then(function (map) { state.media = map || {}; });
  }

  function loadApps() {
    return api("/repos/" + OWNER + "/" + REPO + "/contents/apps.json?ref=" + BRANCH + "&t=" + Date.now())
      .then(function (file) {
        var list = JSON.parse(fromBase64Utf8(file.content));
        return Array.isArray(list) ? list : [];
      });
  }

  function visibleApps() {
    return state.apps.filter(function (app) {
      if (!app || !app.id || !app.name) return false;
      if (app.moderationStatus === "rejected" || app.moderationStatus === "pending") return false;
      if (app.isPreorder || !app.downloadUrl) return false;
      if (typeof app.trustLevel === "number" && app.trustLevel < 45) return false;
      return true;
    });
  }

  function isGame(app) { return String(app.category || "").toLowerCase() === "game"; }
  function formatSize(bytes) {
    bytes = Number(bytes) || 0;
    if (bytes < 1024) return bytes + " Б";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " КБ";
    return (bytes / (1024 * 1024)).toFixed(1) + " МБ";
  }
  function isNew(app) { return Date.now() - (Number(app.uploadedAt) || 0) <= NEW_PERIOD_MS; }

  function filtered() {
    var q = state.query.trim().toLowerCase();
    var list = visibleApps().filter(function (app) {
      if (state.category === "app" && isGame(app)) return false;
      if (state.category === "game" && !isGame(app)) return false;
      if (!q) return true;
      var hay = [app.name, app.developer, app.description, app.category, app.subcategory].concat(app.tags || []).join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    list.sort(function (a, b) {
      switch (state.sort) {
        case "name": return String(a.name).localeCompare(String(b.name), "ru");
        case "size": return (Number(b.sizeBytes) || 0) - (Number(a.sizeBytes) || 0);
        case "popular": return (Number(b.downloads) || 0) - (Number(a.downloads) || 0);
        default: return (Number(b.uploadedAt) || 0) - (Number(a.uploadedAt) || 0);
      }
    });
    return list;
  }

  /* ---------- приватные картинки через API ---------- */
  var blobCache = {};

  function resolveAssetUrl(downloadUrl) {
    var marker = "/releases/download/";
    var idx = String(downloadUrl).indexOf(marker);
    if (idx === -1) return Promise.resolve(downloadUrl);
    var rest = downloadUrl.slice(idx + marker.length);
    var parts = rest.split("/");
    var tag = decodeURIComponent(parts[0]);
    var fileName = decodeURIComponent(parts.slice(1).join("/"));
    return api("/repos/" + OWNER + "/" + REPO + "/releases/tags/" + encodeURIComponent(tag))
      .then(function (release) {
        var asset = (release.assets || []).filter(function (a) { return a.name === fileName; })[0];
        return asset ? asset.url : downloadUrl;
      });
  }

  function fetchAssetBlob(url) {
    if (blobCache[url]) return Promise.resolve(blobCache[url]);
    return resolveAssetUrl(url).then(function (resolved) {
      var target = resolved || url;
      var headers = { "Accept": "application/octet-stream" };
      if (target.indexOf("api.github.com") !== -1) headers["Authorization"] = "Bearer " + state.token;
      return fetch(target, { headers: headers }).then(function (res) {
        if (!res.ok) throw new Error("asset " + res.status);
        return res.blob();
      });
    }).then(function (blob) {
      var objectUrl = URL.createObjectURL(blob);
      blobCache[url] = objectUrl;
      return objectUrl;
    });
  }

  function hydrateImages(container) {
    if (!container) return;
    Array.prototype.slice.call(container.querySelectorAll("img[data-asset]")).forEach(function (img) {
      var url = img.getAttribute("data-asset");
      if (!url) return;
      fetchAssetBlob(url).then(function (objectUrl) {
        img.src = objectUrl;
        img.style.display = "block";
      }).catch(function () { img.remove(); });
    });
  }

  /* ---------- рендер ---------- */
  function iconSrc(app) {
    var entry = state.media[app.id];
    if (entry && entry.icon) return entry.icon;
    return "";
  }

  function shotSrcs(app) {
    var entry = state.media[app.id];
    if (entry && entry.screenshots && entry.screenshots.length) return entry.screenshots;
    return app.screenshots || [];
  }

  function iconHtml(app, cls) {
    var letter = esc(String(app.name).slice(0, 1).toUpperCase());
    var local = iconSrc(app);
    var inner;
    if (local) {
      inner = '<img src="' + esc(local) + '" alt="" loading="lazy" onerror="this.remove()"><span>' + letter + '</span>';
    } else if (app.iconUrl) {
      inner = '<img data-asset="' + esc(app.iconUrl) + '" alt="" loading="lazy" onerror="this.remove()"><span>' + letter + '</span>';
    } else {
      inner = '<span>' + letter + '</span>';
    }
    return '<div class="' + cls + '">' + inner + '</div>';
  }

  function miniCard(app) {
    var local = iconSrc(app);
    var imgTag = local
      ? '<img src="' + esc(local) + '" alt="" loading="lazy" onerror="this.remove()"><span>' + esc(String(app.name).slice(0, 1).toUpperCase()) + '</span>'
      : (app.iconUrl
        ? '<img data-asset="' + esc(app.iconUrl) + '" alt="" loading="lazy" onerror="this.remove()"><span>' + esc(String(app.name).slice(0, 1).toUpperCase()) + '</span>'
        : '<span>' + esc(String(app.name).slice(0, 1).toUpperCase()) + '</span>');
    return '<button class="mini" type="button" data-open="' + esc(app.id) + '">' +
      '<div class="mini__icon">' + imgTag + '</div>' +
      '<div class="mini__name">' + esc(app.name) + '</div>' +
      '<div class="mini__sub">' + (isGame(app) ? "Игра" : "Приложение") + '</div>' +
      '</button>';
  }

  function rowHtml(app) {
    var isFav = state.favorites.has(app.id);
    return '<button class="row" type="button" data-open="' + esc(app.id) + '">' +
      iconHtml(app, "row__icon") +
      '<div class="row__main">' +
        '<div class="row__name-line"><span class="row__name">' + esc(app.name) + '</span>' +
          (isNew(app) ? '<span class="row__new">NEW</span>' : '') +
          (app.scanLevel === "safe" ? '<span class="badge badge--brand" style="font-size:10px;padding:2px 7px">Проверено</span>' : '') +
        '</div>' +
        '<div class="row__dev">' + esc(app.developer || "OpenMarket") + '</div>' +
      '</div>' +
      '<div class="row__side">' +
        '<span class="row__rating">' + (isGame(app) ? "Игра" : "Прил.") + '</span>' +
        '<span class="row__size">' + formatSize(app.sizeBytes) + '</span>' +
      '</div>' +
      '<span class="row__fav' + (isFav ? " is-active" : "") + '" role="button" aria-label="В избранное" data-fav="' + esc(app.id) + '">' + (isFav ? "★" : "☆") + '</span>' +
      '</button>';
  }

  function renderTags() {
    var counts = {};
    visibleApps().forEach(function (app) {
      (app.tags || []).forEach(function (tag) { if (tag) counts[tag] = (counts[tag] || 0) + 1; });
    });
    var tags = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); }).slice(0, 14);
    els.tagRow.innerHTML = tags.map(function (t) { return '<span class="chip" style="cursor:default">' + esc(t) + '</span>'; }).join('');
    els.tagRow.classList.toggle("hidden", tags.length === 0);
  }

  function renderHome() {
    var list = visibleApps();
    els.heroSub.textContent = "Apps and games: " + list.length;
    var fresh = list.slice().sort(function (a, b) { return (Number(b.uploadedAt) || 0) - (Number(a.uploadedAt) || 0); }).slice(0, 10);
    var top = list.slice().sort(function (a, b) { return (Number(b.downloads) || 0) - (Number(a.downloads) || 0) || (Number(b.uploadedAt) || 0) - (Number(a.uploadedAt) || 0); }).slice(0, 10);
    els.newRow.innerHTML = fresh.map(miniCard).join("");
    els.topRow.innerHTML = top.map(miniCard).join("");
    hydrateImages(els.newRow);
    hydrateImages(els.topRow);
    var recent = state.history.map(function (id) { return list.filter(function (a) { return a.id === id; })[0]; }).filter(Boolean);
    els.recentSection.classList.toggle("hidden", recent.length === 0);
    els.recentRow.innerHTML = recent.map(miniCard).join("");
    hydrateImages(els.recentRow);
  }

  function renderCatalog() {
    var list = filtered();
    els.resultCount.textContent = "Приложений: " + list.length;
    els.list.innerHTML = list.map(rowHtml).join("");
    els.empty.classList.toggle("hidden", list.length > 0);
    els.homeHeader.classList.toggle("hidden", state.query.trim() !== "");
    hydrateImages(els.list);
  }

  function renderFavorites() {
    var list = visibleApps().filter(function (app) { return state.favorites.has(app.id); });
    els.viewFavorites.innerHTML = '<h2 class="view__title">Избранное</h2>' +
      (list.length ? '<div class="list" style="padding:0;margin:0 -12px">' + list.map(rowHtml).join("") + '</div>'
        : '<div class="empty">Пока пусто. Отмечайте приложения звёздочкой.</div>');
    hydrateImages(els.viewFavorites);
  }

  function renderUpdates() {
    var list = visibleApps().slice().sort(function (a, b) { return (Number(b.uploadedAt) || 0) - (Number(a.uploadedAt) || 0); }).slice(0, 12);
    els.viewUpdates.innerHTML = '<h2 class="view__title">Новые поступления</h2>' +
      (list.length ? '<div class="list" style="padding:0;margin:0 -12px">' + list.map(rowHtml).join("") + '</div>'
        : '<div class="empty">Пока пусто.</div>');
    hydrateImages(els.viewUpdates);
  }

  function renderView() {
    var catalog = state.view === "catalog";
    els.list.classList.toggle("hidden", !catalog);
    els.search.parentElement.classList.toggle("hidden", !catalog);
    els.chips.classList.toggle("hidden", !catalog);
    els.tagRow.classList.toggle("hidden", !catalog || els.tagRow.children.length === 0);
    els.resultCount.parentElement.classList.toggle("hidden", !catalog);
    if (catalog) {
      renderHome();
      renderCatalog();
    } else {
      els.homeHeader.classList.add("hidden");
      els.recentSection.classList.add("hidden");
      els.empty.classList.add("hidden");
    }
    els.viewFavorites.classList.toggle("hidden", state.view !== "favorites");
    els.viewUpdates.classList.toggle("hidden", state.view !== "updates");
    els.viewUpload.classList.toggle("hidden", state.view !== "upload");
    els.viewAbout.classList.toggle("hidden", state.view !== "about");
    if (state.view === "favorites") renderFavorites();
    if (state.view === "updates") renderUpdates();
    Array.prototype.forEach.call(els.dock.children, function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-view") === state.view);
    });
  }

  /* ---------- карточка приложения ---------- */
  function currentAppId() {
    return new URLSearchParams(location.search).get("app") || "";
  }

  function openApp(id, push) {
    var app = state.apps.filter(function (a) { return a.id === id; })[0];
    if (!app) return;
    if (state.history[0] !== id) {
      state.history = [id].concat(state.history.filter(function (x) { return x !== id; })).slice(0, 10);
      saveHistory();
    }
    var shots = shotSrcs(app).filter(Boolean).map(function (src) {
      var local = src.indexOf("assets/apps/") === 0;
      return local
        ? '<img src="' + esc(src) + '" alt="Скриншот" loading="lazy" onerror="this.remove()">'
        : '<img data-asset="' + esc(src) + '" alt="Скриншот" loading="lazy" onerror="this.remove()">';
    }).join("");
    var tags = (app.tags || []).filter(Boolean).map(function (tag) { return '<span class="badge">' + esc(tag) + '</span>'; }).join("");
    var perms = (app.permissions || []).filter(Boolean).slice(0, 20).map(function (p) {
      return '<span class="badge">' + esc(p.split(".").pop()) + '</span>';
    }).join("");
    var isFav = state.favorites.has(app.id);
    els.modalBody.innerHTML =
      '<div class="modal__head">' +
        iconHtml(app, "modal__icon") +
        '<div style="flex:1;min-width:0">' +
          '<h2>' + esc(app.name) + '</h2>' +
          '<p class="modal__dev">' + esc(app.developer || "OpenMarket") + '</p>' +
          '<div class="modal__meta">' +
            '<span class="badge' + (isGame(app) ? " badge--brand" : "") + '">' + (isGame(app) ? "Игра" : "Приложение") + '</span>' +
            (app.sizeBytes ? '<span class="badge">' + formatSize(app.sizeBytes) + '</span>' : '') +
            (app.versionCode ? '<span class="badge">Версия ' + esc(app.versionCode) + '</span>' : '') +
            (app.scanLevel === "safe" ? '<span class="badge badge--brand">Проверено ИИ</span>' : '') +
          '</div>' +
        '</div>' +
        '<button class="iconbtn iconbtn--close" id="modalClose" type="button" aria-label="Закрыть">✕</button>' +
      '</div>' +
      '<div class="modal__actions">' +
        '<button class="btn btn--filled" id="appDownload" type="button">⬇ Скачать</button>' +
        '<button class="btn" id="appShare" type="button">🔗 Поделиться</button>' +
        '<button class="btn" id="appFav" type="button">' + (isFav ? "★ В избранном" : "☆ В избранное") + '</button>' +
      '</div>' +
      (shots ? '<div class="shots">' + shots + '</div>' : '') +
      '<div class="block"><h3>Описание</h3><p>' + esc(app.description || "Описание не указано.") + '</p></div>' +
      (app.changelog ? '<div class="block"><h3>Что нового</h3><p>' + esc(app.changelog) + '</p></div>' : '') +
      (tags ? '<div class="block"><h3>Теги</h3><ul class="details-list">' + tags + '</ul></div>' : '') +
      (perms ? '<div class="block"><h3>Разрешения</h3><ul class="details-list">' + perms + '</ul></div>' : '') +
      (app.sha256 ? '<div class="block"><h3>SHA-256</h3><p style="font-family:monospace;font-size:12px;word-break:break-all">' + esc(app.sha256) + '</p></div>' : '');
    els.modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    hydrateImages(els.modalBody);
    document.getElementById("modalClose").addEventListener("click", closeModal);
    document.getElementById("appDownload").addEventListener("click", function () { openInApp(app); });
    document.getElementById("appShare").addEventListener("click", function () { shareApp(app); });
    document.getElementById("appFav").addEventListener("click", function () {
      toggleFavorite(app.id);
      openApp(app.id, false);
    });
    if (push !== false) {
      try { history.pushState({ app: app.id }, "", location.pathname + "?app=" + encodeURIComponent(app.id)); } catch (e) { }
    }
  }

  function closeModal() {
    els.modal.classList.add("hidden");
    document.body.style.overflow = "";
    if (currentAppId()) {
      try { history.pushState({}, "", location.pathname); } catch (e) { }
    }
  }

  function toggleFavorite(id) {
    if (state.favorites.has(id)) state.favorites.delete(id);
    else state.favorites.add(id);
    saveFavorites();
    renderCatalog();
    if (state.view === "favorites") renderFavorites();
    if (state.view === "updates") renderUpdates();
  }

  function shareLink(app) {
    return location.origin + location.pathname + "?app=" + encodeURIComponent(app.id);
  }

  function shareApp(app) {
    var url = shareLink(app);
    if (navigator.share) {
      navigator.share({ title: app.name + " — OpenMarket", text: (app.name || "Приложение") + " в OpenMarket", url: url }).catch(function () { });
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { toast("Ссылка скопирована"); }, function () { prompt("Скопируйте ссылку:", url); });
    } else {
      prompt("Скопируйте ссылку:", url);
    }
  }

  function latestApkUrl() {
    var link = document.getElementById("downloadLatest");
    var href = link ? link.getAttribute("href") : "assets/openmarket-4.51.apk";
    return new URL(href, location.href).href;
  }

  function openInApp(app) {
    var deep = "openmarket://app/" + encodeURIComponent(app.id);
    var isAndroid = /Android/i.test(navigator.userAgent || "");
    if (isAndroid) {
      var fallback = encodeURIComponent(latestApkUrl());
      var intent = "intent://app/" + encodeURIComponent(app.id) +
        "#Intent;scheme=openmarket;package=com.codexy.openmarket;S.browser_fallback_url=" + fallback + ";end";
      window.location.href = intent;
      return;
    }
    var start = Date.now();
    var hidden = false;
    var onHide = function () { hidden = true; };
    document.addEventListener("visibilitychange", onHide);
    window.location.href = deep;
    setTimeout(function () {
      document.removeEventListener("visibilitychange", onHide);
      if (!hidden && !document.hidden && Date.now() - start < 2500) {
        window.open(latestApkUrl(), "_blank", "noopener");
        toast("Установите OpenMarket на телефон, чтобы открыть карточку");
      }
    }, 1400);
  }

  function downloadApp(app) {
    var btn = document.getElementById("appDownload");
    if (btn) { btn.disabled = true; btn.textContent = "Загрузка…"; }
    resolveAssetUrl(app.downloadUrl).then(function (url) {
      if (url === app.downloadUrl && url.indexOf("api.github.com") === -1) {
        window.open(url, "_blank", "noopener");
        return null;
      }
      return fetch(url, { headers: { "Authorization": "Bearer " + state.token, "Accept": "application/octet-stream" } })
        .then(function (res) {
          if (!res.ok) throw new Error("Не удалось скачать (" + res.status + ")");
          return res.blob();
        }).then(function (blob) {
          var link = document.createElement("a");
          link.href = URL.createObjectURL(blob);
          link.download = app.fileName || (String(app.name).replace(/[^\w.-]+/g, "_") + ".apk");
          document.body.appendChild(link);
          link.click();
          setTimeout(function () { URL.revokeObjectURL(link.href); link.remove(); }, 4000);
        });
    }).catch(function () {
      window.open(app.downloadUrl, "_blank", "noopener");
      toast("Открываю ссылку на скачивание");
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = "⬇ Скачать APK"; }
    });
  }

  /* ---------- загрузка (админ) ---------- */
  function sha256Hex(buffer) {
    return crypto.subtle.digest("SHA-256", buffer).then(function (digest) {
      return Array.from(new Uint8Array(digest)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    });
  }

  function login() {
    var email = document.getElementById("adminEmail").value.trim().toLowerCase();
    var password = document.getElementById("adminPassword").value;
    if (!email || !password) { els.loginMsg.textContent = "Введите email и пароль."; return; }
    els.loginMsg.textContent = "Проверяем…";
    api("/repos/" + OWNER + "/" + REPO + "/contents/users.txt?ref=" + BRANCH + "&t=" + Date.now())
      .then(function (file) {
        var lines = fromBase64Utf8(file.content).split(/\r?\n/).filter(function (l) { return l && l.charAt(0) !== "#"; });
        var record = null;
        lines.forEach(function (line) {
          var p = line.split("|");
          if ((p[0] || "").toLowerCase() === email) record = { email: p[0], salt: p[1], hash: p[2], role: p[4] || "user" };
        });
        if (!record) throw new Error("Аккаунт не найден.");
        return crypto.subtle.digest("SHA-256", new TextEncoder().encode(record.salt + ":" + password))
          .then(function (digest) {
            var hex = Array.from(new Uint8Array(digest)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
            if (hex.toLowerCase() !== String(record.hash).toLowerCase()) throw new Error("Неверный пароль.");
            if (!(email === ADMIN_EMAIL || record.role === "admin" || record.role === "owner")) throw new Error("Нужны права администратора.");
            state.admin = email;
            sessionStorage.setItem("om-admin", email);
            showUploadForm();
          });
      })
      .catch(function (err) { els.loginMsg.textContent = err.message || "Ошибка входа."; });
  }

  function showUploadForm() {
    els.loginBox.classList.add("hidden");
    els.uploadForm.classList.remove("hidden");
    els.uploadMsg.textContent = "Вы вошли как " + state.admin;
  }

  function uploadAsset(releaseId, name, blob, onProgress) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open("POST", UPLOADS + "/repos/" + OWNER + "/" + REPO + "/releases/" + releaseId + "/assets?name=" + encodeURIComponent(name));
      xhr.setRequestHeader("Authorization", "Bearer " + state.token);
      xhr.setRequestHeader("Accept", "application/vnd.github+json");
      xhr.setRequestHeader("Content-Type", "application/octet-stream");
      xhr.upload.onprogress = function (ev) {
        if (ev.lengthComputable && onProgress) onProgress(ev.loaded / ev.total);
      };
      xhr.onload = function () {
        if (xhr.status >= 200 && xhr.status < 300) {
          try { resolve(JSON.parse(xhr.responseText)); } catch (e) { reject(new Error("Некорректный ответ GitHub")); }
        } else {
          reject(new Error("GitHub " + xhr.status + ": " + xhr.responseText.slice(0, 200)));
        }
      };
      xhr.onerror = function () { reject(new Error("Сетевая ошибка при загрузке")); };
      xhr.send(blob);
    });
  }

  function publishApp(ev) {
    ev.preventDefault();
    if (!state.admin) { els.uploadMsg.textContent = "Сначала войдите как администратор."; return; }
    var name = document.getElementById("appName").value.trim();
    var developer = document.getElementById("appDeveloper").value.trim();
    var description = document.getElementById("appDescription").value.trim();
    var category = document.getElementById("appCategory").value;
    var tags = document.getElementById("appTags").value.split(",").map(function (t) { return t.trim(); }).filter(Boolean);
    var apkInput = document.getElementById("appApk");
    var iconInput = document.getElementById("appIcon");
    var shotsInput = document.getElementById("appShots");
    if (!name || !developer || !apkInput.files.length) {
      els.uploadMsg.textContent = "Заполните название, разработчика и выберите APK.";
      return;
    }
    var apkFile = apkInput.files[0];
    if (!/\.apk$/i.test(apkFile.name)) { els.uploadMsg.textContent = "Нужен файл с расширением .apk"; return; }
    var id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + "-" + Math.random().toString(16).slice(2));
    var stamp = Date.now();
    var releaseName = "release-" + stamp;
    var assetName = name.replace(/[^\w.-]+/g, "_") + "-" + stamp + ".apk";
    var bar = els.progress.querySelector("i");
    els.progress.classList.remove("hidden");
    bar.style.width = "2%";
    els.uploadMsg.textContent = "Читаем APK…";

    apkFile.arrayBuffer().then(function (buffer) {
      return sha256Hex(buffer).then(function (hash) { return { buffer: buffer, hash: hash }; });
    }).then(function (apk) {
      els.uploadMsg.textContent = "Создаём релиз…";
      bar.style.width = "6%";
      return api("/repos/" + OWNER + "/" + REPO + "/releases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tag_name: releaseName, name: releaseName, draft: false, prerelease: false })
      }).then(function (release) { return { release: release, apk: apk }; });
    }).then(function (ctx) {
      els.uploadMsg.textContent = "Загружаем APK…";
      return uploadAsset(ctx.release.id, assetName, apkFile, function (p) {
        bar.style.width = (10 + p * 70).toFixed(1) + "%";
      }).then(function (asset) { ctx.asset = asset; return ctx; });
    }).then(function (ctx) {
      els.uploadMsg.textContent = "Загружаем иконку и скриншоты…";
      bar.style.width = "84%";
      var iconUrl = "";
      var shotUrls = [];
      var chain = Promise.resolve();
      if (iconInput.files.length) {
        var icon = iconInput.files[0];
        chain = chain.then(function () {
          return uploadAsset(ctx.release.id, "icon-" + id + (icon.name.match(/\.[a-z0-9]+$/i) || [".png"])[0], icon)
            .then(function (a) { iconUrl = a.browser_download_url; });
        });
      }
      Array.prototype.slice.call(shotsInput.files || []).slice(0, 8).forEach(function (shot, index) {
        chain = chain.then(function () {
          return uploadAsset(ctx.release.id, "shot-" + id + "-" + index + (shot.name.match(/\.[a-z0-9]+$/i) || [".jpg"])[0], shot)
            .then(function (a) { shotUrls.push(a.browser_download_url); });
        });
      });
      return chain.then(function () { return { ctx: ctx, iconUrl: iconUrl, shotUrls: shotUrls }; });
    }).then(function (res) {
      els.uploadMsg.textContent = "Обновляем каталог…";
      bar.style.width = "92%";
      var app = {
        id: id, name: name, developer: developer, description: description, category: category,
        fileName: assetName, downloadUrl: res.ctx.asset.browser_download_url, uploadedAt: stamp,
        uploadedBy: state.admin, iconUrl: res.iconUrl, screenshots: res.shotUrls, tags: tags,
        sha256: res.ctx.apk.hash, sizeBytes: apkFile.size, scanLevel: "safe", scanFindings: [],
        permissions: [], versionCode: 0, packageName: "", subcategory: "", signerSha256: "",
        versions: [], changelog: "", moderationStatus: "approved", moderatedBy: state.admin,
        moderatedAt: stamp, isPreorder: false, trustLevel: 95, adminTags: []
      };
      return api("/repos/" + OWNER + "/" + REPO + "/contents/apps.json?ref=" + BRANCH + "&t=" + Date.now())
        .then(function (file) {
          var current = JSON.parse(fromBase64Utf8(file.content));
          if (!Array.isArray(current)) current = [];
          current.push(app);
          return api("/repos/" + OWNER + "/" + REPO + "/contents/apps.json", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: "OpenMarket: publish " + name,
              content: toBase64Utf8(JSON.stringify(current, null, 2)),
              sha: file.sha,
              branch: BRANCH
            })
          });
        }).then(function () { return app; });
    }).then(function (app) {
      bar.style.width = "100%";
      els.uploadMsg.textContent = "Готово: «" + app.name + "» опубликовано.";
      els.uploadForm.reset();
      toast("Приложение опубликовано");
      return loadCatalog();
    }).catch(function (err) {
      els.uploadMsg.textContent = err.message || "Ошибка публикации";
      els.progress.classList.add("hidden");
    });
  }

  /* ---------- события ---------- */
  function bind() {
    els.search.addEventListener("input", function () {
      state.query = els.search.value;
      els.clearSearch.classList.toggle("hidden", !state.query);
      renderCatalog();
    });
    els.clearSearch.addEventListener("click", function () {
      els.search.value = "";
      state.query = "";
      els.clearSearch.classList.add("hidden");
      renderCatalog();
      els.search.focus();
    });
    els.sortBtn.addEventListener("click", function () {
      var idx = SORTS.map(function (s) { return s.id; }).indexOf(state.sort);
      state.sort = SORTS[(idx + 1) % SORTS.length].id;
      els.sortBtn.textContent = SORTS[(idx + 1) % SORTS.length].label + " ▾";
      renderCatalog();
    });
    els.chips.addEventListener("click", function (ev) {
      var chip = ev.target.closest("[data-cat]");
      if (!chip) return;
      state.category = chip.getAttribute("data-cat");
      Array.prototype.forEach.call(els.chips.children, function (c) { c.classList.toggle("is-active", c === chip); });
      renderCatalog();
    });
    function onOpenClick(ev) {
      var fav = ev.target.closest("[data-fav]");
      if (fav) {
        ev.preventDefault();
        ev.stopPropagation();
        toggleFavorite(fav.getAttribute("data-fav"));
        return;
      }
      var open = ev.target.closest("[data-open]");
      if (open) openApp(open.getAttribute("data-open"));
    }
    [els.list, els.newRow, els.topRow, els.recentRow, els.viewFavorites, els.viewUpdates].forEach(function (el) {
      el.addEventListener("click", onOpenClick);
    });
    els.dock.addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-view]");
      if (!btn) return;
      state.view = btn.getAttribute("data-view");
      els.scroll.scrollTop = 0;
      renderView();
    });
    els.modal.addEventListener("click", function (ev) { if (ev.target === els.modal) closeModal(); });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && !els.modal.classList.contains("hidden")) closeModal();
    });
    window.addEventListener("popstate", function () {
      var id = currentAppId();
      if (id) openApp(id, false); else closeModal();
    });
    var themeBtn = document.getElementById("themeToggle");
    var savedTheme = null;
    try { savedTheme = localStorage.getItem("om-theme"); } catch (e) { }
    if (savedTheme) document.documentElement.setAttribute("data-theme", savedTheme);
    themeBtn.addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme") || "dark";
      var next = cur === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("om-theme", next); } catch (e) { }
    });
    document.getElementById("loginBtn").addEventListener("click", login);
    document.getElementById("logoutBtn").addEventListener("click", function () {
      state.admin = "";
      sessionStorage.removeItem("om-admin");
      els.uploadForm.classList.add("hidden");
      els.loginBox.classList.remove("hidden");
      els.loginMsg.textContent = "Вы вышли.";
    });
    els.uploadForm.addEventListener("submit", publishApp);
    document.getElementById("avatarBtn").addEventListener("click", function () {
      state.view = "about";
      renderView();
    });
    if (state.admin) showUploadForm();
  }

  function loadCatalog() {
    return loadApps().then(function (list) {
      state.apps = list;
      renderTags();
      renderView();
      var deep = currentAppId();
      if (deep) openApp(deep, false);
    });
  }

  bind();
  loadToken().then(loadMedia).then(loadCatalog).catch(function (err) {
    els.empty.classList.remove("hidden");
    els.empty.textContent = "Не удалось загрузить каталог: " + (err.message || err);
  });
})();
