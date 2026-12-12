/* AIAD — démonstrateur de mission (page d'accueil).
   Six décisions et exécutions, dans l'ordre imposé par le contrat :
   les boutons « humains » portent le sceau, l'exécution appartient aux agents.
   Zéro dépendance (RGESN). Respecte prefers-reduced-motion. */
(function () {
  "use strict";

  var racine = document.querySelector("[data-mission]");
  if (!racine) return;

  var en = document.documentElement.lang === "en";
  var T = en ? {
    ferme: "Gate closed", ouverte: "Gate open", cours: "running", prouve: "evidence PASS",
    point: "Human checkpoint", attend: "Human checkpoint: waiting", franchi: "Human checkpoint: crossed",
    budget: function (h) { return h + " of 40 h"; },
    etapes: [
      ["Approve the mission", "A draft mission. Nothing starts until a person approves it.", true],
      ["Open the wave 1 Gates", "Mission approved by c.martin. Three SPECs are ready for review: each Gate is opened by a named person.", true],
      ["Let the agents run", "Wave 1 Gates are open. The three lots are independent: agents can run them in parallel.", false],
      ["Cross the checkpoint", "Wave 1 is verified: every lot has passing evidence. The contract requires a human decision before wave 2.", true],
      ["Open the wave 2 Gates", "Checkpoint crossed. Wave 2 depends on wave 1, and its Gates are still closed.", true],
      ["Let the agents run", "Wave 2 Gates are open.", false]
    ],
    fin: "Mission complete: five lots, five evidence files, four human decisions on record, 23 hours out of 40. The evidence file can be handed to a reviewer.",
    encours: "Agents are working inside their scope…"
  } : {
    ferme: "Gate fermée", ouverte: "Gate ouverte", cours: "en cours", prouve: "preuve PASS",
    point: "Point humain", attend: "Point humain : en attente", franchi: "Point humain : franchi",
    budget: function (h) { return h + " sur 40 h"; },
    etapes: [
      ["Approuver la mission", "Une mission en brouillon. Rien ne démarre tant qu'une personne ne l'a pas approuvée.", true],
      ["Ouvrir les Gates de la vague 1", "Mission approuvée par c.martin. Trois SPEC sont prêtes à être relues : chaque Gate est ouverte par une personne nommée.", true],
      ["Laisser les agents exécuter", "Les Gates de la vague 1 sont ouvertes. Les trois lots sont indépendants : les agents peuvent les mener en parallèle.", false],
      ["Franchir le point humain", "La vague 1 est vérifiée : chaque lot a une preuve au vert. Le contrat exige une décision humaine avant la vague 2.", true],
      ["Ouvrir les Gates de la vague 2", "Point franchi. La vague 2 dépend de la vague 1, et ses Gates sont encore fermées.", true],
      ["Laisser les agents exécuter", "Les Gates de la vague 2 sont ouvertes.", false]
    ],
    fin: "Mission terminée : cinq lots, cinq dossiers de preuves, quatre décisions humaines enregistrées, 23 heures sur 40. Le dossier peut être remis à un contrôleur.",
    encours: "Les agents travaillent dans leur périmètre…"
  };

  var action = racine.querySelector("[data-action]");
  var reset = racine.querySelector("[data-reset]");
  var journal = racine.querySelector("[data-journal]");
  var jauge = racine.querySelector("[data-jauge]");
  var budget = racine.querySelector("[data-budget]");
  var point = racine.querySelector("[data-point]");
  var calme = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var etape = 0;
  var minuteries = [];

  function lots(vague) {
    return Array.prototype.slice.call(racine.querySelectorAll('.lot[data-vague="' + vague + '"]'));
  }
  function poser(lot, etat, libelle) {
    lot.setAttribute("data-etat", etat);
    lot.querySelector("i").textContent = libelle;
  }
  function heures(h) {
    jauge.style.transform = "scaleX(" + (h / 40) + ")";
    budget.textContent = T.budget(h);
  }
  function plusTard(fn, ms) {
    if (calme) { fn(); return; }
    minuteries.push(setTimeout(fn, ms));
  }

  function afficher() {
    if (etape >= T.etapes.length) {
      journal.textContent = T.fin;
      action.hidden = true;
      reset.hidden = false;
      reset.focus();
      return;
    }
    var e = T.etapes[etape];
    action.textContent = e[0];
    action.className = "btn " + (e[2] ? "btn-primary" : "btn-ghost");
    action.disabled = false;
    journal.textContent = e[1];
  }

  function executer(vague, depart, arrivee, suite) {
    action.disabled = true;
    journal.textContent = T.encours;
    var liste = lots(vague);
    liste.forEach(function (lot) { poser(lot, "en-cours", T.cours); });
    liste.forEach(function (lot, i) {
      plusTard(function () {
        poser(lot, "verifie", T.prouve);
        heures(Math.round(depart + (arrivee - depart) * (i + 1) / liste.length));
        if (i === liste.length - 1) suite();
      }, 700 * (i + 1));
    });
  }

  function avancer() {
    switch (etape) {
      case 0: etape = 1; afficher(); break;
      case 1: lots(1).forEach(function (l) { poser(l, "pret", T.ouverte); }); etape = 2; afficher(); break;
      case 2: executer(1, 0, 14, function () {
        point.setAttribute("data-etat", "attend"); point.textContent = T.attend; etape = 3; afficher();
      }); break;
      case 3: point.setAttribute("data-etat", "franchi"); point.textContent = T.franchi; etape = 4; afficher(); break;
      case 4: lots(2).forEach(function (l) { poser(l, "pret", T.ouverte); }); etape = 5; afficher(); break;
      case 5: executer(2, 14, 23, function () { etape = 6; afficher(); }); break;
    }
  }

  function recommencer() {
    minuteries.forEach(clearTimeout);
    minuteries = [];
    etape = 0;
    lots(1).concat(lots(2)).forEach(function (l) { poser(l, "attente", T.ferme); });
    point.setAttribute("data-etat", "futur");
    point.textContent = T.point;
    heures(0);
    reset.hidden = true;
    action.hidden = false;
    afficher();
    action.focus();
  }

  action.addEventListener("click", avancer);
  reset.addEventListener("click", recommencer);
  action.hidden = false;
  afficher();
})();
