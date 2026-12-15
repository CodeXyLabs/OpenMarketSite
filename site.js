(function () {
  "use strict";

  var OWNER = "CodeXyLabs";
  var REPO = "OpenMarket";
  var BRANCH = "main";
  var API = "https://api.github.com";
  var UPLOADS = "https://uploads.github.com";
  var ADMIN_EMAIL = "admin@openmarket.app";
  var KEY = "OpenMarketVault2026";

  var state = {
    apps: [],
    query: "",
    category: "all",
    tag: "",
    sort: "new",
    favOnly: false,
    favorites: loadFavorites(),
    token: "",
    admin: sessionStorage.getItem("om-admin") || "",
    currentApp: null
  };

  var els = {
    grid: document.getElementById("appGrid"),
    empty: document.getElementById("emptyState"),
    search: document.getElementById("searchInput"),
    sort: document.getElementById("sortSelect"),
    chips: document.getElementById("categoryChips"),
    tagChips: document.getElementById("tagChips"),
    favFilter: document.getElementById("favFilter"),
    modal: document.getElementById("modalBackdrop"),
    modalBody: document.getElementById("appModal"),
    toast: document.getElementById("toast"),
    statTotal: document.getElementById("statTotal"),
    statGames: document.getElementById("statGames"),
    statApps: document.getElementById("statApps"),
    loginBox: document.getElementById("loginBox"),
    uploadForm: document.getElementById("uploadForm"),
    loginMsg: document.getElementById("loginMsg"),
    uploadMsg: document.getElementById("uploadMsg"),
    progress: document.getElementById("uploadProgress")
  };

  function loadFavorites() {
    try { return new Set(JSON.parse(localStorage.getItem("om-favorites") || "[]")); }
    catch (e) { return new Set(); }
  }
  function saveFavorites() {
    try { localStorage.setItem("om-favorites", JSON.stringify(Array.from(state.favorites))); } catch (e) { }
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
    for (var i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i) ^ key[i % key.length];
    }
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

  function loadApps() {
    return api("/repos/" + OWNER + "/" + REPO + "/contents/apps.json?ref=" + BRANCH + "&t=" + Date.now())
      .then(function (file) {
        var raw = fromBase64Utf8(file.content);
        var list = JSON.parse(raw);
        return Array.isArray(list) ? list : [];
      });
  }

  function visibleApps() {
    return state.apps.filter(function (app) {
      if (!app || !app.id || !app.name) return false;
      if (app.moderationStatus === "rejected") return false;
      if (app.moderationStatus === "pending") return false;
      if (app.isPreorder || !app.downloadUrl) return false;
      var trust = typeof app.trustLevel === "number" ? app.trustLevel : 50;
      if (trust < 45 && app.trustLevel != null) return false;
      return true;
    });
  }

  function isGame(app) {
    return String(app.category || "").toLowerCase() === "game";
  }

  function formatSize(bytes) {
    bytes = Number(bytes) || 0;
    if (bytes < 1024) return bytes + " Б";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " КБ";
    return (bytes / (1024 * 1024)).toFixed(1) + " МБ";
  }

  function formatDate(ms) {
    try { return new Date(Number(ms) || Date.now()).toLocaleDateString("ru-RU"); } catch (e) { return ""; }
  }

  function appsForView() {
    var q = state.query.trim().toLowerCase();
    var list = visibleApps().filter(function (app) {
      if (state.category === "app" && isGame(app)) return false;
      if (state.category === "game" && !isGame(app)) return false;
      if (state.tag && (app.tags || []).map(function (t) { return String(t).toLowerCase(); }).indexOf(state.tag.toLowerCase()) === -1) return false;
      if (state.favOnly && !state.favorites.has(app.id)) return false;
      if (!q) return true;
      var hay = [app.name, app.developer, app.description, app.category, app.subcategory]
        .concat(app.tags || []).join(" ").toLowerCase();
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

  function renderStats() {
    var list = visibleApps();
    var games = list.filter(isGame).length;
    els.statTotal.textContent = list.length;
    els.statGames.textContent = games;
    els.statApps.textContent = list.length - games;
  }

  function renderTags() {
    var counts = {};
    visibleApps().forEach(function (app) {
      (app.tags || []).forEach(function (tag) {
        if (!tag) return;
        counts[tag] = (counts[tag] || 0) + 1;
      });
    });
    var tags = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); }).slice(0, 18);
    els.tagChips.innerHTML = "";
    if (!tags.length) return;
    var all = document.createElement("button");
    all.type = "button";
    all.className = "chip" + (state.tag ? "" : " is-active");
    all.textContent = "Все теги";
    all.addEventListener("click", function () { state.tag = ""; render(); });
    els.tagChips.appendChild(all);
    tags.forEach(function (tag) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip" + (state.tag === tag ? " is-active" : "");
      chip.textContent = tag;
      chip.addEventListener("click", function () {
        state.tag = state.tag === tag ? "" : tag;
        render();
      });
      els.tagChips.appendChild(chip);
    });
  }

  function render() {
    var list = appsForView();
    els.grid.innerHTML = "";
    els.empty.classList.toggle("hidden", list.length > 0);
    list.forEach(function (app) {
      var card = document.createElement("article");
      card.className = "card";
      card.tabIndex = 0;
      var iconHtml = app.iconUrl
        ? '<img data-asset="' + esc(app.iconUrl) + '" alt="" loading="lazy" onerror="this.remove()">'
        : esc(String(app.name).slice(0, 1).toUpperCase());
      var isFav = state.favorites.has(app.id);
      card.innerHTML =
        '<button class="fav-btn' + (isFav ? " is-active" : "") + '" type="button" title="В избранное" aria-label="В избранное">' + (isFav ? "♥" : "♡") + '</button>' +
        '<div class="card__top">' +
          '<div class="card__icon">' + iconHtml + '</div>' +
          '<div><h3 class="card__name">' + esc(app.name) + '</h3>' +
          '<p class="card__dev">' + esc(app.developer || "OpenMarket") + '</p></div>' +
        '</div>' +
        '<p class="card__desc">' + esc(app.description || "") + '</p>' +
        '<div class="card__meta">' +
          '<span class="badge' + (isGame(app) ? " badge--brand" : "") + '">' + (isGame(app) ? "Игра" : "Приложение") + '</span>' +
          (app.sizeBytes ? '<span class="badge">' + formatSize(app.sizeBytes) + '</span>' : '') +
          (app.versionCode ? '<span class="badge">v' + esc(app.versionCode) + '</span>' : '') +
          (app.scanLevel === "safe" ? '<span class="badge badge--brand">Проверено</span>' : '') +
        '</div>';
      card.addEventListener("click", function (ev) {
        if (ev.target.closest(".fav-btn")) {
          toggleFavorite(app.id);
          return;
        }
        openApp(app.id);
      });
      card.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); openApp(app.id); }
      });
      els.grid.appendChild(card);
    });
    hydrateImages(els.grid);
  }

  function toggleFavorite(id) {
    if (state.favorites.has(id)) state.favorites.delete(id);
    else state.favorites.add(id);
    saveFavorites();
    render();
  }

  function currentAppId() {
    var params = new URLSearchParams(location.search);
    return params.get("app") || "";
  }

  function openApp(id, push) {
    var app = state.apps.filter(function (a) { return a.id === id; })[0];
    if (!app) return;
    state.currentApp = app;
    var iconHtml = app.iconUrl
      ? '<img data-asset="' + esc(app.iconUrl) + '" alt="" onerror="this.remove()">'
      : esc(String(app.name).slice(0, 1).toUpperCase());
    var shots = (app.screenshots || []).filter(Boolean).map(function (src) {
      return '<img data-asset="' + esc(src) + '" alt="Скриншот" loading="lazy" onerror="this.remove()">';
    }).join("");
    var tags = (app.tags || []).filter(Boolean).map(function (tag) {
      return '<span class="badge">' + esc(tag) + '</span>';
    }).join("");
    var perms = (app.permissions || []).filter(Boolean).slice(0, 20).map(function (p) {
      return '<span class="badge">' + esc(p.split(".").pop()) + '</span>';
    }).join("");
    els.modalBody.innerHTML =
      '<div class="modal__head">' +
        '<div class="modal__icon">' + iconHtml + '</div>' +
        '<div style="flex:1">' +
          '<h2>' + esc(app.name) + '</h2>' +
          '<p class="muted" style="margin:4px 0 0">' + esc(app.developer || "OpenMarket") + '</p>' +
          '<div class="modal__meta">' +
            '<span class="badge' + (isGame(app) ? " badge--brand" : "") + '">' + (isGame(app) ? "Игра" : "Приложение") + '</span>' +
            (app.sizeBytes ? '<span class="badge">' + formatSize(app.sizeBytes) + '</span>' : '') +
            (app.versionCode ? '<span class="badge">Версия ' + esc(app.versionCode) + '</span>' : '') +
            (app.uploadedAt ? '<span class="badge">' + formatDate(app.uploadedAt) + '</span>' : '') +
            (app.scanLevel === "safe" ? '<span class="badge badge--brand">Проверено ИИ</span>' : '') +
          '</div>' +
        '</div>' +
        '<button class="icon-btn" id="modalClose" type="button" aria-label="Закрыть">✕</button>' +
      '</div>' +
      '<div class="modal__actions">' +
        '<button class="btn btn--primary" id="appDownload" type="button">⬇ Скачать APK</button>' +
        '<button class="btn" id="appShare" type="button">🔗 Поделиться</button>' +
        '<button class="btn" id="appFav" type="button">' + (state.favorites.has(app.id) ? "♥ В избранном" : "♡ В избранное") + '</button>' +
      '</div>' +
      (shots ? '<div class="shots">' + shots + '</div>' : '') +
      '<div class="section"><h3>Описание</h3><p>' + esc(app.description || "Описание не указано.") + '</p></div>' +
      (app.changelog ? '<div class="section"><h3>Что нового</h3><p>' + esc(app.changelog) + '</p></div>' : '') +
      (tags ? '<div class="section"><h3>Теги</h3><ul class="details-list">' + tags + '</ul></div>' : '') +
      (perms ? '<div class="section"><h3>Разрешения</h3><ul class="details-list">' + perms + '</ul></div>' : '') +
      (app.sha256 ? '<div class="section"><h3>SHA-256</h3><p style="font-family:monospace;font-size:12px;word-break:break-all">' + esc(app.sha256) + '</p></div>' : '');
    els.modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    hydrateImages(els.modalBody);
    document.getElementById("modalClose").addEventListener("click", closeModal);
    document.getElementById("appDownload").addEventListener("click", function () { downloadApp(app); });
    document.getElementById("appShare").addEventListener("click", function () { shareApp(app); });
    document.getElementById("appFav").addEventListener("click", function () {
      toggleFavorite(app.id);
      openApp(app.id);
    });
    if (push !== false) {
      var url = location.pathname + "?app=" + encodeURIComponent(app.id) + location.hash;
      try { history.pushState({ app: app.id }, "", url); } catch (e) { }
    }
  }

  function closeModal() {
    els.modal.classList.add("hidden");
    document.body.style.overflow = "";
    state.currentApp = null;
    if (currentAppId()) {
      try { history.pushState({}, "", location.pathname + location.hash); } catch (e) { }
    }
  }

  function shareLink(app) {
    return location.origin + location.pathname + "?app=" + encodeURIComponent(app.id);
  }

  function shareApp(app) {
    var url = shareLink(app);
    var title = app.name + " — OpenMarket";
    var text = (app.name || "Приложение") + " в OpenMarket";
    if (navigator.share) {
      navigator.share({ title: title, text: text, url: url }).catch(function () { });
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { toast("Ссылка скопирована"); }, function () { prompt("Скопируйте ссылку:", url); });
    } else {
      prompt("Скопируйте ссылку:", url);
    }
  }

  var blobCache = {};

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
      }).catch(function () { img.remove(); });
    });
  }

  function resolveAssetUrl(downloadUrl) {
    var marker = "/releases/download/";
    var idx = downloadUrl.indexOf(marker);
    if (idx === -1) return Promise.resolve(downloadUrl);
    var rest = downloadUrl.slice(idx + marker.length);
    var parts = rest.split("/");
    var tag = decodeURIComponent(parts[0]);
    var fileName = decodeURIComponent(parts.slice(1).join("/"));
    return api("/repos/" + OWNER + "/" + REPO + "/releases/tags/" + encodeURIComponent(tag))
      .then(function (release) {
        var asset = (release.assets || []).filter(function (a) { return a.name === fileName; })[0];
        if (!asset) return downloadUrl;
        return asset.url;
      });
  }

  function downloadApp(app) {
    var btn = document.getElementById("appDownload");
    if (btn) { btn.disabled = true; btn.textContent = "Загрузка…"; }
    resolveAssetUrl(app.downloadUrl).then(function (url) {
      if (url === app.downloadUrl && url.indexOf("api.github.com") === -1) {
        window.open(url, "_blank", "noopener");
        return null;
      }
      return fetch(url, {
        headers: {
          "Authorization": "Bearer " + state.token,
          "Accept": "application/octet-stream"
        }
      }).then(function (res) {
        if (!res.ok) throw new Error("Не удалось скачать (" + res.status + ")");
        return res.blob();
      }).then(function (blob) {
        var name = app.fileName || (String(app.name).replace(/[^\w.-]+/g, "_") + ".apk");
        var link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = name;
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
        var text = fromBase64Utf8(file.content);
        var lines = text.split(/\r?\n/).filter(function (l) { return l && l.charAt(0) !== "#"; });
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
            var isAdmin = email === ADMIN_EMAIL || record.role === "admin" || record.role === "owner";
            if (!isAdmin) throw new Error("Нужны права администратора.");
            state.admin = email;
            sessionStorage.setItem("om-admin", email);
            showUploadForm();
          });
      })
      .catch(function (err) {
        els.loginMsg.textContent = err.message || "Ошибка входа.";
      });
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
          try { resolve(JSON.parse(xhr.responseText)); }
          catch (e) { reject(new Error("Некорректный ответ GitHub")); }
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
    if (!/\.apk$/i.test(apkFile.name)) {
      els.uploadMsg.textContent = "Нужен файл с расширением .apk";
      return;
    }
    var id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + "-" + Math.random().toString(16).slice(2));
    var stamp = Date.now();
    var releaseName = "release-" + stamp;
    var assetName = name.replace(/[^\w.-]+/g, "_") + "-" + stamp + ".apk";
    var progressBar = els.progress.querySelector("i");
    els.progress.classList.remove("hidden");
    progressBar.style.width = "2%";
    els.uploadMsg.textContent = "Читаем APK…";

    apkFile.arrayBuffer().then(function (buffer) {
      return sha256Hex(buffer).then(function (hash) {
        return { buffer: buffer, hash: hash };
      });
    }).then(function (apk) {
      els.uploadMsg.textContent = "Создаём релиз…";
      progressBar.style.width = "6%";
      return api("/repos/" + OWNER + "/" + REPO + "/releases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tag_name: releaseName, name: releaseName, draft: false, prerelease: false })
      }).then(function (release) {
        return { release: release, apk: apk };
      });
    }).then(function (ctx) {
      els.uploadMsg.textContent = "Загружаем APK…";
      return uploadAsset(ctx.release.id, assetName, apkFile, function (p) {
        progressBar.style.width = (10 + p * 70).toFixed(1) + "%";
      }).then(function (asset) {
        ctx.asset = asset;
        return ctx;
      });
    }).then(function (ctx) {
      els.uploadMsg.textContent = "Загружаем иконку и скриншоты…";
      progressBar.style.width = "84%";
      var iconUrl = "";
      var shotUrls = [];
      var chain = Promise.resolve();
      if (iconInput.files.length) {
        var icon = iconInput.files[0];
        chain = chain.then(function () {
          return uploadAsset(ctx.release.id, "icon-" + id + (icon.name.match(/\.[a-z0-9]+$/i) || [".png"])[0], icon).then(function (a) { iconUrl = a.browser_download_url; });
        });
      }
      Array.prototype.slice.call(shotsInput.files || []).slice(0, 8).forEach(function (shot, index) {
        chain = chain.then(function () {
          return uploadAsset(ctx.release.id, "shot-" + id + "-" + index + (shot.name.match(/\.[a-z0-9]+$/i) || [".jpg"])[0], shot).then(function (a) { shotUrls.push(a.browser_download_url); });
        });
      });
      return chain.then(function () { return { ctx: ctx, iconUrl: iconUrl, shotUrls: shotUrls }; });
    }).then(function (res) {
      els.uploadMsg.textContent = "Обновляем каталог…";
      progressBar.style.width = "92%";
      var app = {
        id: id,
        name: name,
        developer: developer,
        description: description,
        category: category,
        fileName: assetName,
        downloadUrl: res.ctx.asset.browser_download_url,
        uploadedAt: stamp,
        uploadedBy: state.admin,
        iconUrl: res.iconUrl,
        screenshots: res.shotUrls,
        tags: tags,
        sha256: res.ctx.apk.hash,
        sizeBytes: apkFile.size,
        scanLevel: "safe",
        scanFindings: [],
        permissions: [],
        versionCode: 0,
        packageName: "",
        subcategory: "",
        signerSha256: "",
        versions: [],
        changelog: "",
        moderationStatus: "approved",
        moderatedBy: state.admin,
        moderatedAt: stamp,
        isPreorder: false,
        trustLevel: 95,
        adminTags: []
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
      progressBar.style.width = "100%";
      els.uploadMsg.textContent = "Готово: «" + app.name + "» опубликовано.";
      els.uploadForm.reset();
      toast("Приложение опубликовано");
      return loadCatalog();
    }).catch(function (err) {
      els.uploadMsg.textContent = err.message || "Ошибка публикации";
      els.progress.classList.add("hidden");
    });
  }

  function loadCatalog() {
    return loadApps().then(function (list) {
      state.apps = list;
      renderStats();
      renderTags();
      render();
      var deep = currentAppId();
      if (deep) openApp(deep, false);
    });
  }

  function bind() {
    els.search.addEventListener("input", function () { state.query = els.search.value; render(); });
    els.sort.addEventListener("change", function () { state.sort = els.sort.value; render(); });
    els.favFilter.addEventListener("click", function () {
      state.favOnly = !state.favOnly;
      els.favFilter.classList.toggle("is-active", state.favOnly);
      render();
    });
    els.chips.addEventListener("click", function (ev) {
      var chip = ev.target.closest("[data-cat]");
      if (!chip) return;
      state.category = chip.getAttribute("data-cat");
      Array.prototype.forEach.call(els.chips.children, function (c) { c.classList.toggle("is-active", c === chip); });
      render();
    });
    els.modal.addEventListener("click", function (ev) { if (ev.target === els.modal) closeModal(); });
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !els.modal.classList.contains("hidden")) closeModal(); });
    window.addEventListener("popstate", function () {
      var id = currentAppId();
      if (id) openApp(id, false); else closeModal();
    });
    var themeBtn = document.getElementById("themeToggle");
    var savedTheme = null;
    try { savedTheme = localStorage.getItem("om-theme"); } catch (e) { }
    if (savedTheme) document.documentElement.setAttribute("data-theme", savedTheme);
    themeBtn.addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme");
      if (!cur) cur = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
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
    if (state.admin) showUploadForm();
  }

  bind();
  loadToken().then(loadCatalog).catch(function (err) {
    els.empty.classList.remove("hidden");
    els.empty.textContent = "Не удалось загрузить каталог: " + (err.message || err);
    els.empty.classList.remove("hidden");
  });
})();
