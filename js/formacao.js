(function () {
  var NOTES_KEY = "dsi.notas";
  var QUIZ_KEY = "dsi.quiz";
  var bank = [];
  var titles = {};
  var run = null;
  var mode = "rapido";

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

  function loadQuiz() {
    var data = storageGet(QUIZ_KEY, {});
    if (!data || typeof data !== "object") data = {};
    if (!data.answered || typeof data.answered !== "object") data.answered = {};
    if (!Array.isArray(data.history)) data.history = [];
    if (!data.streak || typeof data.streak !== "object") data.streak = { day: "", count: 0 };
    return data;
  }

  function loadNotes() {
    var notes = storageGet(NOTES_KEY, []);
    return Array.isArray(notes) ? notes : [];
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function dayKey(date) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
  }

  function shuffle(list) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function questionById(id) {
    for (var i = 0; i < bank.length; i++) if (bank[i].id === id) return bank[i];
    return null;
  }

  function lerHref(question) {
    var href = "/ler?doc=" + encodeURIComponent(question.docId);
    if (question.n) href += "&n=" + question.n;
    return href;
  }

  function correctCount(data) {
    return Object.keys(data.answered).filter(function (id) { return data.answered[id]; }).length;
  }

  function passed(attempt) {
    return attempt && attempt.mode === "prova" && attempt.total >= 8 && attempt.correct >= 6;
  }

  function badges(data) {
    var list = [];
    if (Object.keys(data.answered).length) list.push("Primeira resposta");
    if (data.streak.count >= 3) list.push("Três dias");
    if (data.history.some(function (item) { return item.total >= 4 && item.correct / item.total >= 0.8; })) list.push("Boa precisão");
    if (data.history.some(passed)) list.push("Formação básica");
    if (loadNotes().length) list.push("Caderno");
    return list;
  }

  function paintStats() {
    var data = loadQuiz();
    var ok = correctCount(data);
    var answered = Object.keys(data.answered).length;
    var accuracy = document.getElementById("quiz-accuracy");
    var streak = document.getElementById("quiz-streak");
    var badge = document.getElementById("quiz-badges");
    var points = document.getElementById("quiz-points");
    var progress = document.getElementById("quiz-progress-label");
    var bar = document.getElementById("quiz-progress-bar");
    var level = document.getElementById("quiz-level");
    var rank = document.getElementById("quiz-rank");
    if (accuracy) accuracy.textContent = answered ? Math.round((100 * ok) / answered) + "%" : "—";
    if (streak) {
      if (!data.streak.count) streak.textContent = "0";
      else if (data.streak.count === 1) streak.textContent = "1 dia";
      else streak.textContent = data.streak.count + " dias";
    }
    if (badge) badge.textContent = String(badges(data).length);
    if (points) points.textContent = String(ok * 10);
    if (progress) progress.textContent = ok + " / " + bank.length + " certas";
    if (bar) bar.style.width = (bank.length ? Math.round((100 * ok) / bank.length) : 0) + "%";
    var proved = data.history.some(passed);
    var rankName = "Iniciante";
    var levelName = "Nível 1";
    if (proved) {
      rankName = "Formado";
      levelName = "Nível 4";
    } else if (ok >= 8) {
      rankName = "Discípulo social";
      levelName = "Nível 3";
    } else if (ok >= 1) {
      rankName = "Ouvinte";
      levelName = "Nível 2";
    }
    if (level) level.textContent = levelName;
    if (rank) rank.textContent = rankName;
  }

  function setModeButton(next) {
    mode = next;
    var bar = document.getElementById("quiz-modes");
    if (!bar) return;
    var buttons = bar.querySelectorAll("button");
    var names = ["rapido", "dilema", "prova"];
    buttons.forEach(function (button, index) {
      var on = names[index] === next;
      button.classList.toggle("bg-surface-container-lowest", on);
      button.classList.toggle("text-primary", on);
      button.classList.toggle("font-semibold", on);
      button.classList.toggle("shadow-sm", on);
      button.classList.toggle("text-on-surface-variant", !on);
      button.classList.toggle("font-medium", !on);
    });
  }

  function card() {
    return document.getElementById("quiz-card");
  }

  function panel() {
    return document.getElementById("quiz-panel");
  }

  function hidePanel() {
    var node = panel();
    if (!node) return;
    node.style.display = "none";
    node.innerHTML = "";
  }

  function trackName(id) {
    return { economia: "Economia", familia: "Família", clima: "Casa comum", principios: "Princípios" }[id] || "";
  }

  function start(nextMode, track, scroll) {
    var ids = bank.filter(function (question) {
      if (track) return (question.tracks || []).indexOf(track) !== -1;
      return (question.modes || []).indexOf(nextMode) !== -1;
    }).map(function (question) { return question.id; });
    ids = shuffle(ids);
    var node = card();
    if (!ids.length) {
      if (node) node.innerHTML = '<p class="font-body-md text-on-surface">Nenhuma questão nesta trilha.</p>';
      hidePanel();
      return;
    }
    run = { mode: nextMode, track: track || "", ids: ids, index: 0, picked: null, correct: 0 };
    setModeButton(nextMode === "dilema" ? "dilema" : nextMode === "prova" ? "prova" : "rapido");
    paintQuestion();
    if (scroll && node) node.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function paintQuestion() {
    var question = questionById(run.ids[run.index]);
    var node = card();
    if (!question || !node) return;
    var letters = ["A", "B", "C", "D"];
    var kicker = question.topic;
    if (run.track) kicker = trackName(run.track) + " · " + kicker;
    var options = question.options.map(function (text, index) {
      var picked = run.picked !== null;
      var classes = "w-full text-left p-3 rounded-lg transition-all flex items-start gap-3 ";
      if (!picked) classes += "bg-surface-container-low hover:bg-surface-container";
      else if (index === question.answer) classes += "bg-secondary-container/30";
      else if (index === run.picked) classes += "bg-error-container";
      else classes += "bg-surface-container-low opacity-70";
      var mark = letters[index];
      if (picked && index === question.answer) mark = "✓";
      return '<button type="button" data-i="' + index + '" class="' + classes + '" ' + (picked ? "disabled" : "") + ">" +
        '<span class="w-6 h-6 rounded-full bg-surface-container-highest font-label-md font-semibold flex items-center justify-center shrink-0">' + mark + "</span>" +
        '<span class="font-body-md text-on-surface leading-tight">' + esc(text) + "</span></button>";
    }).join("");
    node.innerHTML =
      '<div class="flex items-center justify-between gap-space-sm">' +
      '<span class="font-label-sm text-label-sm font-semibold uppercase tracking-wider text-secondary">' + esc(kicker) + "</span>" +
      '<span class="font-label-sm text-label-sm font-semibold text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-full">' +
      (run.index + 1) + " / " + run.ids.length + "</span></div>" +
      '<h3 class="font-headline-sm text-headline-sm text-primary leading-snug">' + esc(question.prompt) + "</h3>" +
      '<div class="space-y-2.5" id="quiz-options">' + options + "</div>";
    node.querySelectorAll("button[data-i]").forEach(function (button) {
      button.addEventListener("click", function () { grade(parseInt(button.getAttribute("data-i"), 10)); });
    });
    if (run.picked === null) hidePanel();
    else paintExplain(question);
  }

  function grade(index) {
    if (!run || run.picked !== null) return;
    var question = questionById(run.ids[run.index]);
    if (!question) return;
    run.picked = index;
    if (index === question.answer) run.correct += 1;
    var data = loadQuiz();
    data.answered[question.id] = index === question.answer;
    var today = dayKey(new Date());
    if (data.streak.day !== today) {
      var yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      data.streak.count = data.streak.day === dayKey(yesterday) ? data.streak.count + 1 : 1;
      data.streak.day = today;
    }
    storageSet(QUIZ_KEY, data);
    paintStats();
    paintQuestion();
  }

  function paintExplain(question) {
    var node = panel();
    if (!node) return;
    var last = run.index + 1 >= run.ids.length;
    node.style.display = "block";
    node.innerHTML =
      '<div class="flex items-center gap-2">' +
      '<span class="material-symbols-outlined text-primary text-[18px]">menu_book</span>' +
      '<h4 class="font-title-md text-title-md text-primary font-semibold">Explicação</h4></div>' +
      '<p class="font-label-sm text-label-sm uppercase tracking-wider text-secondary font-semibold">' + esc(question.cite) + "</p>" +
      '<p class="font-body-md text-body-md text-on-surface leading-relaxed">' + esc(question.explain) + "</p>" +
      '<a class="inline-flex font-label-md text-label-md font-semibold text-primary underline" href="' + lerHref(question) + '">Abrir este trecho no leitor</a>' +
      '<div class="flex flex-col gap-2 pt-1">' +
      '<button id="quiz-next" type="button" class="w-full h-12 bg-primary text-on-primary rounded-xl font-label-lg font-semibold">' +
      (last ? "Ver resultado" : "Próxima questão (" + (run.index + 1) + " de " + run.ids.length + ")") + "</button>" +
      '<button id="quiz-save" type="button" class="w-full h-11 bg-surface-container-lowest text-primary rounded-xl font-label-md font-semibold">Salvar no caderno</button>' +
      "</div>";
    var next = document.getElementById("quiz-next");
    var save = document.getElementById("quiz-save");
    if (next) next.addEventListener("click", goNext);
    if (save) save.addEventListener("click", function () { saveCitation(question, save); });
  }

  function goNext() {
    if (!run || run.picked === null) return;
    if (run.index + 1 >= run.ids.length) {
      finish();
      return;
    }
    run.index += 1;
    run.picked = null;
    paintQuestion();
  }

  function saveCitation(question, button) {
    var notes = loadNotes();
    notes.push({
      id: uid(),
      docId: question.docId,
      docTitle: titles[question.docId] || question.cite,
      n: question.n || null,
      text: "Formação — " + question.topic + " (" + question.cite + "). " + question.explain,
      at: new Date().toISOString()
    });
    if (!storageSet(NOTES_KEY, notes)) {
      button.textContent = "Não foi possível gravar neste navegador.";
      return;
    }
    button.disabled = true;
    button.textContent = "Guardada no caderno deste aparelho";
    paintStats();
  }

  function finish() {
    var attempt = {
      at: new Date().toISOString(),
      mode: run.mode,
      track: run.track,
      correct: run.correct,
      total: run.ids.length
    };
    var againMode = run.mode;
    var againTrack = run.track;
    var data = loadQuiz();
    data.history = data.history.concat(attempt).slice(-30);
    storageSet(QUIZ_KEY, data);
    run = null;
    hidePanel();
    paintResult(attempt, againMode, againTrack);
    paintStats();
  }

  function paintResult(attempt, againMode, againTrack) {
    var node = card();
    if (!node) return;
    var win = passed(attempt);
    var when = new Date(attempt.at).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
    node.innerHTML =
      '<h3 class="font-headline-sm text-headline-sm text-primary">Você acertou ' + attempt.correct + " de " + attempt.total + ".</h3>" +
      '<p class="font-body-md text-on-surface-variant">Cada explicação cita o documento. O texto oficial abre pelo leitor.</p>' +
      (win
        ? '<div class="rounded-xl border border-[#DECFA9] bg-[#FAF6EE] p-4 text-center space-y-1">' +
          '<p class="font-label-sm uppercase tracking-wider text-secondary font-semibold">Formação básica</p>' +
          '<p class="font-headline-sm text-primary">Doutrina Social da Igreja</p>' +
          "<p>" + attempt.correct + " de " + attempt.total + " · " + esc(when) + "</p>" +
          '<p class="font-body-sm text-on-surface-variant">Registro deste aparelho. Não é um diploma da Santa Sé.</p></div>'
        : attempt.mode === "prova"
          ? '<p class="font-body-md text-on-surface">A prova pede 6 certas em 8. Você pode tentar de novo.</p>'
          : "") +
      '<button id="quiz-again" type="button" class="w-full h-12 bg-primary text-on-primary rounded-xl font-semibold">Fazer de novo</button>';
    var again = document.getElementById("quiz-again");
    if (again) again.addEventListener("click", function () { start(againMode, againTrack || null, true); });
  }

  function showProvaHome() {
    run = null;
    setModeButton("prova");
    hidePanel();
    var data = loadQuiz();
    var node = card();
    if (!node) return;
    var proves = data.history.filter(function (item) { return item.mode === "prova"; });
    var best = proves.reduce(function (max, item) { return Math.max(max, item.correct); }, 0);
    var lastPass = null;
    proves.forEach(function (item) { if (passed(item)) lastPass = item; });
    var emblemList = badges(data);
    node.innerHTML =
      '<h3 class="font-headline-sm text-headline-sm text-primary">Prova deste aparelho</h3>' +
      '<p class="font-body-md text-on-surface">Oito questões. Seis certas registram a formação básica neste navegador.</p>' +
      '<p class="font-body-md text-on-surface-variant">Tentativas: ' + proves.length + (proves.length ? ". Melhor marca: " + best + " de 8." : ".") + "</p>" +
      (emblemList.length
        ? '<p class="font-label-md text-secondary font-semibold">Emblemas: ' + esc(emblemList.join(", ")) + "</p>"
        : '<p class="font-body-md text-on-surface-variant">Os emblemas aparecem quando você responde, mantém uma sequência ou abre o caderno.</p>') +
      (lastPass
        ? '<div class="rounded-xl border border-[#DECFA9] bg-[#FAF6EE] p-4 text-center space-y-1">' +
          '<p class="font-label-sm uppercase tracking-wider text-secondary font-semibold">Formação básica</p>' +
          '<p class="font-headline-sm text-primary">Doutrina Social da Igreja</p>' +
          "<p>" + lastPass.correct + " de " + lastPass.total + " · " +
          esc(new Date(lastPass.at).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })) + "</p>" +
          '<p class="font-body-sm text-on-surface-variant">Registro deste aparelho. Não é um diploma da Santa Sé.</p></div>'
        : "") +
      '<button id="quiz-start-prova" type="button" class="w-full h-12 bg-primary text-on-primary rounded-xl font-semibold">Começar prova</button>';
    var startButton = document.getElementById("quiz-start-prova");
    if (startButton) startButton.addEventListener("click", function () { start("prova", null, true); });
  }

  function bindModes() {
    var bar = document.getElementById("quiz-modes");
    if (!bar) return;
    var buttons = bar.querySelectorAll("button");
    if (buttons[0]) buttons[0].addEventListener("click", function () { start("rapido", null, true); });
    if (buttons[1]) buttons[1].addEventListener("click", function () { start("dilema", null, true); });
    if (buttons[2]) buttons[2].addEventListener("click", showProvaHome);
  }

  function bindTracks() {
    document.querySelectorAll("article").forEach(function (article) {
      var heading = article.querySelector("h4");
      if (!heading) return;
      var text = heading.textContent || "";
      var track = "";
      if (text.indexOf("Economia") !== -1) track = "economia";
      if (text.indexOf("Família") !== -1 || text.indexOf("Familia") !== -1) track = "familia";
      if (text.indexOf("Climática") !== -1 || text.indexOf("Climatica") !== -1 || text.indexOf("Laudato") !== -1) track = "clima";
      if (!track) return;
      article.style.cursor = "pointer";
      article.addEventListener("click", function () { start("rapido", track, true); });
    });
    document.querySelectorAll("a").forEach(function (link) {
      if ((link.textContent || "").indexOf("Ver todas") === -1) return;
      link.addEventListener("click", function (event) {
        event.preventDefault();
        start("rapido", null, true);
      });
    });
  }

  bindModes();
  bindTracks();
  hidePanel();

  Promise.all([
    fetch("/data/quiz.json").then(function (response) { return response.json(); }),
    fetch("/data/docs.json").then(function (response) { return response.json(); })
  ]).then(function (pair) {
    bank = pair[0];
    pair[1].forEach(function (doc) { titles[doc.id] = doc.title; });
    paintStats();
    start("rapido", null);
  }).catch(function () {
    var node = card();
    if (node) node.textContent = "Não foi possível carregar as questões. Atualize a página.";
  });
})();
