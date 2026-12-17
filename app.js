/* Mes fiches : application de révision lue à voix haute.
   Tout est stocké sur le téléphone (IndexedDB). Rien n'est envoyé sur Internet. */
(function () {
  'use strict';
  var L = window.Logic;

  /* ---------- Données ---------- */

  var MATIERES_DEFAUT = [
    { id: 'maths', name: 'Maths', icon: '📐', color: '#2E6FBA' },
    { id: 'pc', name: 'Physique-chimie', icon: '⚗️', color: '#7A4FB0' },
    { id: 'svt', name: 'SVT', icon: '🌿', color: '#2F8A55' },
    { id: 'fr', name: 'Français', icon: '📖', color: '#C9731C' },
    { id: 'hg', name: 'Histoire-géo', icon: '🌍', color: '#8A6A3B' },
    { id: 'ang', name: 'Anglais', icon: '💬', color: '#1F8A8A' },
    { id: 'lv2', name: 'LV2', icon: '🗣️', color: '#B0569B' },
    { id: 'ses', name: 'SES', icon: '📊', color: '#5C6BC0' },
    { id: 'snt', name: 'SNT', icon: '💻', color: '#546E7A' }
  ];

  var REGLAGES_DEFAUT = {
    taille: 19, interligne: 1.6, lettres: 0.04, mots: 0.12,
    police: 'systeme', theme: 'creme',
    voix: '', vitesse: 0.9, lectureAuto: true
  };

  var POLICES = {
    systeme: { nom: 'Police du système', css: '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif' },
    verdana: { nom: 'Verdana', css: 'Verdana, Geneva, sans-serif' },
    avenir: { nom: 'Avenir', css: '"Avenir Next", Avenir, "Trebuchet MS", sans-serif' },
    arial: { nom: 'Arial', css: 'Arial, Helvetica, sans-serif' }
  };

  var THEMES = {
    creme: 'Crème', gris: 'Gris clair', bleu: 'Bleu pâle', blanc: 'Blanc',
    sombre: 'Sombre', auto: 'Comme l’iPhone'
  };

  var EXEMPLES = [
    { s: 'maths', ch: 'Calcul littéral', q: 'Développe (a + b) au carré.', a: 'a au carré, plus 2 a b, plus b au carré. On écrit : a² + 2ab + b².' },
    { s: 'maths', ch: 'Calcul littéral', q: 'Factorise a² − b².', a: '(a − b) fois (a + b).' },
    { s: 'maths', ch: 'Fonctions', q: 'Qu’est-ce que l’image d’un nombre x par une fonction f ?', a: 'C’est le nombre f de x, obtenu en appliquant la fonction à x.' },
    { s: 'pc', ch: 'Mouvement', q: 'Quelle est la formule de la vitesse moyenne ?', a: 'v = d / t. La vitesse est la distance divisée par la durée.' },
    { s: 'pc', ch: 'Corps purs et mélanges', q: 'Qu’est-ce qu’un corps pur ?', a: 'Une substance formée d’une seule espèce chimique.' },
    { s: 'svt', ch: 'La cellule', q: 'Quels sont les trois éléments présents dans toutes les cellules ?', a: 'Une membrane, un cytoplasme et de l’ADN.' },
    { s: 'svt', ch: 'La cellule', q: 'Où se trouve l’ADN dans une cellule animale ?', a: 'Dans le noyau.' }
  ];

  var etat = null;
  var BASE = 'mes-fiches', MAGASIN = 'etat', CLE = 'principal';

  function ouvrirBase() {
    return new Promise(function (ok, ko) {
      var req = indexedDB.open(BASE, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(MAGASIN); };
      req.onsuccess = function () { ok(req.result); };
      req.onerror = function () { ko(req.error); };
    });
  }

  function charger() {
    return ouvrirBase().then(function (db) {
      return new Promise(function (ok) {
        var req = db.transaction(MAGASIN).objectStore(MAGASIN).get(CLE);
        req.onsuccess = function () { ok(req.result || null); };
        req.onerror = function () { ok(null); };
      });
    }).catch(function () {
      // Secours si IndexedDB est indisponible
      try { return JSON.parse(localStorage.getItem(BASE)); } catch (e) { return null; }
    });
  }

  // Enregistrement immédiat après chaque changement (NF-03).
  function sauver() {
    var copie = JSON.parse(JSON.stringify(etat));
    return ouvrirBase().then(function (db) {
      return new Promise(function (ok, ko) {
        var tx = db.transaction(MAGASIN, 'readwrite');
        tx.objectStore(MAGASIN).put(copie, CLE);
        tx.oncomplete = ok;
        tx.onerror = function () { ko(tx.error); };
      });
    }).catch(function () {
      try { localStorage.setItem(BASE, JSON.stringify(copie)); }
      catch (e) { message('Le téléphone manque de place. Fais une sauvegarde.'); }
    });
  }

  function etatVide() {
    return {
      version: 1,
      reglages: Object.assign({}, REGLAGES_DEFAUT),
      matieres: MATIERES_DEFAUT.slice(),
      fiches: [],
      evenements: [],
      joursRevision: [],
      revisionsParJour: {},
      derniereSauvegarde: null,
      accueilVu: false
    };
  }

  function normaliser(e) {
    var base = etatVide();
    e = e || {};
    Object.keys(base).forEach(function (k) { if (e[k] === undefined) e[k] = base[k]; });
    e.reglages = Object.assign({}, REGLAGES_DEFAUT, e.reglages);
    return e;
  }

  function aujourdhui() { return L.isoDate(new Date()); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function matiere(id) {
    return etat.matieres.find(function (m) { return m.id === id; }) ||
      { id: id, name: 'Autre', icon: '📁', color: '#888888' };
  }

  /* ---------- Outils d'affichage ---------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function puce(m) {
    return '<span class="puce" style="--c:' + m.color + '"><span aria-hidden="true">' +
      m.icon + '</span>' + esc(m.name) + '</span>';
  }

  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
    'septembre', 'octobre', 'novembre', 'décembre'];

  function dateLisible(iso) {
    var p = iso.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    var n = L.daysBetween(aujourdhui(), iso);
    var texte = JOURS[d.getDay()] + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()];
    if (n === 0) return 'aujourd’hui';
    if (n === 1) return 'demain, ' + texte;
    return texte;
  }

  var minuteurToast;
  function message(t) {
    var el = document.getElementById('toast');
    el.textContent = t;
    el.classList.add('visible');
    clearTimeout(minuteurToast);
    minuteurToast = setTimeout(function () { el.classList.remove('visible'); }, 2600);
  }

  function appliquerReglages() {
    var r = etat.reglages, s = document.documentElement.style;
    s.setProperty('--taille', r.taille + 'px');
    s.setProperty('--interligne', r.interligne);
    s.setProperty('--lettres', r.lettres + 'em');
    s.setProperty('--mots', r.mots + 'em');
    s.setProperty('--police', (POLICES[r.police] || POLICES.systeme).css);
    document.body.setAttribute('data-theme', r.theme);
  }

  /* ---------- Voix (LEC-01, REV-02) ---------- */

  var synth = window.speechSynthesis;
  var voixDispo = [];

  function chargerVoix() {
    if (!synth) return;
    voixDispo = synth.getVoices().filter(function (v) { return /^fr/i.test(v.lang); });
  }
  if (synth) {
    chargerVoix();
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', chargerVoix);
    else synth.onvoiceschanged = chargerVoix;
  }

  function choisirVoix() {
    var v = voixDispo.find(function (x) { return x.voiceURI === etat.reglages.voix; });
    return v || voixDispo.find(function (x) { return x.lang === 'fr-FR'; }) || voixDispo[0] || null;
  }

  function stopVoix() {
    if (synth) synth.cancel();
    document.querySelectorAll('.mot.lu').forEach(function (m) { m.classList.remove('lu'); });
  }

  // Lit un texte. Si "conteneur" est donné, surligne le mot lu.
  function lire(texte, conteneur, fin) {
    if (!synth) { message('La lecture à voix haute n’est pas disponible ici.'); return; }
    stopVoix();
    var u = new SpeechSynthesisUtterance(texte);
    u.lang = 'fr-FR';
    var v = choisirVoix();
    if (v) u.voice = v;
    u.rate = etat.reglages.vitesse;
    if (conteneur) {
      var mots = conteneur.querySelectorAll('.mot');
      u.onboundary = function (ev) {
        if (ev.name && ev.name !== 'word') return;
        var i = ev.charIndex, courant = null;
        mots.forEach(function (m) {
          var d = +m.dataset.d;
          if (d <= i) courant = m;
        });
        mots.forEach(function (m) { m.classList.toggle('lu', m === courant); });
      };
    }
    u.onend = function () {
      if (conteneur) conteneur.querySelectorAll('.mot.lu').forEach(function (m) { m.classList.remove('lu'); });
      if (fin) fin();
    };
    synth.speak(u);
  }

  // Découpe un texte en mots pour le surlignage synchronisé.
  function motsHtml(texte) {
    var html = '', re = /\S+/g, m, dernier = 0;
    while ((m = re.exec(texte))) {
      html += esc(texte.slice(dernier, m.index)).replace(/\n/g, '<br>');
      html += '<span class="mot" data-d="' + m.index + '">' + esc(m[0]) + '</span>';
      dernier = m.index + m[0].length;
    }
    return html + esc(texte.slice(dernier)).replace(/\n/g, '<br>');
  }

  function texteEcran() {
    var main = document.getElementById('main');
    var clone = main.cloneNode(true);
    clone.querySelectorAll('[data-pas-lu], select, input, textarea, .tabbar').forEach(function (n) { n.remove(); });
    return clone.innerText.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s+\n/g, '\n');
  }

  /* ---------- Écrans ---------- */

  var main;
  var session = null; // révision en cours

  function afficher(html, titre) {
    stopVoix();
    main.innerHTML = html;
    document.getElementById('titre').textContent = titre || 'Mes fiches';
    window.scrollTo(0, 0);
  }

  function ecranAccueil() {
    var t = aujourdhui();
    var liste = L.todayList(etat.fiches, etat.evenements, t);
    var controles = etat.evenements
      .filter(function (e) { return e.date >= t; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
      .slice(0, 3);
    var faitesAujourdhui = etat.revisionsParJour[t] || 0;
    var serie = L.streak(etat.joursRevision, t);
    var h = '';

    if (!etat.accueilVu) {
      h += '<div class="carte"><h2>Bienvenue 👋</h2>' +
        '<p>Ici, tu crées des fiches question-réponse.</p>' +
        '<p>L’appli te les lit à voix haute et te les repropose au bon moment.</p>' +
        '<p>Tout reste sur ton téléphone. Personne d’autre ne les voit.</p>' +
        '<div class="rangee" data-pas-lu>' +
        '<button type="button" data-action="lire-accueil"><span aria-hidden="true">🔊</span>Écouter</button>' +
        '<button type="button" class="principal" data-action="accueil-vu"><span aria-hidden="true">👍</span>C’est parti</button>' +
        '</div></div>';
    }

    h += '<div class="carte"><h2>Aujourd’hui</h2>';
    if (liste.length) {
      h += '<p><strong>' + liste.length + '</strong> fiche' + (liste.length > 1 ? 's' : '') + ' à réviser.</p>' +
        '<a class="btn principal large" href="#/reviser"><span aria-hidden="true">🧠</span>Réviser maintenant</a>';
    } else if (etat.fiches.length) {
      h += '<p>Rien à réviser pour l’instant. Bravo !</p>';
    } else {
      h += '<p>Pas encore de fiche.</p>' +
        '<a class="btn principal large" href="#/fiche/nouvelle"><span aria-hidden="true">➕</span>Créer ma première fiche</a>' +
        '<button type="button" class="large" data-action="exemples"><span aria-hidden="true">✨</span>Essayer avec des exemples</button>';
    }
    if (faitesAujourdhui) h += '<p class="doux">Déjà ' + faitesAujourdhui + ' fiche' + (faitesAujourdhui > 1 ? 's' : '') + ' révisée' + (faitesAujourdhui > 1 ? 's' : '') + ' aujourd’hui.</p>';
    if (serie > 1) h += '<p>🔥 ' + serie + ' jours de révision. Un soir manqué ne remet pas tout à zéro.</p>';
    h += '</div>';

    h += '<div class="carte"><h2>À venir</h2>';
    if (controles.length) {
      controles.forEach(function (e) {
        var m = matiere(e.subjectId);
        h += '<div class="evt" style="--c:' + m.color + '"><span aria-hidden="true">' +
          (e.type === 'controle' ? '📝' : '📌') + '</span><span><strong>' +
          (e.type === 'controle' ? 'Contrôle' : 'Devoir') + ' de ' + esc(m.name) + '</strong>' +
          (e.chapter ? ' : ' + esc(e.chapter) : '') + '<br><span class="doux">' + dateLisible(e.date) + '</span></span></div>';
      });
    } else {
      h += '<p class="doux">Aucun contrôle noté.</p>';
    }
    h += '<a class="btn large" href="#/agenda/nouveau"><span aria-hidden="true">➕</span>Ajouter un contrôle</a></div>';

    if (etat.fiches.length && (!etat.derniereSauvegarde || L.daysBetween(etat.derniereSauvegarde, t) >= 7)) {
      h += '<div class="carte"><h2>💾 Sauvegarde</h2><p>Pense à garder une copie de tes fiches, au cas où.</p>' +
        '<button type="button" class="large" data-action="exporter"><span aria-hidden="true">💾</span>Sauvegarder maintenant</button></div>';
    }
    afficher(h, 'Mes fiches');
  }

  /* --- Liste des fiches --- */
  var filtreMatiere = '';

  function ecranFiches() {
    var fiches = etat.fiches.filter(function (f) { return !filtreMatiere || f.subjectId === filtreMatiere; });
    var utilisees = etat.matieres.filter(function (m) {
      return etat.fiches.some(function (f) { return f.subjectId === m.id; });
    });
    var h = '<a class="btn principal large" href="#/fiche/nouvelle"><span aria-hidden="true">➕</span>Nouvelle fiche</a>';
    if (utilisees.length > 1) {
      h += '<div class="choix-matieres" style="margin:12px 0" data-pas-lu>' +
        '<button type="button" style="--c:var(--accent)" data-filtre="" aria-pressed="' + (!filtreMatiere) + '">Toutes</button>' +
        utilisees.map(function (m) {
          return '<button type="button" style="--c:' + m.color + '" data-filtre="' + m.id + '" aria-pressed="' + (filtreMatiere === m.id) + '"><span aria-hidden="true">' + m.icon + '</span>' + esc(m.name) + '</button>';
        }).join('') + '</div>';
    }
    if (!fiches.length) {
      h += '<div class="vide"><div class="grand" aria-hidden="true">🗂️</div><p>Aucune fiche pour l’instant.</p>' +
        (etat.fiches.length ? '' : '<button type="button" data-action="exemples"><span aria-hidden="true">✨</span>Ajouter des exemples</button>') + '</div>';
    }
    // Groupées par matière puis chapitre
    fiches.slice().sort(function (a, b) {
      return (a.subjectId + a.chapter).localeCompare(b.subjectId + b.chapter);
    }).forEach(function (f) {
      var m = matiere(f.subjectId);
      h += '<a class="carte fiche-ligne bord-matiere" style="--c:' + m.color + '" href="#/fiche/' + f.id + '">' +
        puce(m) + (f.chapter ? ' <span class="doux">' + esc(f.chapter) + '</span>' : '') +
        '<div class="q">' + esc(f.q) + (f.img ? ' 🖼️' : '') + '</div>' +
        '<div class="doux">Boîte ' + f.box + ' sur 5 · prochaine révision : ' + dateLisible(f.due < aujourdhui() ? aujourdhui() : f.due) + '</div></a>';
    });
    afficher(h, 'Mes fiches (' + etat.fiches.length + ')');
  }

  /* --- Créer ou modifier une fiche (REV-01, REV-05) --- */
  var brouillonImage = null;

  function choixMatieres(selection, nom) {
    return '<div class="choix-matieres" role="group" aria-label="Matière" data-groupe="' + nom + '">' +
      etat.matieres.map(function (m) {
        return '<button type="button" style="--c:' + m.color + '" data-matiere="' + m.id + '" aria-pressed="' + (m.id === selection) + '"><span aria-hidden="true">' + m.icon + '</span>' + esc(m.name) + '</button>';
      }).join('') + '</div>';
  }

  function chapitresConnus(subjectId) {
    var vus = {};
    etat.fiches.concat(etat.evenements).forEach(function (f) {
      if (f.chapter && (!subjectId || f.subjectId === subjectId)) vus[f.chapter] = true;
    });
    return Object.keys(vus).sort();
  }

  function ecranEditionFiche(id) {
    var f = id ? etat.fiches.find(function (x) { return x.id === id; }) : null;
    if (id && !f) { location.hash = '#/fiches'; return; }
    var derniere = etat.fiches[etat.fiches.length - 1];
    var sel = f ? f.subjectId : (derniere ? derniere.subjectId : 'maths');
    brouillonImage = f ? f.img : null;
    var h = '<form id="form-fiche" autocomplete="off">' +
      '<label>Matière</label>' + choixMatieres(sel, 'fiche') +
      '<label for="chapitre">Chapitre <span class="doux">(facultatif)</span></label>' +
      '<input type="text" id="chapitre" list="liste-chapitres" value="' + esc(f ? f.chapter : (derniere && derniere.subjectId === sel ? derniere.chapter : '')) + '" placeholder="Par exemple : Fonctions">' +
      '<datalist id="liste-chapitres">' + chapitresConnus().map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>' +
      '<label for="question">Question</label>' +
      '<textarea id="question" required placeholder="Ta question">' + esc(f ? f.q : '') + '</textarea>' +
      '<div class="aide-dictee">🎤 Pour dicter, touche le micro du clavier.</div>' +
      '<label for="reponse">Réponse</label>' +
      '<textarea id="reponse" required placeholder="La réponse">' + esc(f ? f.a : '') + '</textarea>' +
      '<div class="aide-dictee">🎤 Pour dicter, touche le micro du clavier.</div>' +
      '<label>Image <span class="doux">(schéma, photo du cours)</span></label>' +
      '<div id="zone-image">' + (brouillonImage ? '<img class="apercu-img" src="' + brouillonImage + '" alt="Image de la fiche">' : '') + '</div>' +
      '<div class="rangee">' +
      '<label class="btn" style="margin:6px 0"><span aria-hidden="true">📷</span>' + (brouillonImage ? 'Changer' : 'Ajouter une photo') +
      '<input type="file" id="photo" accept="image/*" hidden></label>' +
      (brouillonImage ? '<button type="button" data-action="retirer-image" style="margin:6px 0"><span aria-hidden="true">🗑️</span>Retirer</button>' : '') +
      '</div>' +
      '<div class="rangee" style="margin-top:12px">' +
      '<button type="button" data-action="tester-voix"><span aria-hidden="true">🔊</span>Écouter</button>' +
      '<button type="submit" class="principal"><span aria-hidden="true">✅</span>Enregistrer</button></div>' +
      (f ? '<button type="button" class="large" data-action="supprimer-fiche" data-id="' + f.id + '" style="margin-top:20px"><span aria-hidden="true">🗑️</span>Supprimer cette fiche</button>' : '') +
      '</form>';
    afficher(h, f ? 'Modifier la fiche' : 'Nouvelle fiche');
    main.querySelector('#form-fiche').dataset.id = f ? f.id : '';
  }

  function enregistrerFiche(form) {
    var sel = form.querySelector('[data-groupe="fiche"] [aria-pressed="true"]');
    var q = form.querySelector('#question').value.trim();
    var a = form.querySelector('#reponse').value.trim();
    if (!q || !a) { message('Il manque la question ou la réponse.'); return; }
    var champs = {
      subjectId: sel ? sel.dataset.matiere : 'maths',
      chapter: form.querySelector('#chapitre').value.trim(),
      q: q, a: a, img: brouillonImage
    };
    var id = form.dataset.id;
    if (id) {
      var f = etat.fiches.find(function (x) { return x.id === id; });
      Object.assign(f, champs);
      message('Fiche modifiée ✅');
      sauver();
      location.hash = '#/fiches';
    } else {
      champs.id = uid();
      etat.fiches.push(L.newCard(champs, aujourdhui()));
      sauver();
      message('Fiche ajoutée ✅ Tu peux en créer une autre.');
      ecranEditionFiche(null);
    }
  }

  // Photo réduite pour ne pas remplir le téléphone (NF-06).
  function compresserImage(fichier) {
    return new Promise(function (ok, ko) {
      var lecteur = new FileReader();
      lecteur.onload = function () {
        var img = new Image();
        img.onload = function () {
          var max = 1200, w = img.width, h = img.height;
          if (w > max || h > max) {
            var k = max / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k);
          }
          var c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          ok(c.toDataURL('image/jpeg', 0.7));
        };
        img.onerror = ko;
        img.src = lecteur.result;
      };
      lecteur.onerror = ko;
      lecteur.readAsDataURL(fichier);
    });
  }

  /* --- Révision (REV-02, REV-03, REV-04) --- */

  function ecranReviser() {
    var t = aujourdhui();
    if (session && session.jour === t && session.file.length) return ecranCarte();
    if (session && (session.jour !== t || session.fin)) session = null;
    var liste = L.todayList(etat.fiches, etat.evenements, t);
    var controles = L.activeControls(etat.evenements, t);
    var h = '';
    if (!liste.length) {
      h += '<div class="vide"><div class="grand" aria-hidden="true">🌙</div>' +
        '<p>Rien à réviser aujourd’hui.</p><p class="doux">Les fiches reviendront au bon moment.</p>' +
        '<a class="btn" href="#/fiche/nouvelle"><span aria-hidden="true">➕</span>Créer une fiche</a></div>';
      return afficher(h, 'Réviser');
    }
    var parMatiere = {};
    liste.forEach(function (x) { parMatiere[x.card.subjectId] = (parMatiere[x.card.subjectId] || 0) + 1; });
    h += '<div class="carte"><h2>' + liste.length + ' fiche' + (liste.length > 1 ? 's' : '') + ' aujourd’hui</h2>' +
      Object.keys(parMatiere).map(function (id) { return '<div>' + puce(matiere(id)) + ' ' + parMatiere[id] + '</div>'; }).join('') + '</div>';
    if (controles.length) {
      h += '<div class="carte"><h2>📝 Mode contrôle</h2>' + controles.map(function (e) {
        return '<p>' + esc(matiere(e.subjectId).name) + (e.chapter ? ' (' + esc(e.chapter) + ')' : '') + ' : ' + dateLisible(e.date) + '.</p>';
      }).join('') + '<p class="doux">Toutes les fiches de ce chapitre sont ajoutées.</p></div>';
    }
    h += '<p class="doux">L’appli lit la question. Réponds à voix haute ou dans ta tête, puis regarde la réponse.</p>' +
      '<button type="button" class="principal large" data-action="commencer"><span aria-hidden="true">▶️</span>Commencer</button>' +
      (liste.length > 10 ? '<button type="button" class="large" data-action="commencer-10"><span aria-hidden="true">⏱️</span>Version courte : 10 fiches</button>' : '');
    afficher(h, 'Réviser');
  }

  function commencerSession(max) {
    var liste = L.todayList(etat.fiches, etat.evenements, aujourdhui());
    var ids = liste.map(function (x) { return x.card.id; });
    if (max) ids = ids.slice(0, max);
    session = { jour: aujourdhui(), file: ids, total: ids.length, faites: 0, notes: { su: 0, presque: 0, revoir: 0 }, dejaRevues: {}, reponseVisible: false, fin: false };
    ecranCarte(true);
  }

  function ecranCarte(lireTout) {
    var f = etat.fiches.find(function (x) { return x.id === session.file[0]; });
    if (!f) { session.file.shift(); return session.file.length ? ecranCarte(lireTout) : ecranFinSession(); }
    var m = matiere(f.subjectId);
    var pct = Math.round(100 * session.faites / Math.max(1, session.total));
    var h = '<div class="revision">' +
      '<div class="progression" aria-label="Progression ' + pct + ' pour cent"><div style="width:' + pct + '%"></div></div>' +
      '<p class="doux" data-pas-lu>' + (session.faites + 1) + ' sur ' + session.total + (session.file.length > session.total - session.faites ? ' (+ fiches à revoir)' : '') + '</p>' +
      '<div class="carte bord-matiere face" style="--c:' + m.color + '">' + puce(m) +
      (f.chapter ? ' <span class="doux">' + esc(f.chapter) + '</span>' : '') +
      '<div class="texte-fiche" id="txt-q" style="margin-top:10px">' + motsHtml(f.q) + '</div>';
    if (session.reponseVisible) {
      h += '<div class="reponse-separee"><div class="doux">Réponse</div><div class="texte-fiche" id="txt-a">' + motsHtml(f.a) + '</div></div>';
    }
    if (f.img && session.reponseVisible) h += '<img src="' + f.img + '" alt="Image de la fiche">';
    h += '</div>';
    if (!session.reponseVisible) {
      h += '<div class="rangee" data-pas-lu><button type="button" data-action="relire-q"><span aria-hidden="true">🔊</span>Réécouter</button>' +
        '<button type="button" class="principal" data-action="voir-reponse"><span aria-hidden="true">👀</span>Voir la réponse</button></div>';
    } else {
      h += '<p style="text-align:center" class="doux">Tu la savais ?</p>' +
        '<div class="notes" data-pas-lu>' +
        '<button type="button" class="revoir" data-note="revoir"><span aria-hidden="true">🔁</span><span>À revoir</span></button>' +
        '<button type="button" class="presque" data-note="presque"><span aria-hidden="true">🤏</span><span>Presque</span></button>' +
        '<button type="button" class="su" data-note="su"><span aria-hidden="true">✅</span><span>Je savais</span></button>' +
        '</div><button type="button" class="large" data-action="relire-a" style="margin-top:10px"><span aria-hidden="true">🔊</span>Réécouter la réponse</button>';
    }
    h += '<button type="button" class="large" data-action="arreter" style="margin-top:18px" data-pas-lu><span aria-hidden="true">⏸️</span>Faire une pause</button></div>';
    afficher(h, 'Réviser');
    if (etat.reglages.lectureAuto) {
      if (!session.reponseVisible && lireTout) lire(f.q, main.querySelector('#txt-q'));
      else if (session.reponseVisible) lire(f.a, main.querySelector('#txt-a'));
    }
  }

  function noter(note) {
    var id = session.file.shift();
    var i = etat.fiches.findIndex(function (x) { return x.id === id; });
    var t = aujourdhui();
    if (i >= 0) {
      // Seule la première réponse de la journée compte pour la planification.
      if (!session.dejaRevues[id]) etat.fiches[i] = L.grade(etat.fiches[i], note, t);
      if (!session.dejaRevues[id]) {
        session.faites++;
        session.notes[note]++;
        etat.revisionsParJour[t] = (etat.revisionsParJour[t] || 0) + 1;
        if (etat.joursRevision.indexOf(t) < 0) etat.joursRevision.push(t);
      }
      // Une fiche « à revoir » revient une fois en fin de séance.
      if (note === 'revoir' && !session.dejaRevues[id]) session.file.push(id);
      session.dejaRevues[id] = true;
      sauver();
    }
    session.reponseVisible = false;
    if (session.file.length) ecranCarte(true); else ecranFinSession();
  }

  // SOIR-05 : on montre ce qui a été fait, jamais ce qui manque.
  function ecranFinSession() {
    session.fin = true;
    var n = session.notes;
    var h = '<div class="vide"><div class="grand" aria-hidden="true">🎉</div>' +
      '<h2>Séance terminée</h2><p>Tu as révisé <strong>' + session.faites + '</strong> fiche' + (session.faites > 1 ? 's' : '') + '.</p></div>' +
      '<div class="carte"><p>✅ Je savais : ' + n.su + '</p><p>🤏 Presque : ' + n.presque + '</p><p>🔁 À revoir : ' + n.revoir + ' <span class="doux">(elles reviendront demain)</span></p></div>' +
      '<a class="btn principal large" href="#/accueil"><span aria-hidden="true">🏠</span>Retour à l’accueil</a>';
    afficher(h, 'Bravo');
    lire('Séance terminée. Tu as révisé ' + session.faites + ' fiche' + (session.faites > 1 ? 's' : '') + '. Bravo.');
  }

  /* --- Agenda (ORG-01, ORG-02) --- */
  var decalageSemaine = 0;

  function ecranAgenda() {
    var t = aujourdhui();
    var ref = L.addDays(t, 7 * decalageSemaine);
    var jours = L.weekDays(ref);
    var seances = L.sessionsByDate(etat.evenements, t);
    var p1 = jours[0].split('-'), p7 = jours[6].split('-');
    var h = '<a class="btn principal large" href="#/agenda/nouveau"><span aria-hidden="true">➕</span>Ajouter un contrôle ou un devoir</a>' +
      '<div class="semaine-nav" style="margin-top:12px" data-pas-lu>' +
      '<button type="button" data-semaine="-1" aria-label="Semaine précédente">◀️</button>' +
      '<strong>' + (decalageSemaine === 0 ? 'Cette semaine' : 'Du ' + (+p1[2]) + ' ' + MOIS[+p1[1] - 1] + ' au ' + (+p7[2]) + ' ' + MOIS[+p7[1] - 1]) + '</strong>' +
      '<button type="button" data-semaine="1" aria-label="Semaine suivante">▶️</button></div>';
    jours.forEach(function (j) {
      var evts = etat.evenements.filter(function (e) { return e.date === j; });
      var ses = seances[j] || [];
      var d = j.split('-');
      var nomJour = JOURS[new Date(+d[0], +d[1] - 1, +d[2]).getDay()];
      h += '<div class="carte jour' + (j === t ? ' aujourdhui' : '') + '"><h3>' + nomJour + ' ' + (+d[2]) + (j === t ? ' · aujourd’hui' : '') + '</h3>';
      if (!evts.length && !ses.length) h += '<div class="doux" style="font-size:0.9em">Rien de prévu</div>';
      evts.forEach(function (e) {
        var m = matiere(e.subjectId);
        h += '<div class="evt" style="--c:' + m.color + '"><span aria-hidden="true">' + (e.type === 'controle' ? '📝' : '📌') + '</span>' +
          '<span><strong>' + (e.type === 'controle' ? 'Contrôle' : 'Devoir') + ' · ' + esc(m.name) + '</strong>' + (e.chapter ? '<br>' + esc(e.chapter) : '') + '</span>' +
          '<button type="button" class="x" data-action="supprimer-evt" data-id="' + e.id + '" aria-label="Supprimer"><span aria-hidden="true">🗑️</span></button></div>';
      });
      ses.forEach(function (e) {
        h += '<div class="seance">🧠 Séance courte : ' + esc(matiere(e.subjectId).name) + (e.chapter ? ' (' + esc(e.chapter) + ')' : '') + '</div>';
      });
      h += '</div>';
    });
    afficher(h, 'Agenda');
  }

  function ecranNouvelEvenement() {
    var demain = L.addDays(aujourdhui(), 1);
    var h = '<form id="form-evt" autocomplete="off">' +
      '<label>Type</label><div class="choix-matieres" data-groupe="type">' +
      '<button type="button" style="--c:var(--accent)" data-type="controle" aria-pressed="true"><span aria-hidden="true">📝</span>Contrôle</button>' +
      '<button type="button" style="--c:var(--accent)" data-type="devoir" aria-pressed="false"><span aria-hidden="true">📌</span>Devoir</button></div>' +
      '<label>Matière</label>' + choixMatieres('maths', 'evt') +
      '<label for="evt-date">Date</label><input type="date" id="evt-date" value="' + demain + '" min="' + aujourdhui() + '" required>' +
      '<label for="evt-chap">Chapitre <span class="doux">(pour réviser les bonnes fiches)</span></label>' +
      '<input type="text" id="evt-chap" list="liste-chap-evt" placeholder="Vide = toute la matière">' +
      '<datalist id="liste-chap-evt">' + chapitresConnus().map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>' +
      '<div class="aide-dictee">🎤 Pour dicter, touche le micro du clavier.</div>' +
      '<p class="doux">Pour un contrôle, l’appli prévoit des séances courtes sur plusieurs jours, et ajoute toutes les fiches du chapitre les 3 derniers jours.</p>' +
      '<button type="submit" class="principal large"><span aria-hidden="true">✅</span>Enregistrer</button></form>';
    afficher(h, 'Ajouter à l’agenda');
  }

  /* --- Réglages (REG-02, REG-04, NF-08) --- */

  function curseur(id, libelle, min, max, pas, valeur, unite) {
    return '<label for="' + id + '">' + libelle + ' <span class="valeur" id="v-' + id + '">' + valeur + (unite || '') + '</span></label>' +
      '<input type="range" id="' + id + '" data-reglage="' + id + '" min="' + min + '" max="' + max + '" step="' + pas + '" value="' + valeur + '">';
  }

  function ecranReglages() {
    var r = etat.reglages;
    chargerVoix();
    var h = '<div class="carte apercu" id="apercu"><strong>Aperçu</strong><p id="txt-apercu">' +
      motsHtml('La cellule est l’unité de base du vivant. Elle contient de l’ADN.') + '</p></div>' +
      '<h2>Lecture à l’écran</h2>' +
      curseur('taille', 'Taille du texte', 17, 30, 1, r.taille, ' px') +
      curseur('interligne', 'Espace entre les lignes', 1.3, 2.2, 0.1, r.interligne) +
      curseur('lettres', 'Espace entre les lettres', 0, 0.2, 0.01, r.lettres) +
      curseur('mots', 'Espace entre les mots', 0, 0.5, 0.02, r.mots) +
      '<label for="police">Police</label><select id="police" data-reglage="police">' +
      Object.keys(POLICES).map(function (k) { return '<option value="' + k + '"' + (r.police === k ? ' selected' : '') + '>' + POLICES[k].nom + '</option>'; }).join('') + '</select>' +
      '<label for="theme">Couleur du fond</label><select id="theme" data-reglage="theme">' +
      Object.keys(THEMES).map(function (k) { return '<option value="' + k + '"' + (r.theme === k ? ' selected' : '') + '>' + THEMES[k] + '</option>'; }).join('') + '</select>' +
      '<h2>Voix</h2>' +
      '<label for="voix">Voix</label><select id="voix" data-reglage="voix"><option value="">Voix française par défaut</option>' +
      voixDispo.map(function (v) { return '<option value="' + esc(v.voiceURI) + '"' + (r.voix === v.voiceURI ? ' selected' : '') + '>' + esc(v.name) + '</option>'; }).join('') + '</select>' +
      '<div class="aide-dictee">D’autres voix plus naturelles se téléchargent dans Réglages de l’iPhone › Accessibilité › Contenu énoncé › Voix › Français.</div>' +
      curseur('vitesse', 'Vitesse de lecture', 0.5, 2, 0.1, r.vitesse, '×') +
      '<label class="rangee" style="align-items:center"><input type="checkbox" id="lectureAuto" data-reglage="lectureAuto"' + (r.lectureAuto ? ' checked' : '') + ' style="width:28px;height:28px;flex:0 0 auto"> Lire les fiches automatiquement</label>' +
      '<button type="button" class="large" data-action="tester-apercu"><span aria-hidden="true">🔊</span>Tester la voix</button>' +
      '<button type="button" class="large" data-action="reinit-affichage"><span aria-hidden="true">↩️</span>Revenir aux réglages de départ</button>' +

      '<h2>Matières</h2><div class="carte">' +
      etat.matieres.map(function (m) {
        return '<div class="evt" style="--c:' + m.color + '"><span aria-hidden="true">' + m.icon + '</span><span>' + esc(m.name) + '</span>' +
          '<button type="button" class="x" data-action="supprimer-matiere" data-id="' + m.id + '" aria-label="Retirer ' + esc(m.name) + '"><span aria-hidden="true">🗑️</span></button></div>';
      }).join('') +
      '<label for="nouvelle-matiere">Ajouter une matière</label>' +
      '<div class="rangee"><input type="text" id="nouvelle-matiere" placeholder="Par exemple : Latin" style="flex:2">' +
      '<button type="button" data-action="ajouter-matiere"><span aria-hidden="true">➕</span>Ajouter</button></div></div>' +

      '<h2>Sauvegarde</h2><div class="carte">' +
      '<p>Tes fiches sont seulement sur ce téléphone. Garde une copie dans Fichiers ou iCloud Drive.</p>' +
      (etat.derniereSauvegarde ? '<p class="doux">Dernière sauvegarde : ' + dateLisible(etat.derniereSauvegarde) + '.</p>' : '') +
      '<button type="button" class="principal large" data-action="exporter"><span aria-hidden="true">💾</span>Sauvegarder</button>' +
      '<label class="btn large"><span aria-hidden="true">📂</span>Restaurer une sauvegarde<input type="file" id="fichier-import" accept="application/json,.json" hidden></label>' +
      '</div>' +

      '<h2>Outils de l’iPhone utiles</h2><div class="carte">' +
      '<p>Énoncer l’écran : glisse deux doigts du haut de l’écran vers le bas pour tout entendre.</p>' +
      '<p class="doux">À activer dans Réglages › Accessibilité › Contenu énoncé.</p>' +
      '<p>Dictée : le micro du clavier marche dans tous les champs de l’appli.</p></div>' +

      '<h2>Effacer</h2><button type="button" class="large" data-action="tout-effacer"><span aria-hidden="true">🧹</span>Effacer toutes mes données</button>' +
      '<p class="doux" style="margin-top:20px">Mes fiches · version 0.1 · aucune donnée n’est envoyée sur Internet.</p>';
    afficher(h, 'Réglages');
  }

  function majReglage(input) {
    var cle = input.dataset.reglage;
    var v = input.type === 'checkbox' ? input.checked : input.value;
    if (input.type === 'range') v = parseFloat(v);
    etat.reglages[cle] = v;
    var aff = document.getElementById('v-' + cle);
    if (aff) aff.textContent = v + (cle === 'taille' ? ' px' : cle === 'vitesse' ? '×' : '');
    appliquerReglages();
    sauver();
  }

  /* --- Sauvegarde (NF-08) --- */

  function exporter() {
    var t = aujourdhui();
    var json = JSON.stringify(Object.assign({}, etat, { exporteLe: new Date().toISOString(), app: 'mes-fiches' }));
    var nom = 'mes-fiches-sauvegarde-' + t + '.json';
    var fichier;
    try { fichier = new File([json], nom, { type: 'application/json' }); } catch (e) { fichier = null; }
    var fini = function () {
      etat.derniereSauvegarde = t;
      sauver();
      message('Sauvegarde prête 💾');
      router();
    };
    if (fichier && navigator.canShare && navigator.canShare({ files: [fichier] })) {
      navigator.share({ files: [fichier], title: 'Sauvegarde Mes fiches' })
        .then(fini)
        .catch(function (e) { if (e && e.name !== 'AbortError') telecharger(json, nom, fini); });
    } else {
      telecharger(json, nom, fini);
    }
  }

  function telecharger(json, nom, fini) {
    var url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    var a = document.createElement('a');
    a.href = url; a.download = nom;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    fini();
  }

  function importer(fichier) {
    var lecteur = new FileReader();
    lecteur.onload = function () {
      try {
        var donnees = JSON.parse(lecteur.result);
        if (!donnees || donnees.app !== 'mes-fiches' || !Array.isArray(donnees.fiches)) throw new Error('format');
        if (!confirm('Remplacer les fiches de ce téléphone par celles de la sauvegarde (' + donnees.fiches.length + ' fiches) ?')) return;
        delete donnees.exporteLe; delete donnees.app;
        etat = normaliser(donnees);
        sauver();
        appliquerReglages();
        message('Sauvegarde restaurée ✅');
        location.hash = '#/accueil';
        router();
      } catch (e) {
        message('Ce fichier n’est pas une sauvegarde de l’appli.');
      }
    };
    lecteur.readAsText(fichier);
  }

  /* ---------- Navigation ---------- */

  function router() {
    var h = location.hash || '#/accueil';
    var parts = h.replace(/^#\//, '').split('/');
    var tab = parts[0];
    document.querySelectorAll('.tabbar a').forEach(function (a) {
      var actif = a.dataset.tab === (tab === 'fiche' ? 'fiches' : tab);
      a.classList.toggle('actif', actif);
      if (actif) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    switch (tab) {
      case 'reviser': return ecranReviser();
      case 'fiches': return ecranFiches();
      case 'fiche': return ecranEditionFiche(parts[1] === 'nouvelle' ? null : parts[1]);
      case 'agenda': return parts[1] === 'nouveau' ? ecranNouvelEvenement() : ecranAgenda();
      case 'reglages': return ecranReglages();
      default: return ecranAccueil();
    }
  }

  /* ---------- Gestes ---------- */

  function surClic(ev) {
    var b = ev.target.closest('button');
    if (!b || !main.contains(b)) return;

    // Choix dans un groupe (matière, type)
    var groupe = b.closest('[data-groupe]');
    if (groupe) {
      groupe.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
      return;
    }
    if (b.dataset.filtre !== undefined) { filtreMatiere = b.dataset.filtre; return ecranFiches(); }
    if (b.dataset.note) return noter(b.dataset.note);
    if (b.dataset.semaine) { decalageSemaine += +b.dataset.semaine; return ecranAgenda(); }

    var t = aujourdhui();
    switch (b.dataset.action) {
      case 'lire-accueil': return lire(texteEcran());
      case 'accueil-vu': etat.accueilVu = true; sauver(); return ecranAccueil();
      case 'exemples':
        EXEMPLES.forEach(function (x) {
          etat.fiches.push(L.newCard({ id: uid(), subjectId: x.s, chapter: x.ch, q: x.q, a: x.a }, t));
        });
        sauver();
        message('7 fiches d’exemple ajoutées. Tu pourras les supprimer.');
        return router();
      case 'commencer': return commencerSession();
      case 'commencer-10': return commencerSession(10);
      case 'voir-reponse': session.reponseVisible = true; return ecranCarte();
      case 'relire-q': return lire(main.querySelector('#txt-q').innerText, main.querySelector('#txt-q'));
      case 'relire-a': return lire(main.querySelector('#txt-a').innerText, main.querySelector('#txt-a'));
      case 'arreter':
        message('Pause. Tu reprendras où tu en étais.');
        location.hash = '#/accueil';
        return;
      case 'tester-voix': {
        var q = main.querySelector('#question').value, a = main.querySelector('#reponse').value;
        return lire((q ? 'Question : ' + q + '. ' : '') + (a ? 'Réponse : ' + a : ''));
      }
      case 'retirer-image':
        brouillonImage = null;
        main.querySelector('#zone-image').innerHTML = '';
        b.remove();
        return;
      case 'supprimer-fiche':
        if (!confirm('Supprimer cette fiche ?')) return;
        etat.fiches = etat.fiches.filter(function (f) { return f.id !== b.dataset.id; });
        sauver(); message('Fiche supprimée');
        location.hash = '#/fiches';
        return;
      case 'supprimer-evt':
        if (!confirm('Retirer de l’agenda ?')) return;
        etat.evenements = etat.evenements.filter(function (e) { return e.id !== b.dataset.id; });
        sauver(); return ecranAgenda();
      case 'tester-apercu': return lire(main.querySelector('#txt-apercu').innerText, main.querySelector('#txt-apercu'));
      case 'reinit-affichage':
        etat.reglages = Object.assign({}, REGLAGES_DEFAUT);
        appliquerReglages(); sauver(); return ecranReglages();
      case 'ajouter-matiere': {
        var champ = main.querySelector('#nouvelle-matiere');
        var nom = champ.value.trim();
        if (!nom) return;
        var couleurs = ['#2E6FBA', '#7A4FB0', '#2F8A55', '#C9731C', '#1F8A8A', '#B0569B', '#5C6BC0', '#8A6A3B'];
        etat.matieres.push({ id: uid(), name: nom, icon: '📘', color: couleurs[etat.matieres.length % couleurs.length] });
        sauver(); return ecranReglages();
      }
      case 'supprimer-matiere': {
        var id = b.dataset.id;
        var n = etat.fiches.filter(function (f) { return f.subjectId === id; }).length;
        if (n) { message('Cette matière a encore ' + n + ' fiche' + (n > 1 ? 's' : '') + '.'); return; }
        etat.matieres = etat.matieres.filter(function (m) { return m.id !== id; });
        sauver(); return ecranReglages();
      }
      case 'exporter': return exporter();
      case 'tout-effacer':
        if (!confirm('Effacer toutes tes fiches, ton agenda et tes réglages ? Fais d’abord une sauvegarde si tu veux les garder.')) return;
        etat = etatVide();
        session = null;
        sauver(); appliquerReglages();
        message('Tout est effacé.');
        location.hash = '#/accueil';
        return router();
    }
  }

  function surEnvoi(ev) {
    ev.preventDefault();
    var f = ev.target;
    if (f.id === 'form-fiche') return enregistrerFiche(f);
    if (f.id === 'form-evt') {
      var type = f.querySelector('[data-groupe="type"] [aria-pressed="true"]').dataset.type;
      var mat = f.querySelector('[data-groupe="evt"] [aria-pressed="true"]');
      var date = f.querySelector('#evt-date').value;
      if (!date) { message('Choisis une date.'); return; }
      etat.evenements.push({
        id: uid(), type: type, subjectId: mat ? mat.dataset.matiere : 'maths',
        chapter: f.querySelector('#evt-chap').value.trim(), date: date
      });
      sauver();
      message(type === 'controle' ? 'Contrôle ajouté. Les séances sont prévues 📅' : 'Devoir ajouté 📌');
      decalageSemaine = Math.floor(L.daysBetween(L.mondayOf(aujourdhui()), date) / 7);
      location.hash = '#/agenda';
    }
  }

  function surChangement(ev) {
    var el = ev.target;
    if (el.dataset.reglage) return majReglage(el);
    if (el.id === 'photo' && el.files[0]) {
      compresserImage(el.files[0]).then(function (url) {
        brouillonImage = url;
        main.querySelector('#zone-image').innerHTML = '<img class="apercu-img" src="' + url + '" alt="Image de la fiche">';
      }).catch(function () { message('Impossible de lire cette image.'); });
    }
    if (el.id === 'fichier-import' && el.files[0]) importer(el.files[0]);
  }

  /* ---------- Démarrage ---------- */

  document.addEventListener('DOMContentLoaded', function () {
    main = document.getElementById('main');
    charger().then(function (donnees) {
      etat = normaliser(donnees);
      appliquerReglages();
      main.addEventListener('click', surClic);
      main.addEventListener('submit', surEnvoi);
      main.addEventListener('change', surChangement);
      main.addEventListener('input', function (ev) { if (ev.target.type === 'range') majReglage(ev.target); });
      document.getElementById('btn-ecouter').addEventListener('click', function () {
        if (synth && synth.speaking) return stopVoix();
        lire(texteEcran());
      });
      window.addEventListener('hashchange', router);
      router();
      // Demande au navigateur de ne pas effacer les données.
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    });
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  });
})();
