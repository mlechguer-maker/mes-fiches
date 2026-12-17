/* Logique de révision et d'agenda, sans interface.
   Ce fichier est testé automatiquement (tests/logic.test.js). */
(function (root) {
  'use strict';

  // Boîtes de Leitner : boîte 1 = tous les jours, boîte 5 = tous les 16 jours.
  var INTERVALLES = [1, 2, 4, 8, 16];
  var JOURS_MODE_CONTROLE = 3; // REV-04 : intensifié les 3 derniers jours

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // Date du jour au format AAAA-MM-JJ, en heure locale.
  function isoDate(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseIso(s) {
    var p = s.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0);
  }

  function addDays(iso, n) {
    var d = parseIso(iso);
    d.setDate(d.getDate() + n);
    return isoDate(d);
  }

  function daysBetween(a, b) { // b - a, en jours
    return Math.round((parseIso(b) - parseIso(a)) / 86400000);
  }

  // Lundi de la semaine qui contient la date.
  function mondayOf(iso) {
    var d = parseIso(iso);
    var jour = (d.getDay() + 6) % 7; // lundi = 0
    return addDays(iso, -jour);
  }

  function weekDays(iso) {
    var lundi = mondayOf(iso);
    var jours = [];
    for (var i = 0; i < 7; i++) jours.push(addDays(lundi, i));
    return jours;
  }

  function newCard(fields, today) {
    return {
      id: fields.id,
      subjectId: fields.subjectId,
      chapter: (fields.chapter || '').trim(),
      q: (fields.q || '').trim(),
      a: (fields.a || '').trim(),
      img: fields.img || null,
      box: 1,
      due: today,
      created: today,
      lastReviewed: null
    };
  }

  // REV-03 : auto-évaluation en 3 boutons.
  // 'revoir' : retour en boîte 1, revue demain.
  // 'presque' : même boîte, revue demain.
  // 'su' : boîte suivante, intervalle plus long.
  function grade(card, note, today) {
    var c = Object.assign({}, card);
    if (note === 'revoir') {
      c.box = 1;
      c.due = addDays(today, 1);
    } else if (note === 'presque') {
      c.due = addDays(today, 1);
    } else if (note === 'su') {
      c.box = Math.min(INTERVALLES.length, (c.box || 1) + 1);
      c.due = addDays(today, INTERVALLES[c.box - 1]);
    } else {
      throw new Error('Note inconnue : ' + note);
    }
    c.lastReviewed = today;
    return c;
  }

  function sameChapter(a, b) {
    var x = (a || '').trim().toLowerCase();
    var y = (b || '').trim().toLowerCase();
    return x === '' || x === y;
  }

  // Contrôles dans les 3 prochains jours (aujourd'hui compris).
  function activeControls(events, today) {
    return (events || []).filter(function (e) {
      if (e.type !== 'controle') return false;
      var j = daysBetween(today, e.date);
      return j >= 0 && j <= JOURS_MODE_CONTROLE;
    });
  }

  // Liste du jour : fiches arrivées à échéance + mode « avant le contrôle ».
  function todayList(cards, events, today) {
    var controles = activeControls(events, today);
    var liste = [];
    (cards || []).forEach(function (c) {
      var due = c.due <= today;
      var pourControle = controles.some(function (e) {
        return e.subjectId === c.subjectId && sameChapter(e.chapter, c.chapter);
      });
      // Une fiche déjà révisée aujourd'hui ne revient pas (sauf si toujours due).
      if (pourControle && c.lastReviewed === today && !due) pourControle = false;
      if (due || pourControle) {
        liste.push({ card: c, reason: due ? 'jour' : 'controle' });
      }
    });
    // Les fiches les plus en retard d'abord, puis les boîtes basses.
    liste.sort(function (a, b) {
      if (a.card.due !== b.card.due) return a.card.due < b.card.due ? -1 : 1;
      return (a.card.box || 1) - (b.card.box || 1);
    });
    return liste;
  }

  // ORG-02 : un contrôle génère des séances de révision courtes,
  // réparties sur au moins 3 jours quand c'est possible.
  function planSessions(controlDate, today) {
    var ecarts = [5, 3, 2, 1];
    var jours = ecarts.map(function (n) { return addDays(controlDate, -n); })
      .filter(function (d) { return d >= today; });
    if (jours.length < 3) {
      // Pas assez de temps : on prend tous les jours restants avant le contrôle.
      jours = [];
      for (var d = today; d < controlDate; d = addDays(d, 1)) jours.push(d);
    }
    return jours;
  }

  // Séances de toutes les échéances à venir, par date.
  function sessionsByDate(events, today) {
    var parDate = {};
    (events || []).forEach(function (e) {
      if (e.type !== 'controle' || e.date < today) return;
      planSessions(e.date, today).forEach(function (d) {
        (parDate[d] = parDate[d] || []).push(e);
      });
    });
    return parDate;
  }

  // PROG-02 : série indulgente. Compte les jours consécutifs avec révision,
  // en tolérant 2 jours manqués (jokers) par semaine.
  function streak(reviewDays, today) {
    var set = {};
    (reviewDays || []).forEach(function (d) { set[d] = true; });
    var serie = 0, jokersParSemaine = {};
    var d = set[today] ? today : addDays(today, -1);
    for (var i = 0; i < 366; i++) {
      if (set[d]) {
        serie++;
      } else {
        var sem = mondayOf(d);
        jokersParSemaine[sem] = (jokersParSemaine[sem] || 0) + 1;
        if (jokersParSemaine[sem] > 2) break;
      }
      d = addDays(d, -1);
    }
    return serie;
  }

  var api = {
    INTERVALLES: INTERVALLES,
    isoDate: isoDate, addDays: addDays, daysBetween: daysBetween,
    mondayOf: mondayOf, weekDays: weekDays,
    newCard: newCard, grade: grade, todayList: todayList,
    activeControls: activeControls, planSessions: planSessions,
    sessionsByDate: sessionsByDate, streak: streak
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(this);
