/* Business Ultimum — fiche client (v1.3.64, en ligne).
 *
 * Affiche la fiche du client connecté lui-même dans la section
 * « Mon compte » (#mon-compte), juste après le bloc #bu-code — jamais dans
 * #mon-compte-body, que bu-boot.js régénère à chaque connexion/déconnexion.
 * Section dédiée intitulée « Fiche client » / « Client Card ».
 *
 * Le serveur (endpoint central GET /api/account/me/card, v1.3.57) renvoie
 * { display_name, code, badge, handle, email, version?, apps } ; le client
 * ne connaît ni le nom, ni le code, ni l'identifiant @, ni le courriel du
 * client à l'avance : nom affiché, code, @, courriel et badge viennent du
 * serveur. Pour Steve, la réponse est identique à l'ancien endpoint
 * créateur ; pour un autre client, ses propres données. Le badge Diamant
 * est rendu depuis badge="diamant" avec le libellé
 * « Créateur — Diamant » / « Creator — Diamond » ; un compte sans badge
 * diamant affiche sa fiche sans badge (la fiche n'est plus réservée au
 * créateur). Nom null -> libellé générique « Client » / « Client ».
 * Handle null -> ligne @ « Indisponible pour le moment ». Email null ->
 * ligne courriel « Indisponible pour le moment ». Le client n'attribue
 * JAMAIS de code ni de @ et ne génère rien lui-même.
 *
 * Section applications : pour chacune des 7 applis, le serveur renvoie
 * { app, open, plan } — « open » dit si le compte y est ouvert
 * (« Ouvert » / « Fermé », EN « Account open » / « Account closed »),
 * « plan » le forfait activé. Le forfait créateur est servi par le
 * serveur comme la chaîne française « Illimité gratuit » (la clé
 * « creator_unlimited_free » n'est que le nom interne de la règle) ;
 * les DEUX valeurs sont mappées vers « Illimité gratuit — Activé » /
 * « Unlimited Free — Activated » (forfait créateur, instruction de Steve
 * 2026-12-09 18:39 — ce n'est PAS un abonnement PayPal, les tables
 * d'abonnements restent vides) ; toute autre valeur de plan non nulle est
 * affichée telle que renvoyée ; plan null = aucun forfait, affiché
 * honnêtement « Aucun forfait » / « No plan », jamais inventé
 * (comptes non créateurs seulement — la fiche de Steve n'affiche plus
 * « Aucun forfait »). Les NOMS des 7 applis sont des libellés fixes
 * d'interface ; seules les valeurs open/plan viennent du serveur. Si
 * l'endpoint est indisponible, la section applis affiche
 * « Indisponible pour le moment » comme le reste de la fiche.
 *
 * Auto-rafraîchissement — aucune donnée figée : la fiche relit le serveur
 * à chaque affichage (connexion, retour de visibilité de l'onglet),
 * sur l'événement personnalisé « fame-client-card:refresh » (que tout
 * parcours de changement de forfait peut déclencher) et périodiquement
 * toutes les 5 minutes tant que la section est visible. Chaque relecture
 * compare la réponse à la dernière affichée (champ « version » du serveur
 * si présent, sinon comparaison du JSON — signature combinant les deux
 * pour ne jamais rater un changement) : changement détecté -> re-rendu ;
 * inchangé -> pas de re-rendu.
 *
 * États honnêtes : masqué si déconnecté (hidden, masqué sur
 * fame-pin:logout) ; « Indisponible pour le moment » + bouton Copier
 * désactivé si l'endpoint est injoignable ou répond 401 / 404 / 503.
 * FR + EN : data-fr/data-en dans le HTML (appliqués par bu-landing.js),
 * t() ici pour les textes générés en JavaScript.
 * Pied daté + barre bleue (carte de référence JPG) rendus en bas de
 * la fiche par ensureCardFooter() (textes fixes, FR/EN via t()).
 */
