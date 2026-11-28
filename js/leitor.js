(function () {
  var NOTES_KEY = "dsi.notas";
  var PREF_KEY = "dsi.leitura";
  var docs = [];
  var sections = [];
  var editingId = null;
  var themes = {
    pergaminho: ["#FAF7F2", "#1C1C19"],
    puro: ["#FFFFFF", "#1C1C19"],
    noturno: ["#1A1715", "#FAF7F2"]
  };
  var state = loadPref();

  var params = new URLSearchParams(location.search);
  if (params.get("doc")) state.docId = params.get("doc");
  if (params.get("n")) {
    var fromUrl = parseInt(params.get("n"), 10);
    if (fromUrl) state.n = fromUrl;
  }

  function loadPref() {
    var saved = storageGet(PREF_KEY, {});
    return {
      docId: saved.docId || "compendio",
      n: saved.n || 1,
      size: saved.size || 19,
      theme: themes[saved.theme] ? saved.theme : "pergaminho",
      family: saved.family === "sans" ? "sans" : "serif"
    };
  }

  function storageGet(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  function loadNotes() {
    var notes = storageGet(NOTES_KEY, []);
    return Array.isArray(notes) ? notes : [];
  }

  function esc(value) {
    return String(value || "").replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function fold(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function currentDoc() {
    for (var i = 0; i < docs.length; i++) {
      if (docs[i].id === state.docId) return docs[i];
    }
    return docs[0] || null;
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

  function sectionIndex(section) {
    for (var i = 0; i < sections.length; i++) {
      if (sections[i] === section) return i;
    }
    return -1;
  }

  function officialUrl(doc, n) {
    if (!doc) return "";
    if (doc.id !== "compendio" || !n) return doc.url;
    var section = sectionForNumber(n);
    if (!section || !section.anchor) return doc.url;
    return doc.url + "#" + encodeURIComponent(section.anchor);
  }

  function savePref() {
    storageSet(PREF_KEY, state);
  }

  function toast(message) {
    var box = document.getElementById("save-toast");
    if (!box) return;
    box.textContent = message;
    box.classList.remove("hidden");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () {
      box.classList.add("hidden");
    }, 2800);
  }

  function applyStyle() {
    var canvas = document.getElementById("reading-canvas");
    var pair = themes[state.theme] || themes.pergaminho;
    if (canvas) {
      canvas.style.backgroundColor = pair[0];
      canvas.style.color = pair[1];
    }
    var family = state.family === "sans" ? "'Inter', sans-serif" : "'EB Garamond', serif";
    document.querySelectorAll("#reading-canvas .reading-text").forEach(function (node) {
      node.style.fontSize = state.size + "px";
      node.style.lineHeight = state.size + 9 + "px";
      node.style.color = pair[1];
      node.style.fontFamily = family;
    });
    var indicator = document.getElementById("font-size-indicator");
    if (indicator) indicator.textContent = state.size + "px" + (state.size === 19 ? " (Padrão)" : "");
    var slider = document.getElementById("font-slider");
    if (slider) slider.value = String(state.size);
    markTheme();
    markFamily();
  }

  function markTheme() {
    Object.keys(themes).forEach(function (name) {
      var button = document.getElementById(name === "noturno" ? "theme-sepia" : "theme-" + name);
      if (!button) return;
      button.style.outline = name === state.theme ? "2px solid #7a1c1c" : "";
    });
  }

  function markFamily() {
    var serif = document.getElementById("font-serif-btn");
    var sans = document.getElementById("font-sans-btn");
    if (!serif || !sans) return;
    var on = ["bg-surface-container-lowest", "text-primary"];
    serif.classList.remove(on[0], on[1]);
    sans.classList.remove(on[0], on[1]);
    (state.family === "sans" ? sans : serif).classList.add(on[0], on[1]);
  }

  function setSize(value) {
    var next = Math.max(15, Math.min(24, parseInt(value, 10) || 19));
    state.size = next;
    savePref();
    applyStyle();
  }

  function bindChrome() {
    var trigger = document.getElementById("doc-selector-trigger");
    var modal = document.getElementById("doc-selector-modal");
    if (trigger && modal) {
      trigger.addEventListener("click", function () {
        modal.classList.toggle("hidden");
        modal.classList.toggle("flex");
      });
    }
    var typoBtn = document.getElementById("typo-settings-btn");
    var typoPanel = document.getElementById("typo-settings-panel");
    var typoClose = document.getElementById("typo-close-btn");
    if (typoBtn && typoPanel) {
      typoBtn.addEventListener("click", function () {
        typoPanel.classList.toggle("hidden");
        typoPanel.classList.toggle("flex");
      });
    }
    if (typoClose && typoPanel) {
      typoClose.addEventListener("click", function () {
        typoPanel.classList.add("hidden");
        typoPanel.classList.remove("flex");
      });
    }
    var slider = document.getElementById("font-slider");
    var dec = document.getElementById("font-decrease");
    var inc = document.getElementById("font-increase");
    if (slider) slider.addEventListener("input", function (event) { setSize(event.target.value); });
    if (dec) dec.addEventListener("click", function () { setSize(state.size - 1); });
    if (inc) inc.addEventListener("click", function () { setSize(state.size + 1); });
    var themeMap = { "theme-pergaminho": "pergaminho", "theme-puro": "puro", "theme-sepia": "noturno" };
    Object.keys(themeMap).forEach(function (id) {
      var button = document.getElementById(id);
      if (!button) return;
      button.addEventListener("click", function () {
        state.theme = themeMap[id];
        savePref();
        applyStyle();
      });
    });
    var serif = document.getElementById("font-serif-btn");
    var sans = document.getElementById("font-sans-btn");
    if (serif) serif.addEventListener("click", function () { state.family = "serif"; savePref(); applyStyle(); });
    if (sans) sans.addEventListener("click", function () { state.family = "sans"; savePref(); applyStyle(); });
    var main = document.querySelector("main");
    if (main) main.style.paddingBottom = "7rem";
    var player = document.querySelector('section[aria-label="Player Pontifício Lectio Magisterial"]');
    if (player) player.remove();
    var floater = document.querySelector("aside.fixed.bottom-56");
    if (floater) floater.remove();
  }

  function prepareNotes() {
    var input = document.getElementById("quick-note-input");
    if (!input) return;
    var section = input.closest("section");
    var heading = section.querySelector("h3");
    if (heading && heading.parentElement) {
      var sub = heading.parentElement.querySelector("span");
      if (sub) sub.textContent = "Guardadas neste aparelho";
    }
    section.querySelectorAll("span").forEach(function (node) {
      var label = node.textContent.trim();
      if ((/IndexedDB/.test(label) || /^\d+ neste aparelho$/.test(label)) && node.children.length === 0) {
        node.id = "dsi-note-count";
      }
      if (node.classList.contains("animate-ping")) node.classList.remove("animate-ping");
    });
    section.querySelectorAll("div").forEach(function (node) {
      if (node.querySelector && node.querySelector("#quick-note-input")) return;
      if (/salário justo|salario justo/i.test(node.textContent) && node.querySelector("button")) node.remove();
    });
    var composer = input.closest("div");
    if (!document.getElementById("dsi-notes-list") && composer && composer.parentNode) {
      var list = document.createElement("div");
      list.id = "dsi-notes-list";
      list.className = "flex flex-col gap-2";
      composer.parentNode.insertBefore(list, composer);
    }
    var legacy = section.querySelector("button[title^='Vincular']");
    if (legacy && !document.getElementById("dsi-note-n")) {
      var label = document.createElement("label");
      label.className = "flex items-center gap-1 text-[#574240]";
      label.innerHTML = '<span class="font-label-sm text-label-sm font-bold">§</span>';
      var field = document.createElement("input");
      field.id = "dsi-note-n";
      field.type = "number";
      field.min = "1";
      field.max = "999";
      field.inputMode = "numeric";
      field.placeholder = "nº";
      field.className = "w-16 px-2 py-1 rounded-lg bg-[#F4EDE0] border border-[#DECFA9] text-[#2D241E]";
      field.setAttribute("aria-label", "Número do parágrafo");
      label.appendChild(field);
      legacy.replaceWith(label);
    }
    var labelNode = section.querySelector("label[for='quick-note-input']");
    if (labelNode) {
      var icon = labelNode.querySelector(".material-symbols-outlined");
      labelNode.textContent = "";
      if (icon) labelNode.appendChild(icon);
      labelNode.appendChild(document.createTextNode(" Nova anotação"));
    }
    var save = document.getElementById("save-note-btn");
    if (save) save.addEventListener("click", saveNote);
    var list = document.getElementById("dsi-notes-list");
    if (list) {
      list.addEventListener("click", function (event) {
        var button = event.target.closest("button");
        if (!button) return;
        var id = button.getAttribute("data-id");
        if (button.getAttribute("data-act") === "edit") beginEdit(id);
        if (button.getAttribute("data-act") === "delete") removeNote(id);
      });
    }
    if (!document.getElementById("dsi-note-cancel")) {
      var cancel = document.createElement("button");
      cancel.id = "dsi-note-cancel";
      cancel.type = "button";
      cancel.className = "hidden px-3 py-2 rounded-xl text-[#7a1c1c] font-label-md font-semibold";
      cancel.textContent = "Cancelar";
      cancel.addEventListener("click", function () {
        editingId = null;
        input.value = "";
        paintComposer();
      });
      if (save && save.parentNode) save.parentNode.insertBefore(cancel, save);
    }
  }

  function paintComposer() {
    var save = document.getElementById("save-note-btn");
    var cancel = document.getElementById("dsi-note-cancel");
    var caption = save ? save.querySelector("span:last-child") : null;
    if (caption) caption.textContent = editingId ? "Atualizar nota" : "Salvar nota";
    if (cancel) cancel.classList.toggle("hidden", !editingId);
  }

  function noteCount() {
    var notes = loadNotes();
    var node = document.getElementById("dsi-note-count");
    if (node) node.textContent = notes.length + " neste aparelho";
    return notes;
  }

  function renderNotes() {
    var list = document.getElementById("dsi-notes-list");
    if (!list) return;
    var notes = noteCount().slice().sort(function (a, b) {
      return String(b.at).localeCompare(String(a.at));
    });
    list.textContent = "";
    if (!notes.length) {
      var empty = document.createElement("p");
      empty.className = "font-body-md text-[#574240] px-1";
      empty.textContent = "Nenhuma nota ainda. Escreva abaixo e toque em Salvar nota.";
      list.appendChild(empty);
      return;
    }
    notes.forEach(function (note) {
      var card = document.createElement("article");
      card.className = "p-3.5 rounded-2xl bg-[#FAF6EE] border border-[#E3D8C3] shadow-sm flex flex-col gap-2";
      var head = document.createElement("div");
      head.className = "flex items-center justify-between gap-2";
      var title = document.createElement("p");
      title.className = "font-label-md text-label-md font-bold text-[#775a19]";
      title.textContent = (note.docTitle || "Nota") + (note.n ? " · n. " + note.n : "");
      var when = document.createElement("span");
      when.className = "font-label-sm text-label-sm text-[#785a1a] shrink-0";
      when.textContent = formatWhen(note.at);
      head.appendChild(title);
      head.appendChild(when);
      var body = document.createElement("p");
      body.className = "font-body-md text-[#2D241E]";
      body.style.whiteSpace = "pre-wrap";
      body.textContent = note.text || "";
      var actions = document.createElement("div");
      actions.className = "flex items-center gap-2";
      actions.appendChild(noteButton("Editar", "edit", note.id));
      actions.appendChild(noteButton("Apagar", "delete", note.id));
      card.appendChild(head);
      card.appendChild(body);
      card.appendChild(actions);
      list.appendChild(card);
    });
  }

  function noteButton(label, act, id) {
    var button = document.createElement("button");
    button.type = "button";
    button.setAttribute("data-act", act);
    button.setAttribute("data-id", id);
    button.className = "px-2 py-1 rounded-lg bg-[#EFE6D5] border border-[#DDD3C0] font-label-sm text-label-sm font-semibold text-[#574240]";
    button.textContent = label;
    return button;
  }

  function formatWhen(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  }

  function beginEdit(id) {
    var notes = loadNotes();
    var note = null;
    for (var i = 0; i < notes.length; i++) if (notes[i].id === id) note = notes[i];
    if (!note) return;
    editingId = id;
    var input = document.getElementById("quick-note-input");
    var field = document.getElementById("dsi-note-n");
    if (input) input.value = note.text || "";
    if (field) field.value = note.n || "";
    paintComposer();
    if (input) input.focus();
  }

  function removeNote(id) {
    if (!window.confirm("Apagar esta nota deste aparelho?")) return;
    var notes = loadNotes().filter(function (note) { return note.id !== id; });
    if (!storageSet(NOTES_KEY, notes)) {
      toast("Não foi possível gravar neste navegador.");
      return;
    }
    if (editingId === id) {
      editingId = null;
      var input = document.getElementById("quick-note-input");
      if (input) input.value = "";
      paintComposer();
    }
    renderNotes();
    toast("Nota apagada deste aparelho.");
  }

  function saveNote() {
    var input = document.getElementById("quick-note-input");
    var field = document.getElementById("dsi-note-n");
    var text = input ? input.value.trim() : "";
    if (!text) {
      if (input) input.focus();
      toast("Escreva a nota antes de salvar.");
      return;
    }
    var doc = currentDoc();
    var n = field && field.value ? parseInt(field.value, 10) : null;
    if (!n) n = null;
    var notes = loadNotes();
    if (editingId) {
      var found = false;
      notes.forEach(function (note) {
        if (note.id !== editingId) return;
        found = true;
        note.text = text;
        note.n = n;
        note.at = new Date().toISOString();
      });
      if (!found) editingId = null;
    }
    if (!editingId) {
      notes.push({
        id: uid(),
        docId: doc ? doc.id : "",
        docTitle: doc ? doc.title : "Nota",
        n: n,
        text: text,
        at: new Date().toISOString()
      });
    }
    if (!storageSet(NOTES_KEY, notes)) {
      toast("Não foi possível gravar neste navegador.");
      return;
    }
    editingId = null;
    if (input) input.value = "";
    paintComposer();
    renderNotes();
    toast("Nota guardada neste aparelho.");
  }

  function closeModal() {
    var modal = document.getElementById("doc-selector-modal");
    if (!modal) return;
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }

  function renderTrigger() {
    var trigger = document.getElementById("doc-selector-trigger");
    var doc = currentDoc();
    if (!trigger || !doc) return;
    var meta = trigger.querySelector("span.font-label-sm");
    var title = trigger.querySelector("span.font-title-md");
    var sub = trigger.querySelector("span.font-label-md");
    if (meta) meta.textContent = doc.author + " · " + doc.year;
    if (title) title.textContent = doc.title;
    if (sub) {
      if (doc.id === "compendio") {
        var section = sectionForNumber(state.n || 1);
        sub.textContent = section ? section.title : "Parágrafos 1 a 583";
      } else {
        sub.textContent = doc.kind;
      }
    }
  }

  function renderDocList() {
    var list = document.getElementById("dsi-doc-list");
    var filter = document.getElementById("dsi-doc-filter");
    if (!list) return;
    var query = fold(filter ? filter.value : "");
    list.textContent = "";
    docs.forEach(function (doc) {
      if (query && fold(doc.title + " " + doc.author + " " + doc.kind).indexOf(query) === -1) return;
      var button = document.createElement("button");
      button.type = "button";
      var active = doc.id === state.docId;
      button.className = "w-full text-left p-2.5 rounded-lg flex items-center justify-between gap-2 " +
        (active ? "bg-secondary-container/30" : "hover:bg-surface-container");
      var copy = document.createElement("span");
      copy.className = "flex flex-col min-w-0";
      var name = document.createElement("span");
      name.className = "font-label-lg text-label-lg font-semibold text-[#2D241E] truncate";
      name.textContent = doc.title + " (" + doc.year + ")";
      var who = document.createElement("span");
      who.className = "font-label-sm text-label-sm text-[#574240] truncate";
      who.textContent = doc.author + " · " + doc.kind;
      copy.appendChild(name);
      copy.appendChild(who);
      button.appendChild(copy);
      if (active) {
        var mark = document.createElement("span");
        mark.className = "material-symbols-outlined text-[18px] text-[#775a19]";
        mark.textContent = "check_circle";
        button.appendChild(mark);
      }
      button.addEventListener("click", function () {
        chooseDoc(doc.id, doc.id === "compendio" ? (state.n || 1) : null);
      });
      list.appendChild(button);
    });
  }

  function fillModal() {
    var modal = document.getElementById("doc-selector-modal");
    if (!modal) return;
    modal.style.maxHeight = "70vh";
    modal.style.overflow = "auto";
    modal.innerHTML =
      '<div class="flex items-center justify-between pb-1">' +
      '<span class="font-label-sm text-label-sm uppercase tracking-wider text-secondary font-semibold">Acervo</span>' +
      '<span class="font-label-sm text-label-sm">Neste aparelho</span></div>' +
      '<input id="dsi-doc-filter" type="search" placeholder="Filtrar documento" class="w-full px-3 py-2 rounded-lg bg-surface-container border border-[#DFD5C2] text-[#2D241E]" aria-label="Filtrar documento">' +
      '<div id="dsi-doc-list" class="flex flex-col gap-1"></div>';
    var filter = document.getElementById("dsi-doc-filter");
    if (filter) filter.addEventListener("input", renderDocList);
    renderDocList();
  }

  function chooseDoc(id, n) {
    state.docId = id;
    var doc = currentDoc();
    if (doc && doc.id === "compendio") state.n = n || 1;
    else state.n = n || null;
    savePref();
    closeModal();
    renderTrigger();
    renderCanvas();
    renderDocList();
    if (!editingId) {
      var field = document.getElementById("dsi-note-n");
      if (field) field.value = state.n || "";
    }
  }

  function renderCanvas() {
    var canvas = document.getElementById("reading-canvas");
    var doc = currentDoc();
    if (!canvas) return;
    if (!doc) {
      canvas.innerHTML = '<p class="reading-text">Não foi possível carregar o acervo.</p>';
      applyStyle();
      return;
    }
    var compendio = doc.id === "compendio";
    var n = compendio ? (state.n || 1) : state.n;
    var section = compendio ? sectionForNumber(n || 1) : null;
    canvas.innerHTML =
      '<div class="text-center py-space-sm mb-4">' +
      '<div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EDE3CE] text-[#775a19] border border-[#DECFA9] mb-2">' +
      '<span class="material-symbols-outlined text-[14px]">auto_stories</span>' +
      '<span class="font-label-sm text-label-sm uppercase tracking-widest font-semibold">Texto oficial</span></div>' +
      '<h2 class="reading-text font-headline-md text-[#7a1c1c] font-bold leading-tight">' + esc(doc.title) + "</h2>" +
      '<p class="reading-text mt-1">' + esc(doc.author + " · " + doc.year + " · " + doc.kind) + "</p></div>" +
      '<p class="reading-text mb-4">O texto na íntegra está no site da Santa Sé e abre em outra aba. Aqui ficam o lugar da leitura e as suas notas, só neste aparelho.</p>' +
      '<div class="flex flex-col gap-3">' +
      (compendio
        ? '<label class="font-label-sm text-label-sm uppercase tracking-wider text-[#775a19] font-bold">Trecho<select id="dsi-section" class="mt-1 w-full p-2 rounded-lg bg-[#FAF6EE] text-[#2D241E] border border-[#DECFA9]"></select></label>'
        : "") +
      '<label class="font-label-sm text-label-sm uppercase tracking-wider text-[#775a19] font-bold">' +
      (compendio ? "Parágrafo" : "Parágrafo da sua nota") +
      '<input id="dsi-n" type="number" min="1" max="' + (compendio ? "583" : "999") + '" class="mt-1 w-28 px-3 py-2 rounded-lg bg-[#FAF6EE] text-[#2D241E] border border-[#DECFA9]"></label>' +
      '<a id="dsi-open" class="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#5b0309] text-white font-semibold" target="_blank" rel="noopener">Abrir texto oficial</a>' +
      (section ? '<p class="reading-text text-center">' + esc(section.title) + "</p>" : "") +
      "</div>";
    var select = document.getElementById("dsi-section");
    if (select) {
      sections.forEach(function (item, index) {
        var option = document.createElement("option");
        option.value = String(index);
        option.textContent = item.nStart + "–" + item.nEnd + " · " + item.title;
        select.appendChild(option);
      });
      if (section) select.value = String(sectionIndex(section));
      select.addEventListener("change", function () {
        var picked = sections[parseInt(select.value, 10)];
        if (!picked) return;
        state.n = picked.nStart;
        savePref();
        renderCanvas();
        renderTrigger();
        if (!editingId) {
          var noteField = document.getElementById("dsi-note-n");
          if (noteField) noteField.value = state.n;
        }
      });
    }
    var number = document.getElementById("dsi-n");
    if (number) {
      number.value = n || "";
      number.addEventListener("change", function () {
        var value = parseInt(number.value, 10);
        state.n = value || null;
        if (compendio && state.n) {
          if (state.n < 1) state.n = 1;
          if (state.n > 583) state.n = 583;
        }
        savePref();
        renderCanvas();
        renderTrigger();
        if (!editingId) {
          var noteField = document.getElementById("dsi-note-n");
          if (noteField) noteField.value = state.n || "";
        }
      });
    }
    var open = document.getElementById("dsi-open");
    if (open) {
      open.href = officialUrl(doc, compendio ? (state.n || 1) : null);
      if (compendio && state.n) open.textContent = "Abrir n. " + state.n + " no texto oficial";
    }
    applyStyle();
  }

  try {
    bindChrome();
    prepareNotes();
    renderNotes();
    applyStyle();
  } catch (err) {
    var failed = document.getElementById("reading-canvas");
    if (failed) failed.textContent = "ERRO " + err.message;
    return;
  }

  Promise.all([
    fetch("/data/docs.json").then(function (response) { return response.json(); }),
    fetch("/data/compendio.json").then(function (response) { return response.json(); })
  ]).then(function (pair) {
    docs = pair[0];
    sections = pair[1];
    if (!currentDoc()) state.docId = "compendio";
    if (currentDoc() && currentDoc().id === "compendio" && !state.n) state.n = 1;
    fillModal();
    renderTrigger();
    renderCanvas();
    if (!editingId) {
      var field = document.getElementById("dsi-note-n");
      if (field && !field.value) field.value = state.n || "";
    }
  }).catch(function () {
    var canvas = document.getElementById("reading-canvas");
    if (canvas) canvas.innerHTML = '<p class="reading-text">Não foi possível carregar o acervo. Atualize a página.</p>';
  });
})();
