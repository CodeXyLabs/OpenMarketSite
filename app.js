(function () {
  "use strict";

  var root = document.documentElement;
  var toggle = document.getElementById("themeToggle");
  var themeIcon = document.getElementById("themeIcon");
  var storageKey = "openmarket-theme";

  var MOON = "M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9Z";
  var SUN = "M12 4v2m0 12v2m8-8h-2M6 12H4m13.66-5.66-1.42 1.42M7.76 16.24l-1.42 1.42m11.32 0-1.42-1.42M7.76 7.76 6.34 6.34M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z";

  function applyTheme(theme) {
    if (theme === "light" || theme === "dark") {
      root.setAttribute("data-theme", theme);
    } else {
      root.removeAttribute("data-theme");
    }
    var isDark = theme === "dark" ||
      (theme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (themeIcon) themeIcon.setAttribute("d", isDark ? SUN : MOON);
    if (toggle) {
      toggle.setAttribute("aria-pressed", String(isDark));
      toggle.setAttribute("aria-label", isDark ? "Включить светлую тему" : "Включить тёмную тему");
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#141218" : "#FEF7FF");
  }

  function storedTheme() {
    try {
      return window.localStorage.getItem(storageKey);
    } catch (error) {
      return null;
    }
  }

  function storeTheme(theme) {
    try {
      window.localStorage.setItem(storageKey, theme);
    } catch (error) {
      /* приватный режим: тема просто не запомнится */
    }
  }

  applyTheme(storedTheme());

  if (toggle) {
    toggle.addEventListener("click", function () {
      var current = root.getAttribute("data-theme");
      var next = current === "dark" ? "light" : "dark";
      applyTheme(next);
      storeTheme(next);
    });
  }

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
    if (!root.getAttribute("data-theme")) applyTheme(null);
  });

  var heroShot = document.getElementById("heroShot");
  var shotButtons = Array.prototype.slice.call(document.querySelectorAll(".shot-switcher__item"));

  shotButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      if (button.classList.contains("is-active")) return;
      shotButtons.forEach(function (item) {
        item.classList.remove("is-active");
        item.setAttribute("aria-selected", "false");
      });
      button.classList.add("is-active");
      button.setAttribute("aria-selected", "true");
      if (heroShot) {
        heroShot.classList.add("is-swapping");
        var source = button.getAttribute("data-shot");
        var alt = button.getAttribute("data-alt");
        var preload = new Image();
        preload.onload = function () {
          heroShot.src = source;
          if (alt) heroShot.alt = alt;
          heroShot.classList.remove("is-swapping");
        };
        preload.src = source;
      }
    });
  });

  var copyButton = document.getElementById("copyHash");
  var shaValue = document.getElementById("shaValue");

  if (copyButton && shaValue) {
    copyButton.addEventListener("click", function () {
      var text = shaValue.textContent.trim();
      var done = function () {
        copyButton.textContent = "Скопировано";
        window.setTimeout(function () { copyButton.textContent = "Скопировать"; }, 2000);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallbackCopy);
      } else {
        fallbackCopy();
      }

      function fallbackCopy() {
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
      }
    });
  }

  var reveals = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reduceMotion || !("IntersectionObserver" in window)) {
    reveals.forEach(function (item) { item.classList.add("is-visible"); });
  } else {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0.1 });
    reveals.forEach(function (item) { observer.observe(item); });
  }

  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
}());
