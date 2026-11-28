(function () {
  var docs = [];
  var sections = [];
  var videos = [];

  function fold(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’]/g, "")
      .toLowerCase()
      .trim();
  }

  function esc(value) {
    return String(value || "").replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function load() {
    if (docs.length) return Promise.resolve();
    return Promise.all([
      fetch("/data/docs.json").then(function (r) { return r.json(); }),
      fetch("/data/compendio.json").then(function (r) { return r.json(); }),
      fetch("/data/videos.json").then(function (r) { return r.json(); }).catch(function () { return []; })
    ]).then(function (triple) {
      docs = triple[0];
      sections = triple[1];
      videos = triple[2] || [];
    });
  }

  function findDoc(title) {
    var wanted = fold(title);
    for (var i = 0; i < docs.length; i++) {
      var doc = docs[i];
      if (fold(doc.title) === wanted) return doc;
      var aliases = doc.match || [];
      for (var j = 0; j < aliases.length; j++) {
        if (fold(aliases[j]) === wanted) return doc;
      }
    }
    return null;
  }

  function sectionForNumber(n) {
    var exact = null;
    var before = null;
    for (var i = 0; i < sections.length; i++) {
      var section = sections[i];
      if (n >= section.nStart && n <= section.nEnd) exact = section;
      if (section.nEnd < n && (!before || section.nEnd > before.nEnd)) before = section;
    }
    return exact || before;
  }

  function officialUrl(doc, section) {
    if (!doc) return "";
    if (!section || !section.anchor) return doc.url;
    return doc.url + "#" + encodeURIComponent(section.anchor);
  }

  function tokens(query) {
    return fold(query).split(/\s+/).filter(Boolean);
  }

  function matches(hay, query) {
    var parts = tokens(query);
    if (!parts.length) return false;
    var text = fold(hay);
    for (var i = 0; i < parts.length; i++) {
      if (text.indexOf(parts[i]) === -1) return false;
    }
    return true;
  }

  function search(query) {
    var q = String(query || "").trim();
    if (!q) return [];
    var results = [];
    var asNumber = /^\d{1,3}$/.test(q) ? parseInt(q, 10) : null;
    if (asNumber && asNumber >= 1 && asNumber <= 583) {
      var section = sectionForNumber(asNumber);
      results.push({
        href: "/ler?doc=compendio&n=" + asNumber,
        kicker: "Compêndio · n. " + asNumber,
        title: section ? section.title : "Parágrafo " + asNumber,
        meta: "Abre o trecho no texto oficial"
      });
    }
    docs.forEach(function (doc) {
      var hay = [doc.title, doc.author, doc.kind, doc.year, doc.themes].join(" ");
      if (matches(hay, q)) {
        results.push({
          href: "/ler?doc=" + encodeURIComponent(doc.id),
          kicker: doc.kind + " · " + doc.year,
          title: doc.title,
          meta: doc.author
        });
      }
    });
    var videoHits = 0;
    videos.forEach(function (video) {
      if (videoHits >= 4 || !matches(video.title, q)) return;
      videoHits += 1;
      results.push({
        href: "/videos#v-" + encodeURIComponent(video.id),
        kicker: "Vídeo · Caminhos e Vidas",
        title: video.title,
        meta: "Pe. Antonio Aparecido Alves"
      });
    });
    sections.forEach(function (section) {
      if (matches(section.title, q)) {
        results.push({
          href: "/ler?doc=compendio&n=" + section.nStart,
          kicker: "Compêndio · nn. " + section.nStart + "–" + section.nEnd,
          title: section.title,
          meta: "Capítulo do Compêndio"
        });
      }
    });
    var seen = {};
    return results.filter(function (item) {
      var key = item.href + "|" + item.title;
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    }).slice(0, 12);
  }

  function resultLink(item) {
    return '<a class="block rounded-xl bg-surface-container-low px-3 py-2.5" href="' + item.href + '">' +
      '<span class="block font-label-sm text-label-sm uppercase tracking-wider text-secondary font-semibold">' + esc(item.kicker) + '</span>' +
      '<span class="block font-title-md text-title-md text-primary">' + esc(item.title) + '</span>' +
      '<span class="block font-body-sm text-[13px] text-on-surface-variant">' + esc(item.meta) + '</span></a>';
  }

  function bindSearch(input, box) {
    if (!input || !box) return;
    function paint() {
      var items = search(input.value);
      box.innerHTML = items.map(resultLink).join("");
    }
    input.addEventListener("input", paint);
    paint();
  }

  function bindCards() {
    document.querySelectorAll(".encyclica-card").forEach(function (card) {
      card.style.cursor = "pointer";
      card.addEventListener("click", function () {
        var heading = card.querySelector("h2");
        if (!heading) return;
        var doc = findDoc(heading.textContent);
        if (doc) location.href = "/ler?doc=" + encodeURIComponent(doc.id);
      });
    });
  }

  function renderReader() {
    var root = document.getElementById("dsi-reader");
    if (!root) return;
    var params = new URLSearchParams(location.search);
    var id = params.get("doc") || "compendio";
    var number = parseInt(params.get("n") || "", 10);
    var doc = null;
    for (var i = 0; i < docs.length; i++) if (docs[i].id === id) doc = docs[i];
    if (!doc) doc = findDoc("Compêndio da Doutrina Social da Igreja");
    var section = number ? sectionForNumber(number) : null;
    var href = officialUrl(doc, section);
    var chapterHtml = "";
    if (doc.id === "compendio") {
      chapterHtml = sections.map(function (item) {
        var on = section && item.anchor === section.anchor;
        var link = officialUrl(doc, item);
        return '<a class="block rounded-xl px-3 py-2 ' + (on ? "bg-primary text-on-primary" : "bg-surface-container-low") + '" href="' + esc(link) + '" target="_blank" rel="noopener">' +
          '<span class="block font-label-sm text-[11px] uppercase tracking-wider ' + (on ? "text-secondary-container" : "text-secondary") + '">nn. ' + item.nStart + "–" + item.nEnd + '</span>' +
          '<span class="block font-body-md">' + esc(item.title) + '</span></a>';
      }).join("");
    }
    root.innerHTML =
      '<p class="font-label-sm text-label-sm uppercase tracking-widest text-secondary font-semibold">' + esc(doc.kind) + " · " + esc(doc.year) + '</p>' +
      '<h1 class="font-headline-md text-headline-md text-primary leading-tight">' + esc(doc.title) + '</h1>' +
      '<p class="font-body-md text-on-surface-variant">' + esc(doc.author) + '</p>' +
      (number ? '<p class="font-body-md text-on-surface">Parágrafo <strong>' + number + '</strong>' + (section ? " · " + esc(section.title) : "") + '</p>' : '') +
      '<a class="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-on-primary px-4 py-3 font-label-lg" href="' + esc(href) + '" target="_blank" rel="noopener">Ler na íntegra <span class="material-symbols-outlined text-[18px]">open_in_new</span></a>' +
      '<p class="font-body-sm text-[13px] text-outline">Texto oficial da Santa Sé, em vatican.va. O site do Vaticano não permite abrir o documento dentro desta página.</p>' +
      (chapterHtml ? '<div class="mt-4 flex flex-col gap-2" id="dsi-chapters">' + chapterHtml + '</div>' : '');
    if (section) {
      var marked = root.querySelector(".bg-primary");
      if (marked) marked.scrollIntoView({ block: "center" });
    }
  }

  load().then(function () {
    bindSearch(document.getElementById("dsi-q"), document.getElementById("dsi-results"));
    bindCards();
    renderReader();
  }).catch(function () {
    var box = document.getElementById("dsi-results");
    if (box) box.textContent = "Não foi possível carregar o acervo.";
  });
})();
