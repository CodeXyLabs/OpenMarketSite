(function () {
  "use strict";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- тема ---------- */

  var themeToggle = document.getElementById("themeToggle");
  var themeIcon = document.getElementById("themeIcon");
  var THEME_KEY = "openmarket-theme";
  var MOON = "M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9Z";
  var SUN = "M12 4v2m0 12v2m8-8h-2M6 12H4m13.66-5.66-1.42 1.42M7.76 16.24l-1.42 1.42m11.32 0-1.42-1.42M7.76 7.76 6.34 6.34M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z";

  function systemDark() {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function isDarkNow() {
    var theme = root.getAttribute("data-theme");
    if (theme === "dark") return true;
    if (theme === "light") return false;
    return systemDark();
  }

  function applyTheme(theme) {
    if (theme === "light" || theme === "dark") {
      root.setAttribute("data-theme", theme);
    } else {
      root.removeAttribute("data-theme");
    }
    var dark = isDarkNow();
    if (themeIcon) themeIcon.setAttribute("d", dark ? SUN : MOON);
    if (themeToggle) {
      themeToggle.setAttribute("aria-pressed", String(dark));
      themeToggle.setAttribute("aria-label", dark ? "Включить светлую тему" : "Включить тёмную тему");
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#141218" : "#FEF7FF");
  }

  function readTheme() {
    try { return window.localStorage.getItem(THEME_KEY); } catch (error) { return null; }
  }

  function saveTheme(theme) {
    try { window.localStorage.setItem(THEME_KEY, theme); } catch (error) { /* приватный режим */ }
  }

  applyTheme(readTheme());

  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      var next = isDarkNow() ? "light" : "dark";
      applyTheme(next);
      saveTheme(next);
    });
  }

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
    if (!root.getAttribute("data-theme")) applyTheme(null);
  });

  /* ---------- динамический цвет ---------- */

  var ACCENT_KEY = "openmarket-accent";
  var swatches = Array.prototype.slice.call(document.querySelectorAll(".swatch"));

  function applyAccent(accent) {
    if (!accent) return;
    root.setAttribute("data-accent", accent);
    swatches.forEach(function (swatch) {
      var selected = swatch.getAttribute("data-accent") === accent;
      swatch.classList.toggle("is-selected", selected);
      swatch.setAttribute("aria-checked", String(selected));
    });
  }

  swatches.forEach(function (swatch) {
    swatch.addEventListener("click", function () {
      var accent = swatch.getAttribute("data-accent");
      applyAccent(accent);
      try { window.localStorage.setItem(ACCENT_KEY, accent); } catch (error) { /* ничего */ }
    });
  });

  try {
    var savedAccent = window.localStorage.getItem(ACCENT_KEY);
    if (savedAccent) applyAccent(savedAccent);
  } catch (error) { /* ничего */ }

  /* ---------- переключатель скриншотов ---------- */

  var heroShot = document.getElementById("heroShot");
  var shotButtons = Array.prototype.slice.call(document.querySelectorAll(".segmented__item"));

  shotButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      if (button.classList.contains("is-active")) return;
      shotButtons.forEach(function (item) {
        item.classList.remove("is-active");
        item.setAttribute("aria-selected", "false");
      });
      button.classList.add("is-active");
      button.setAttribute("aria-selected", "true");
      if (!heroShot) return;
      heroShot.classList.add("is-swapping");
      var source = button.getAttribute("data-shot");
      var alt = button.getAttribute("data-alt");
      var preload = new Image();
      preload.onload = function () {
        heroShot.src = source;
        if (alt) heroShot.alt = alt;
        heroShot.classList.remove("is-swapping");
      };
      preload.onerror = function () {
        heroShot.classList.remove("is-swapping");
      };
      preload.src = source;
    });
  });

  /* ---------- snackbar ---------- */

  var snackbar = document.getElementById("snackbar");
  var snackbarTimer = 0;

  function showSnackbar(text) {
    if (!snackbar) return;
    snackbar.textContent = text;
    snackbar.classList.add("is-visible");
    window.clearTimeout(snackbarTimer);
    snackbarTimer = window.setTimeout(function () {
      snackbar.classList.remove("is-visible");
    }, 2600);
  }

  /* ---------- копирование SHA ---------- */

  var copyButton = document.getElementById("copyHash");
  var shaValue = document.getElementById("shaValue");

  if (copyButton && shaValue) {
    copyButton.addEventListener("click", function () {
      var text = shaValue.textContent.trim();
      var done = function () { showSnackbar("Сумма скопирована"); };

      var fallback = function () {
        var area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        try { document.execCommand("copy"); } catch (error) { /* ничего */ }
        document.body.removeChild(area);
        done();
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
    });
  }

  /* ---------- state layer / ripple ---------- */

  if (!reduceMotion) {
    var rippleTargets = document.querySelectorAll(".button, .icon-button, .segmented__item, .swatch");

    Array.prototype.forEach.call(rippleTargets, function (element) {
      element.addEventListener("pointerdown", function (event) {
        var rect = element.getBoundingClientRect();
        var size = Math.max(rect.width, rect.height) * 2;
        var ripple = document.createElement("span");
        ripple.className = "ripple";
        ripple.style.width = size + "px";
        ripple.style.height = size + "px";
        ripple.style.left = (event.clientX - rect.left - size / 2) + "px";
        ripple.style.top = (event.clientY - rect.top - size / 2) + "px";
        element.appendChild(ripple);
        ripple.addEventListener("animationend", function () { ripple.remove(); });
      });
    });
  }

  /* ---------- появление блоков ---------- */

  var reveals = Array.prototype.slice.call(document.querySelectorAll(".reveal"));

  if (reduceMotion || !("IntersectionObserver" in window)) {
    reveals.forEach(function (item) { item.classList.add("is-visible"); });
  } else {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0.1 });
    reveals.forEach(function (item) { revealObserver.observe(item); });
  }

  /* ---------- активный раздел в навигации ---------- */

  var navLinks = Array.prototype.slice.call(document.querySelectorAll("[data-nav]"));
  var sections = ["top", "features", "screens", "install", "whats-new"].map(function (id) {
    return document.getElementById(id);
  }).filter(Boolean);

  function setActiveNav(id) {
    navLinks.forEach(function (link) {
      var matches = link.getAttribute("data-nav") === id;
      if (matches) {
        link.setAttribute("aria-current", "true");
        link.classList.add("is-active");
      } else {
        link.removeAttribute("aria-current");
        link.classList.remove("is-active");
      }
    });
  }

  if (sections.length && "IntersectionObserver" in window) {
    var navObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) setActiveNav(entry.target.id);
      });
    }, { rootMargin: "-45% 0px -50% 0px", threshold: 0 });
    sections.forEach(function (section) { navObserver.observe(section); });
  }

  /* ---------- тень верхней панели при прокрутке ---------- */

  var appbar = document.getElementById("appbar");
  var onScroll = function () {
    if (!appbar) return;
    appbar.classList.toggle("is-scrolled", window.scrollY > 8);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- год ---------- */

  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
}());