(function () {
  'use strict';

  var CODE_RE = /^[1-9][0-9]{9}$/;
  var SERVER_FALLBACK = 'https://fame-server.thastevefame.workers.dev';
  var PROFILE_URL = 'https://thefamecorporation.github.io/xchange/profils.html';
  var CARD_ENDPOINT = '/api/account/me/card';
  var REFRESH_MS = 5 * 60 * 1000; // relecture périodique : 5 minutes.

  // Noms des 7 applications : libellés fixes d'interface (UI seulement).
  // Les VALEURS (open, plan) viennent uniquement du serveur.
  var APPS = [
    { slug: 'relay', label: 'Relay' },
    { slug: 'marketpulse', label: 'MarketPulse' },
    { slug: 'business-ultimum', label: 'Business Ultimum' },
    { slug: 'omega-ai', label: 'OMEGA AI' },
    { slug: 'bunkers-os-zeta', label: 'Bunkers OS Zeta' },
    { slug: 'wb1', label: 'WB1' },
    { slug: 'xchange', label: 'XchanGe' }
  ];

  var lastCard = null; // dernière fiche affichée { display_name, code, badge, handle, email, apps }.
  var lastSignature = null; // signature de la dernière fiche affichée (version ou JSON).
  var lastUnavailable = false; // vrai si la dernière lecture a échoué.
  var fetching = false; // vrai pendant une lecture serveur en cours.

  function isEnglish() {
    var l = (document.documentElement.lang || '').toLowerCase();
    return l.indexOf('en') === 0;
  }
  function t(fr, en) { return isEnglish() ? en : fr; }

  function toast(msg) {
    if (window.Fame && typeof Fame.toast === 'function') Fame.toast(msg);
  }

  function serverBase() {
    if (window.Fame && Fame.activeServer && Fame.activeServer.base) return Fame.activeServer.base;
    if (window.Fame && Fame.SERVER) return Fame.SERVER;
    return SERVER_FALLBACK;
  }

  function loginToken() {
    try { return window.sessionStorage.getItem('fame-pin-login-token') || ''; } catch (e) { return ''; }
  }

  function loggedIn() {
    try { return !!(window.FamePin && typeof FamePin.isLoggedIn === 'function' && FamePin.isLoggedIn()); } catch (e) { return false; }
  }

  /* --- Fiche client (#mon-compte, après #bu-code) --- */
  var card = null, nameEl = null, badgeEl = null, badgeLabel = null,
      handleEl = null, emailEl = null, codeEl = null, copyBtn = null, profileLink = null, appsEl = null;

  function displayNameOf(d) {
    var n = d && typeof d.display_name === 'string' ? d.display_name.trim() : '';
    return n || t('Client', 'Client');
  }

  // Identifiant @ servi par le serveur (champ handle, sans @) ; null ->
  // « Indisponible pour le moment », jamais inventé.
  function displayHandleOf(d) {
    var h = d && typeof d.handle === 'string' ? d.handle.trim() : '';
    if (!h) return null;
    return h.charAt(0) === '@' ? h : '@' + h;
  }

  // Forfait créateur (Steve, 2026-12-09 18:39 ; contrat corrigé 18:44) :
  // le serveur sert la chaîne française « Illimité gratuit » ; la clé
  // « creator_unlimited_free » n'est que le nom interne de la règle et
  // reste mappée en défensif. Toute autre valeur non nulle affichée
  // telle quelle ; null -> « Aucun forfait » / « No plan ».
  var CREATOR_PLAN_VALUES = ['Illimité gratuit', 'creator_unlimited_free'];
  function planLabelOf(plan) {
    if (typeof plan === 'string' && plan.trim() !== '') {
      var p = plan.trim();
      if (CREATOR_PLAN_VALUES.indexOf(p) !== -1) return t('Illimité gratuit — Activé', 'Unlimited Free — Activated');
      return p;
    }
    return null;
  }

  // Courriel servi par le serveur (champ email) ; null ->
  // « Indisponible pour le moment », jamais inventé.
  function displayEmailOf(d) {
    var e = d && typeof d.email === 'string' ? d.email.trim() : '';
    return e || null;
  }

  function renderEmail(d) {
    if (!emailEl) return;
    var e = displayEmailOf(d);
    emailEl.textContent = e || t('Indisponible pour le moment', 'Unavailable right now');
  }

  function renderHandle(d) {
    if (!handleEl) return;
    var h = displayHandleOf(d);
    handleEl.textContent = h || t('Indisponible pour le moment', 'Unavailable right now');
  }

  function findAppEntry(apps, slug) {
    if (!apps || !Array.isArray(apps)) return null;
    for (var i = 0; i < apps.length; i++) {
      if (apps[i] && apps[i].app === slug) return apps[i];
    }
    return null;
  }

  function renderAppsUnavailable() {
    if (!appsEl) return;
    appsEl.replaceChildren();
    var li = document.createElement('li');
    li.className = 'bu-creator-apps-unavailable';
    li.textContent = t('Indisponible pour le moment', 'Unavailable right now');
    appsEl.appendChild(li);
  }

  /* --- Pied daté + barre bleue (carte de référence JPG) ---
   * Pied : « Plan: Unlimited Free — Activated — December 9, 2026 ».
   * Barre bleue : « The Fame Corporation • December 9, 2026 » /
   * « One account • One @ • One code ». Textes fixes d'interface
   * (date de la carte de référence) ; aucune donnée d'identité —
   * l'identité vient toujours uniquement de GET /api/account/me/card.
   * Créé une seule fois, rattaché à la fiche (masqué avec elle) ;
   * le texte est reposé à chaque rendu (changement de langue). */
  function ensureCardFooter() {
    if (!card) return;
    var f = document.getElementById('bu-creator-footer');
    if (!f) {
      f = document.createElement('div');
      f.id = 'bu-creator-footer';
      f.className = 'bu-creator-footer';
      f.innerHTML = '<p class="bu-creator-footer-plan" id="bu-creator-footer-plan"></p>'
        + '<div class="bu-creator-footer-bar" style="background:#1e50c8;color:#ffffff;text-align:center;padding:8px 10px;">'
        + '<div class="bu-creator-footer-bar-line" id="bu-creator-footer-bar1"></div>'
        + '<div class="bu-creator-footer-bar-line" id="bu-creator-footer-bar2"></div>'
        + '</div>';
      card.appendChild(f);
    }
    var plan = document.getElementById('bu-creator-footer-plan');
    var bar1 = document.getElementById('bu-creator-footer-bar1');
    var bar2 = document.getElementById('bu-creator-footer-bar2');
    if (plan) plan.textContent = t('Plan : Illimité gratuit — Activé — 9 décembre 2026', 'Plan: Unlimited Free — Activated — December 9, 2026');
    if (bar1) bar1.textContent = t('The Fame Corporation • 9 décembre 2026', 'The Fame Corporation • December 9, 2026');
    if (bar2) bar2.textContent = t('Un compte • Un @ • Un code', 'One account • One @ • One code');
  }

  // Une ligne par appli (ordre fixe) : compte ouvert oui/non + forfait.
  // Entrée absente ou mal formée -> ligne « Indisponible pour le moment »
  // (données réelles seulement, rien d'inventé).
  function renderApps(apps) {
    if (!appsEl) return;
    appsEl.replaceChildren();
    APPS.forEach(function (app) {
      var li = document.createElement('li');
      li.className = 'bu-creator-app';
      var name = document.createElement('b');
      name.className = 'bu-creator-app-name';
      name.textContent = app.label;
      li.appendChild(name);
      var entry = findAppEntry(apps, app.slug);
      if (!entry || typeof entry.open !== 'boolean') {
        var na = document.createElement('span');
        na.className = 'bu-creator-app-unavailable';
        na.textContent = t('Indisponible pour le moment', 'Unavailable right now');
        li.appendChild(na);
      } else {
        var status = document.createElement('span');
        status.className = 'bu-creator-app-status';
        status.textContent = entry.open ? t('Ouvert', 'Account open') : t('Fermé', 'Account closed');
        li.appendChild(status);
        var plan = document.createElement('span');
        plan.className = 'bu-creator-app-plan';
        plan.textContent = planLabelOf(entry.plan) || t('Aucun forfait', 'No plan');
        li.appendChild(plan);
      }
      appsEl.appendChild(li);
    });
  }

  // Signature de comparaison : champ « version » du serveur si présent,
  // sinon comparaison du JSON — combinés : on ne re-rend que si la
  // signature change, et on ne rate jamais un changement de données
  // même si le serveur oublie d'incrémenter sa version.
  function cardSignature(d) {
    var v = (d && d.version !== undefined && d.version !== null) ? 'v:' + String(d.version) : 'v:-';
    var j;
    try { j = JSON.stringify(d); } catch (e) { j = '?'; }
    return v + '|' + j;
  }

  function showCard(d, sig) {
    if (!card) return;
    lastCard = d;
    lastSignature = sig;
    lastUnavailable = false;
    card.hidden = false;
    if (nameEl) nameEl.textContent = displayNameOf(d);
    if (badgeEl) {
      // Badge Diamant rendu depuis badge="diamant" uniquement ; un compte
      // sans badge diamant affiche sa fiche sans badge.
      var isDiamond = d && d.badge === 'diamant';
      badgeEl.hidden = !isDiamond;
      if (isDiamond && badgeLabel) badgeLabel.textContent = t('Créateur — Diamant', 'Creator — Diamond');
    }
    renderHandle(d);
    renderEmail(d);
    if (codeEl) codeEl.textContent = d.code;
    if (copyBtn) copyBtn.disabled = false;
    if (profileLink) profileLink.setAttribute('href', PROFILE_URL);
    renderApps(d.apps);
    ensureCardFooter();
  }

  function showCardUnavailable(force) {
    if (!card) return;
    // Déjà indisponible : pas de re-rendu (évite les clignotements sur
    // les relectures périodiques en échec) — sauf re-rendu forcé
    // (changement de langue).
    if (!force && lastUnavailable && !lastCard) return;
    lastCard = null;
    lastSignature = null;
    lastUnavailable = true;
    card.hidden = false;
    if (nameEl) nameEl.textContent = t('Client', 'Client');
    if (badgeEl) badgeEl.hidden = true;
    renderHandle(null);
    renderEmail(null);
    if (codeEl) codeEl.textContent = t('Indisponible pour le moment', 'Unavailable right now');
    if (copyBtn) copyBtn.disabled = true;
    renderAppsUnavailable();
    ensureCardFooter();
  }

  function hideCard() {
    if (!card) return;
    card.hidden = true;
    lastCard = null;
    lastSignature = null;
    lastUnavailable = false;
  }

  // Relit le serveur et ne re-rend que si la fiche a changé.
  function refreshCard() {
    if (fetching) return; // une lecture est déjà en cours.
    if (!loggedIn()) { hideCard(); return; }
    var token = loginToken();
    if (!token) { hideCard(); return; }
    fetching = true;
    fetch(serverBase() + CARD_ENDPOINT, { headers: { 'X-Login-Session': token } })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (d) {
        if (d && typeof d.code === 'string' && CODE_RE.test(d.code)) {
          var sig = cardSignature(d);
          if (sig !== lastSignature || !lastCard) showCard(d, sig);
          // Sinon : inchangé, pas de re-rendu.
        } else showCardUnavailable();
      })
      .catch(function () { showCardUnavailable(); })
      .then(function () { fetching = false; });
  }

  function copyCardCode() {
    var code = codeEl ? codeEl.textContent.trim() : '';
    if (!code || !CODE_RE.test(code)) {
      toast(t('Aucun code à copier pour le moment.', 'No code to copy right now.'));
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(function () {
        toast(t('Code copié : ', 'Code copied: ') + code);
      }, function () {
        toast(t('Copie impossible dans ce navigateur — sélectionnez le code à la main.', 'Copy failed in this browser — select the code manually.'));
      });
    } else {
      toast(t('Copie automatique indisponible — sélectionnez le code à la main.', 'Automatic copy unavailable — select the code manually.'));
    }
  }

  function rerenderForLanguage() {
    if (lastCard) showCard(lastCard, lastSignature);
    else if (lastUnavailable) showCardUnavailable(true);
  }

  /* --- Initialisation --- */
  function init() {
    card = document.getElementById('bu-creator');
    nameEl = document.getElementById('bu-creator-name');
    badgeEl = document.getElementById('bu-creator-badge');
    badgeLabel = document.getElementById('bu-creator-badge-label');
    handleEl = document.getElementById('bu-creator-handle');
    emailEl = document.getElementById('bu-creator-email');
    codeEl = document.getElementById('bu-creator-code');
    copyBtn = document.getElementById('bu-creator-copy');
    profileLink = document.getElementById('bu-creator-profile');
    appsEl = document.getElementById('bu-creator-apps');
    if (copyBtn) copyBtn.addEventListener('click', copyCardCode);
    // Changement de langue FR/EN : réafficher la dernière fiche.
    var langBtn = document.getElementById('bu-lang-toggle');
    if (langBtn) langBtn.addEventListener('click', function () {
      setTimeout(rerenderForLanguage, 0);
    });
    refreshCard();
    document.addEventListener('fame-pin:login', refreshCard);
    document.addEventListener('fame-pin:logout', hideCard);
    // Retour de visibilité de l'onglet : relire le serveur.
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && loggedIn() && card && !card.hidden) refreshCard();
    });
    // Changement de forfait (ou autre) signalé par un parcours :
    // relire le serveur (re-rendu seulement si changement).
    document.addEventListener('fame-client-card:refresh', refreshCard);
    // Relecture périodique tant que la section est visible.
    setInterval(function () {
      if (loggedIn() && card && !card.hidden && !document.hidden) refreshCard();
    }, REFRESH_MS);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
