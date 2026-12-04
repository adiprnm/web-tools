(function () {
  "use strict";

  var source = document.getElementById("md-source");
  var preview = document.getElementById("md-preview");
  var previewEmpty = document.getElementById("md-preview-empty");
  var htmlOutput = document.getElementById("md-html");
  var htmlEmpty = document.getElementById("md-html-empty");
  var clearButton = document.getElementById("md-clear");
  var workbench = document.getElementById("md-workbench");
  var sourcePane = document.getElementById("md-pane-source");
  var toggleSourceButton = document.getElementById("md-toggle-source");
  var fullscreenButton = document.getElementById("md-fullscreen");
  var fullscreenLabel = document.getElementById("md-fullscreen-label");
  var fullscreenIcon = document.getElementById("md-fullscreen-icon");
  var wideScreen = window.matchMedia ? window.matchMedia("(min-width: 761px)") : null;
  var fullscreenOptOut = false;
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  var panels = {
    "md-tab-preview": document.getElementById("md-panel-preview"),
    "md-tab-html": document.getElementById("md-panel-html")
  };
  var renderTimer = null;

  /* HTML mentah ditampilkan sebagai teks. Semua tag buatan parser tetap
     dianggap aman, jadi sanitasi setelah render hanya perlu menjaga tautan,
     gambar, dan atribut yang bisa menjalankan skrip. */
  var BLOCKED_TAGS = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|FORM|META|LINK|BASE|SVG|MATH)$/i;
  var renderer = new marked.Renderer();

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  renderer.html = function (token) {
    var text = escapeHtml(token.text);

    if (!token.block) return text;
    // Blok HTML tetap mendapat jarak paragraf, dan barisnya tidak menyatu.
    return "<p>" + text.replace(/\n/g, "<br>") + "</p>";
  };

  function safeUrl(value, image) {
    var url = String(value || "").trim();
    // Peramban mengabaikan spasi dan karakter kontrol di dalam skema,
    // jadi "java\tscript:" harus diperiksa seolah-olah tanpa spasi.
    var probe = url.replace(/[\u0000-\u0020]+/g, "");

    if (!url) return "";
    if (image && /^data:image\//i.test(probe)) return url;
    if (/^(https?:|mailto:|tel:)/i.test(probe)) return url;
    // Skema lain (javascript:, vbscript:, data: untuk tautan) dibuang.
    if (/^[a-z][a-z0-9+.-]*:/i.test(probe)) return "";
    return url;
  }

  function sanitize(root) {
    var elements = Array.prototype.slice.call(root.querySelectorAll("*"));

    elements.forEach(function (element) {
      if (BLOCKED_TAGS.test(element.tagName)) {
        element.remove();
        return;
      }

      Array.prototype.slice.call(element.attributes).forEach(function (attribute) {
        var name = attribute.name.toLowerCase();
        if (name.indexOf("on") === 0 || name === "srcdoc") {
          element.removeAttribute(attribute.name);
        }
      });

      if (element.tagName === "A") {
        var href = element.getAttribute("href");
        if (href != null && !safeUrl(href, false)) {
          // Tautan berbahaya tetap tampil sebagai teks biasa.
          var parent = element.parentNode;
          while (element.firstChild) parent.insertBefore(element.firstChild, element);
          parent.removeChild(element);
        }
      }

      if (element.tagName === "IMG") {
        var src = element.getAttribute("src");
        if (!src || !safeUrl(src, true)) {
          element.remove();
          return;
        }
      }

      if (element.tagName === "INPUT" && element.type !== "checkbox") {
        element.remove();
      }
    });
  }

  function openExternalLinks(root) {
    Array.prototype.slice.call(root.querySelectorAll("a[href]")).forEach(function (link) {
      if (/^https?:/i.test(link.getAttribute("href"))) {
        link.setAttribute("target", "_blank");
        link.setAttribute("rel", "noopener noreferrer");
      }
    });
  }

  function showEmpty(isEmpty) {
    previewEmpty.hidden = !isEmpty;
    htmlEmpty.hidden = !isEmpty;
  }

  function render() {
    window.clearTimeout(renderTimer);
    renderTimer = null;

    var text = source.value;

    if (!text.trim()) {
      preview.textContent = "";
      htmlOutput.textContent = "";
      showEmpty(true);
      return;
    }

    var rendered;

    try {
      rendered = marked.parse(text, { renderer: renderer });
    } catch (error) {
      rendered = "<pre><code>" + escapeHtml(text) + "</code></pre>";
    }

    var holder = document.createElement("div");
    holder.innerHTML = rendered;
    sanitize(holder);

    var html = holder.innerHTML;

    preview.innerHTML = html;
    openExternalLinks(preview);
    htmlOutput.textContent = html;
    showEmpty(false);
  }

  function queueRender() {
    window.clearTimeout(renderTimer);
    renderTimer = window.setTimeout(render, 120);
  }

  function selectTab(tab) {
    tabs.forEach(function (item) {
      var selected = item === tab;

      item.setAttribute("aria-selected", String(selected));
      item.tabIndex = selected ? 0 : -1;

      var panel = panels[item.id];
      if (panel) panel.hidden = !selected;
    });
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener("click", function () {
      selectTab(tab);
    });

    tab.addEventListener("keydown", function (event) {
      var next = null;

      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        next = tabs[(index + 1) % tabs.length];
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        next = tabs[(index - 1 + tabs.length) % tabs.length];
      } else if (event.key === "Home") {
        next = tabs[0];
      } else if (event.key === "End") {
        next = tabs[tabs.length - 1];
      }

      if (!next) return;
      event.preventDefault();
      selectTab(next);
      next.focus();
    });
  });

  function setSourceVisible(visible) {
    sourcePane.hidden = !visible;
    workbench.classList.toggle("is-source-hidden", !visible);
    toggleSourceButton.setAttribute("aria-pressed", String(visible));
    toggleSourceButton.title = visible
      ? "Sembunyikan editor Markdown"
      : "Tampilkan editor Markdown";
  }

  function setFullscreen(enabled) {
    document.body.classList.toggle("md-fullscreen", enabled);
    fullscreenButton.setAttribute("aria-pressed", String(enabled));
    fullscreenLabel.textContent = enabled ? "Keluar layar penuh" : "Layar penuh";
    fullscreenIcon.setAttribute("href", enabled ? "#i-fullscreen-exit" : "#i-fullscreen");
  }

  function syncFullscreen() {
    var wide = wideScreen ? wideScreen.matches : window.innerWidth >= 761;
    setFullscreen(wide && !fullscreenOptOut);
  }

  source.addEventListener("input", queueRender);

  clearButton.addEventListener("click", function () {
    source.value = "";
    render();
    source.focus();
  });

  toggleSourceButton.addEventListener("click", function () {
    setSourceVisible(sourcePane.hidden);
  });

  fullscreenButton.addEventListener("click", function () {
    fullscreenOptOut = document.body.classList.contains("md-fullscreen");
    syncFullscreen();
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || event.isComposing) return;
    if (!document.body.classList.contains("md-fullscreen")) return;

    fullscreenOptOut = true;
    syncFullscreen();
  });

  if (wideScreen) {
    if (typeof wideScreen.addEventListener === "function") {
      wideScreen.addEventListener("change", syncFullscreen);
    } else if (typeof wideScreen.addListener === "function") {
      wideScreen.addListener(syncFullscreen);
    }
  }

  syncFullscreen();
  render();
})();
