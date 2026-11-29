(function () {
  var GROUPS = [
    { id: "todos", label: "Todos" },
    { id: "compendio", label: "Compêndio" },
    { id: "formacao", label: "Formação" },
    { id: "fe", label: "Fé e política" },
    { id: "tv", label: "Na TV" },
    { id: "lives", label: "Lives" },
    { id: "cultural", label: "Momento cultural" }
  ];

  var videos = [];
  var active = "todos";

  function fold(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function esc(value) {
    return String(value || "").replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function when(value) {
    var parts = String(value || "").split("-");
    if (parts.length !== 3) return value;
    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
  }

  function label(id) {
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].id === id) return GROUPS[i].label;
    return "Vídeo";
  }

  function visible() {
    var query = fold(document.getElementById("video-q").value);
    return videos.filter(function (video) {
      if (active !== "todos" && video.group !== active) return false;
      var parts = query.split(/\s+/).filter(Boolean);
      if (!parts.length) return true;
      var text = fold(video.title + " " + label(video.group));
      for (var i = 0; i < parts.length; i++) {
        if (text.indexOf(parts[i]) === -1) return false;
      }
      return true;
    });
  }

  function openPlayer(card, video) {
    var frame = card.querySelector("[data-frame]");
    frame.innerHTML = '<iframe class="w-full aspect-video rounded-xl bg-black" src="https://www.youtube-nocookie.com/embed/' +
      encodeURIComponent(video.id) + '?rel=0" title="' + esc(video.title) +
      '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>';
  }

  function paint() {
    var items = visible();
    document.getElementById("video-count").textContent = items.length + (items.length === 1 ? " vídeo" : " vídeos");
    document.getElementById("video-list").innerHTML = items.map(function (video) {
      return '<article id="v-' + esc(video.id) + '" class="rounded-2xl bg-surface-container-low p-3 shadow-sm flex flex-col gap-2" data-id="' + esc(video.id) + '">' +
        '<div data-frame><button type="button" class="relative w-full aspect-video rounded-xl overflow-hidden bg-primary text-on-primary" data-play="' + esc(video.id) + '">' +
        '<img src="https://i.ytimg.com/vi/' + esc(video.id) + '/hqdefault.jpg" alt="" class="absolute inset-0 h-full w-full object-cover" loading="lazy" decoding="async"/>' +
        '<span class="absolute inset-0 bg-black/20"></span>' +
        '<span class="relative flex h-full flex-col items-center justify-center gap-1"><span class="material-symbols-outlined text-[40px]">play_circle</span><span class="font-label-md text-label-md">Assistir</span></span></button></div>' +
        '<div class="flex items-center justify-between gap-2"><span class="font-label-sm text-label-sm uppercase tracking-wider text-secondary font-semibold">' + esc(label(video.group)) + '</span>' +
        '<span class="font-label-sm text-label-sm text-on-surface-variant">' + esc(when(video.date)) + '</span></div>' +
        '<h3 class="font-title-md text-title-md text-primary leading-snug">' + esc(video.title) + '</h3>' +
        '<a class="font-label-md text-label-md text-secondary font-semibold" href="' + esc(video.source) + '" target="_blank" rel="noopener">Publicação original</a></article>';
    }).join("");
    document.querySelectorAll("[data-play]").forEach(function (button) {
      button.addEventListener("click", function () {
        var card = button.closest("article");
        var video = videos.filter(function (item) { return item.id === button.getAttribute("data-play"); })[0];
        if (video) openPlayer(card, video);
      });
    });
  }

  function filters() {
    document.getElementById("video-filters").innerHTML = GROUPS.map(function (group) {
      var on = group.id === active;
      return '<button type="button" data-group="' + group.id + '" class="shrink-0 px-3 py-1.5 rounded-full font-label-md text-label-md ' +
        (on ? "bg-primary text-on-primary" : "bg-surface-container-high text-on-surface-variant") + '">' + esc(group.label) + "</button>";
    }).join("");
    document.querySelectorAll("[data-group]").forEach(function (button) {
      button.addEventListener("click", function () {
        active = button.getAttribute("data-group");
        filters();
        paint();
      });
    });
  }

  fetch("/data/videos.json")
    .then(function (response) { return response.json(); })
    .then(function (data) {
      videos = data;
      filters();
      var wanted = (location.hash || "").replace(/^#v-/, "");
      if (wanted && videos.some(function (video) { return video.id === wanted; })) {
        active = "todos";
        filters();
        paint();
        var card = document.getElementById("v-" + wanted);
        if (card) {
          openPlayer(card, videos.filter(function (video) { return video.id === wanted; })[0]);
          card.scrollIntoView({ block: "center" });
        }
      } else {
        paint();
      }
      document.getElementById("video-q").addEventListener("input", paint);
    })
    .catch(function () {
      document.getElementById("video-list").textContent = "Não foi possível carregar os vídeos.";
    });
})();
