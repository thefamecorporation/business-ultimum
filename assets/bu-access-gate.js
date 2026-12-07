/* bu-access-gate.js — Acces Business Ultimum reserve aux comptes inscrits (Steve, 2026-12-07).
 * Adapte omega-access-gate-v1.1.js (OMEGA AI, commits 9a6f619 / ad6b4d6 / befd45d)
 * a Business Ultimum ; ne copie pas aveuglement : Business Ultimum n'a pas de
 * chat a verrouiller, c'est toute l'application (tableau de bord, clients,
 * devis et factures, projets, abonnements, OMEGA AI) qui est bloquee tant
 * qu'aucun compte actif n'est VERIFIE COTE SERVEUR.
 *
 * - La boite de connexion s'ouvre AUTOMATIQUEMENT a l'ouverture de la page
 *   quand l'utilisateur n'est pas connecte / compte non verifie.
 * - Connexion obligatoire SANS SKIP : aucun bouton « Passer », « Skip »,
 *   « Continuer sans connexion » ou « Plus tard », ni aucun contournement.
 *   Fermer la boite la rouvre avec « Connexion requise ».
 * - Creation de compte, connexion et double PIN passent par FamePin
 *   (assets/fame-pin.js), deja en place : ce fichier ne lit, ne stocke et
 *   n'envoie aucun identifiant ni PIN, il ne fait que verifier la session
 *   et verrouiller l'interface. La double verification par PIN reste
 *   disponible dans la boite (creation des 2 PIN apres connexion, et
 *   elevation pour les actions sensibles) ; l'entree dans l'application
 *   exige un compte actif verifie cote serveur.
 * - Session gardee 1 HEURE APRES LE DERNIER TRAVAIL (Steve, 2026-12-07) :
 *   tant qu'il y a utilisation (clic, touche, envoi, navigation), la session
 *   reste active sans limite ; apres 1 heure SANS utilisation, DECONNEXION
 *   AUTOMATIQUE (le jeton FamePin est efface par FamePin.logout()) et la
 *   boite de RECONNEXION MANUELLE reapparait a la prochaine ouverture ou
 *   activite. Aucune reconnexion automatique silencieuse n'est tentee : seul
 *   le clic sur « Se reconnecter » relance la verification. Seul
 *   l'horodatage de derniere activite (jamais un jeton ni un secret) est
 *   garde en localStorage.
 * - Verification serveur : GET /api/pin/status avec X-Login-Session. Si le
 *   serveur ne peut pas verifier, l'acces reste bloque avec un message
 *   clair — aucune connexion n'est accordee sans verification.
 * - LIMITE HONNETE : les jetons FamePin vivent en sessionStorage et les
 *   sessions serveur durent 15 min (voir assets/fame-pin.js : session
 *   15 min, expires_in_seconds 900, aucun endpoint de rafraichissement).
 *   Fermer l'onglet efface le jeton, et le jeton expire 15 min apres la
 *   connexion meme en cas d'utilisation continue : la reconnexion complete
 *   (compte + mot de passe) reste donc necessaire au plus tard 15 min apres
 *   la connexion, tant que le serveur n'offre pas de session d'1 h / de
 *   rafraichissement. La regle « 1 h sans utilisation » est appliquee cote
 *   client par ce fichier, dans la limite de ce que le serveur autorise.
 *   Travail backend restant (Kit1) : session serveur d'1 h ou endpoint de
 *   rafraichissement du jeton, et refus cote serveur des appels /api/bu/*
 *   sans session — ce fichier ne verrouille que l'interface.
 * - UNE SEULE CONNEXION PAR COMPTE ET PAR APPLICATION (Steve, 2026-12-07).
 *   Option choisie cote serveur : REFUSER LA DEUXIEME CONNEXION (plutot
 *   que deconnecter la premiere). C'est la plus sure : elle ne perturbe pas
 *   la session deja active, et un attaquant muni d'identifiants voles ne
 *   peut pas ejecter l'utilisateur legitime ; c'est aussi la plus simple a
 *   verifier cote serveur (un SELECT avant INSERT). La deuxieme connexion
 *   est refusee avec « Ce compte est déjà connecté sur cette application ».
 *   LIMITE HONNETE : le serveur NE PEUT PAS encore garantir cette unicite.
 *   Preuves : la table D1 `sessions` (schema local
 *   ~/workspace/fame-software/serveur-assistants-synchronises/schema.sql)
 *   n'a AUCUNE contrainte d'unicite sur account_id (plusieurs lignes de
 *   session par compte sont possibles), AUCUNE colonne `app` (les sessions
 *   ne sont pas rattachees a une application), et la deconnexion FamePin
 *   est locale seulement (logoutLocal efface le jeton en sessionStorage,
 *   aucune revocation serveur). Le serveur n'a donc aujourd'hui aucun
 *   registre de sessions actives par (compte, application). Ce fichier
 *   applique donc une garde PARTIELLE, dans ce navigateur seulement
 *   (localStorage + battement de coeur, voir ci-dessous) : elle bloque une
 *   deuxieme connexion du meme compte dans un autre onglet du MEME
 *   navigateur, mais ne voit ni un autre appareil, ni un autre navigateur.
 *   Travail backend restant (Kit1) : 1) colonne `app` sur sessions (ou
 *   registre KV `active-session:<account_id>:<app>` -> token_hash +
 *   battement) ; 2) sur POST /api/accounts/login, refuser 409
 *   { code: "already_connected" } quand une session non expiree existe
 *   deja pour (compte, app) ; 3) battement de coeur / TTL court pour
 *   liberer la place quelques minutes apres la fermeture d'un onglet ;
 *   4) revocation serveur a la deconnexion (DELETE de la ligne session).
 *   Garde navigateur (defense en profondeur, jamais une garantie) :
 *   localStorage `bu-active-session` = { email, tab, at } ; un onglet ne
 *   debloque que s'il detient la place pour ce compte ; battement toutes
 *   les 60 s, place consideree libre apres 2 min sans battement (onglet
 *   ferme ou plante) ; si la place est prise par un autre onglet vivant,
 *   l'acces est bloque avec « Ce compte est déjà connecté sur cette
 *   application » et seule une reverification manuelle peut reprendre la
 *   place une fois liberee. Si localStorage est indisponible, la garde
 *   est neutralisee (on ne bloque jamais une connexion legitime pour
 *   cela) et seule la verification serveur s'applique.
 */
(function () {
  "use strict";
  var SERVER = "https://fame-server.thastevefame.workers.dev";
  var APP = "business-ultimum";
  /* Appareil de confiance de Steve (owner) — voir assets/fame-trusted-device.js. */
  function trusted() { return window.FameTrustedDevice || null; }
  var SESSION_KEEP_MS = 3600000; // 1 heure apres le dernier travail
  var LS_LAST_ACTIVITY = "bu-last-activity"; // horodatage (ms) — jamais un jeton
  var LS_HAD_SESSION = "bu-had-session"; // "1" si une session a deja ete ouverte ici
  var LS_CLAIM = "bu-active-session"; // {email, tab, at} — garde une seule connexion par compte, ce navigateur seulement
  var CLAIM_TTL_MS = 120000; // 2 min sans battement : la place est consideree libre (onglet ferme ou plante)
  var TAB_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
  var ACTIVITY_THROTTLE_MS = 30000;
  var lastActivityWrite = 0;
  var locked = true, verifiedOnce = false, overlay = null, pinSection = null, pinPlaceholder = null, reconnectMode = false, alreadyConnectedMode = false, autoLoggedOut = false;
  var STR = {
    fr: {
      title: "Connexion requise — Business Ultimum",
      lede: "Business Ultimum est réservé aux comptes inscrits. Connectez-vous ou créez un compte pour utiliser le tableau de bord, vos clients, vos devis et factures, vos projets et OMEGA AI.",
      notLoggedIn: "Vous n'êtes pas connecté. Connectez-vous ou créez un compte ci-dessous.",
      sessionInvalid: "Votre session n'est plus valable côté serveur. Reconnectez-vous.",
      serverDown: "Vérification impossible : le serveur ne répond pas. Accès bloqué — réessayez dans un instant, aucune connexion n'est accordée sans vérification.",
      closeBlocked: "Connexion requise : Business Ultimum est réservé aux comptes inscrits et actifs.",
      close: "Fermer", retry: "Revérifier ma connexion",
      reconnectTitle: "Session expirée — Reconnectez-vous",
      reconnectLede: "Votre session Business Ultimum se ferme automatiquement après 1 heure sans utilisation. Ce délai est dépassé, ou la session n'est plus valable côté serveur : cliquez sur « Se reconnecter » pour reprendre. Aucune reconnexion automatique n'est faite.",
      sessionExpired: "Votre session a été fermée après 1 heure sans utilisation (ou n'est plus valable côté serveur). Cliquez sur « Se reconnecter ».",
      reconnect: "Se reconnecter",
      alreadyConnectedTitle: "Compte déjà connecté — Business Ultimum",
      alreadyConnectedLede: "Un compte ne peut être connecté qu'une seule fois à la fois sur Business Ultimum. Fermez l'autre onglet de ce navigateur, puis cliquez sur « Revérifier ma connexion ». La vérification complète (autre appareil, autre navigateur) doit être faite côté serveur.",
      alreadyConnected: "Ce compte est déjà connecté sur cette application."
    },
    en: {
      title: "Sign-in required — Business Ultimum",
      lede: "Business Ultimum is for registered accounts only. Sign in or create an account to use the dashboard, your clients, quotes and invoices, projects and OMEGA AI.",
      notLoggedIn: "You are not signed in. Sign in or create an account below.",
      sessionInvalid: "Your session is no longer valid on the server. Please sign in again.",
      serverDown: "Verification impossible: the server is not answering. Access blocked — try again in a moment; no access is granted without verification.",
      closeBlocked: "Sign-in required: Business Ultimum is for registered, active accounts only.",
      close: "Close", retry: "Check my sign-in again",
      reconnectTitle: "Session expired — Reconnect",
      reconnectLede: "Your Business Ultimum session closes automatically after 1 hour without use. That time is over, or the session is no longer valid on the server: click “Reconnect” to resume. No automatic reconnection is attempted.",
      sessionExpired: "Your session was closed after 1 hour without use (or is no longer valid on the server). Click “Reconnect”.",
      reconnect: "Reconnect",
      alreadyConnectedTitle: "Account already signed in — Business Ultimum",
      alreadyConnectedLede: "An account can only be signed in once at a time on Business Ultimum. Close the other tab in this browser, then click “Check my sign-in again”. The full check (other device, other browser) must be done on the server.",
      alreadyConnected: "This account is already signed in on this application."
    }
  };
  function lang() { return (document.documentElement.lang || "fr").slice(0, 2) === "en" ? "en" : "fr"; }
  function t(k) { return STR[lang()][k] || STR.fr[k]; }
  function $(id) { return document.getElementById(id); }
  function pinApi() { return window.FamePin || null; }

  /* Session gardee 1 h : on ne stocke que des horodatages / un marqueur,
     jamais un jeton, un mot de passe ou un PIN. */
  function lsGet(k) { try { return window.localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }
  function hadSession() { return lsGet(LS_HAD_SESSION) === "1"; }
  function markHadSession() { lsSet(LS_HAD_SESSION, "1"); }
  function clearSessionMarkers() { lsDel(LS_HAD_SESSION); lsDel(LS_LAST_ACTIVITY); }
  function readLastActivity() { var n = parseInt(lsGet(LS_LAST_ACTIVITY), 10); return isNaN(n) ? 0 : n; }
  function touchActivity(force) {
    if (locked) return;
    var now = Date.now();
    if (!force && now - lastActivityWrite < ACTIVITY_THROTTLE_MS) return;
    lastActivityWrite = now;
    lsSet(LS_LAST_ACTIVITY, String(now));
  }
  function sessionKeptExpired() {
    if (window.FameTrustedDevice && FameTrustedDevice.isOwnerTrusted()) return false; // appareil de confiance de Steve : pas de déconnexion après 1 h
    var last = readLastActivity();
    return last > 0 && (Date.now() - last) > SESSION_KEEP_MS;
  }

  /* Garde « une seule connexion par compte » — CE NAVIGATEUR SEULEMENT
     (defense en profondeur, jamais une garantie : un autre appareil ou
     navigateur n'est pas visible d'ici). Si localStorage est indisponible,
     toutes ces fonctions se neutralisent : on ne bloque jamais une
     connexion legitime pour cela, seule la verification serveur compte. */
  function readClaim() {
    try {
      var raw = window.localStorage.getItem(LS_CLAIM);
      if (!raw) return null;
      var c = JSON.parse(raw);
      if (!c || typeof c.email !== "string" || typeof c.tab !== "string" || typeof c.at !== "number") return null;
      return c;
    } catch (e) { return null; }
  }
  function claimFresh(c) { return !!c && (Date.now() - c.at) < CLAIM_TTL_MS; }
  function claimHeldByOther(email) {
    var c = readClaim();
    return !!c && c.email === email && c.tab !== TAB_ID && claimFresh(c);
  }
  function claimIsOurs() {
    var c = readClaim();
    return !!c && c.tab === TAB_ID && claimFresh(c);
  }
  function claimSlot(email) {
    /* Prend (ou reprend) la place pour ce compte. Retourne false si un
       autre onglet vivant la detient pour le meme compte. */
    if (claimHeldByOther(email)) return false;
    try { window.localStorage.setItem(LS_CLAIM, JSON.stringify({ email: email, tab: TAB_ID, at: Date.now() })); } catch (e) { return true; }
    return true;
  }
  function heartbeatClaim() {
    /* Battement : confirme que cet onglet detient toujours la place, et
       la prolonge. Retourne false si la place a ete prise par un autre
       onglet vivant. Si aucune place n'est lisible (localStorage
       indisponible), on ne bloque pas : fail-open, seule la verification
       serveur compte. */
    var c = readClaim();
    if (!c) return true;
    if (c.tab !== TAB_ID) return false;
    try { window.localStorage.setItem(LS_CLAIM, JSON.stringify({ email: c.email, tab: TAB_ID, at: Date.now() })); } catch (e) { return true; }
    return true;
  }
  function releaseClaim() {
    try {
      var c = readClaim();
      if (c && c.tab === TAB_ID) window.localStorage.removeItem(LS_CLAIM);
    } catch (e) {}
  }

  function injectStyle() {
    if ($("bu-access-gate-style")) return;
    var s = document.createElement("style");
    s.id = "bu-access-gate-style";
    s.textContent =
      "#bu-access-gate-overlay{position:fixed;inset:0;background:rgba(0,0,0,.88);z-index:9995;display:flex;align-items:flex-start;justify-content:center;padding:24px 16px;box-sizing:border-box;overflow-y:auto}" +
      "#bu-access-gate-overlay[hidden]{display:none!important}" +
      "#bu-access-gate-overlay .bu-gate-modal{background:#000;color:#fff;border:1px solid #fff;border-radius:16px;max-width:460px;width:100%;padding:20px;box-sizing:border-box;font-family:Georgia,'Times New Roman',Times,serif}" +
      "#bu-access-gate-overlay .bu-gate-modal h3{margin:0 0 8px;font-size:1.1rem}" +
      "#bu-access-gate-overlay .bu-gate-lede{color:#d8d8d8;font-size:.92rem;margin:0 0 12px}" +
      "#bu-access-gate-overlay .bu-gate-status{color:#ffd700;font-size:.92rem;margin:0 0 12px;min-height:1.2em}" +
      "#bu-access-gate-overlay .bu-gate-status.error{color:#ff8a80}" +
      "#bu-access-gate-overlay #fame-pin{display:block!important;position:static!important;margin:0!important;max-width:none!important;width:100%!important}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-title{display:none}" +
      /* La boite flottante de verification des 2 PIN (fame-pin.js) fait
         partie du parcours de connexion : elle doit passer AU-DESSUS de
         la boite de connexion, jamais dessous. */
      "#fame-pin-modal-overlay{z-index:9996!important}" +
      "body.bu-locked #main{display:none!important}" +
      "body.bu-locked .skip-link{display:none!important}" +
      "body.bu-locked #bu-access-gate-overlay{pointer-events:auto;opacity:1}";
    document.head.appendChild(s);
  }

  function buildOverlay() {
    if (overlay) return overlay;
    injectStyle();
    overlay = document.createElement("div");
    overlay.id = "bu-access-gate-overlay";
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="bu-gate-modal" role="dialog" aria-modal="true" aria-labelledby="bu-gate-title">' +
      '<h3 id="bu-gate-title"></h3><p class="bu-gate-lede"></p>' +
      '<p class="bu-gate-status" id="bu-gate-status" role="status" aria-live="polite"></p>' +
      '<div id="bu-gate-pin-slot"></div>' +
      '<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">' +
      '<button type="button" class="fame-pin-btn fame-pin-btn-primary" id="bu-gate-retry"></button>' +
      '<button type="button" class="fame-pin-btn" id="bu-gate-close"></button>' +
      "</div></div>";
    document.body.appendChild(overlay);
    overlay.querySelector("#bu-gate-retry").addEventListener("click", function () { verify(true); });
    overlay.querySelector("#bu-gate-close").addEventListener("click", function () {
      if (locked) { setStatus(t("closeBlocked"), true); setTimeout(function () { if (locked) openLogin(); }, 600); }
      else hideOverlay();
    });
    overlay.addEventListener("click", function (ev) { if (ev.target === overlay && locked) setStatus(t("closeBlocked"), true); });
    return overlay;
  }

  function setStatus(msg, isError) {
    var el = $("bu-gate-status");
    if (el) { el.textContent = msg || ""; el.className = "bu-gate-status" + (isError ? " error" : ""); }
  }
  function applyLabels(mode) {
    var o = buildOverlay();
    reconnectMode = (mode === "reconnect");
    alreadyConnectedMode = (mode === "already-connected");
    if (reconnectMode) {
      o.querySelector("#bu-gate-title").textContent = t("reconnectTitle");
      o.querySelector(".bu-gate-lede").textContent = t("reconnectLede");
      o.querySelector("#bu-gate-retry").textContent = t("reconnect");
    } else if (alreadyConnectedMode) {
      o.querySelector("#bu-gate-title").textContent = t("alreadyConnectedTitle");
      o.querySelector(".bu-gate-lede").textContent = t("alreadyConnectedLede");
      o.querySelector("#bu-gate-retry").textContent = t("retry");
    } else {
      o.querySelector("#bu-gate-title").textContent = t("title");
      o.querySelector(".bu-gate-lede").textContent = t("lede");
      o.querySelector("#bu-gate-retry").textContent = t("retry");
    }
    o.querySelector("#bu-gate-close").textContent = t("close");
  }

  function mountPinSection() {
    pinSection = $("fame-pin");
    if (!pinSection) return;
    if (!pinPlaceholder) {
      pinPlaceholder = document.createComment("bu-gate: fame-pin placeholder");
      pinSection.parentNode.insertBefore(pinPlaceholder, pinSection);
    }
    var slot = $("bu-gate-pin-slot");
    if (slot && pinSection.parentNode !== slot) slot.appendChild(pinSection);
  }
  function unmountPinSection() {
    if (pinSection && pinPlaceholder && pinPlaceholder.parentNode) pinPlaceholder.parentNode.insertBefore(pinSection, pinPlaceholder);
  }

  function openLogin() {
    buildOverlay(); applyLabels(); mountPinSection();
    overlay.hidden = false;
    var email = $("fame-pin-email-new") || $("fame-pin-email");
    if (email) setTimeout(function () { try { email.focus(); } catch (e) {} }, 100);
  }
  function hideOverlay() { if (overlay) overlay.hidden = true; }

  function lock(reason) {
    locked = true;
    document.body.classList.add("bu-locked");
    buildOverlay();
    if (reason === "session-expired") {
      applyLabels("reconnect"); mountPinSection();
      setStatus(t("sessionExpired"), true);
    } else if (reason === "already-connected") {
      applyLabels("already-connected"); mountPinSection();
      setStatus(t("alreadyConnected"), true);
    } else {
      applyLabels(); mountPinSection();
      setStatus(t(reason === "session-invalid" ? "sessionInvalid" : reason === "server-down" ? "serverDown" : "notLoggedIn"), true);
    }
    overlay.hidden = false;
  }
  function unlock() {
    locked = false;
    document.body.classList.remove("bu-locked");
    hideOverlay();
    unmountPinSection();
    markHadSession();
    touchActivity(true);
    /* Confirmation de la place (course entre deux onglets ouverts en meme
       temps) : si un autre onglet a pris la place entre-temps, on
       reverrouille avec le message « compte deja connecte ». */
    setTimeout(function () {
      if (!locked && !claimIsOurs() && readClaim() !== null) {
        var pin = pinApi();
        var email = (pin && pin.getEmail && pin.getEmail()) || "";
        if (email && claimHeldByOther(email)) lock("already-connected");
      }
    }, 400);
  }

  /* Deconnexion AUTOMATIQUE apres 1 h sans utilisation : le jeton est
     efface (FamePin.logout) et la boite de reconnexion MANUELLE s'affiche.
     Aucune reconnexion automatique n'est tentee ensuite. */
  function autoLogoutExpired() {
    var pin = pinApi();
    autoLoggedOut = true;
    lsDel(LS_LAST_ACTIVITY);
    releaseClaim();
    try { if (pin && pin.logout) pin.logout(); } catch (e) {}
    lock("session-expired");
  }

  function verify(openIfLocked) {
    var pin = pinApi();
    if (!pin || !pin.isLoggedIn) return Promise.resolve("pending");
    if (!pin.isLoggedIn()) { lock(hadSession() ? "session-expired" : "not-logged-in"); return Promise.resolve("need-login"); }
    var email = (pin.getEmail && pin.getEmail()) || "";
    /* Une seule connexion par compte (garde navigateur) : si un autre
       onglet vivant detient deja la place pour ce compte, on bloque ici,
       sans meme appeler le serveur. */
    if (email && claimHeldByOther(email)) { lock("already-connected"); return Promise.resolve("already-connected"); }
    var headers = (pin.authHeaders && pin.authHeaders()) || {};
    return fetch(SERVER + "/api/pin/status?email=" + encodeURIComponent(email), { headers: headers })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, status: r.status, data: d }; }); })
      .then(function (res) {
        verifiedOnce = true;
        if (res.ok && res.data && typeof res.data.role === "string") {
          if (email && !claimSlot(email)) { lock("already-connected"); return "already-connected"; }
          var td = trusted(); if (td) td.noteVerified(email, res.data.role);
          unlock(); return "open";
        }
        if (res.status === 401 || res.status === 404) {
          var td = trusted(); if (td) { td.clearMirror(); td.noteLocked(); }
          /* Session rejetee par le serveur : on efface le jeton local avant
             de verrouiller, sinon la modale n'affiche plus le formulaire
             de connexion (fame-pin.js cache le panneau compte tant qu'un
             jeton est present). Le miroir de l'appareil de confiance est
             deja efface ci-dessus : pas de restauration du jeton. */
          if (pin && pin.isLoggedIn && pin.isLoggedIn() && pin.logout) { try { pin.logout(); } catch (e) {} }
          lock(hadSession() ? "session-expired" : "session-invalid"); return "session-invalid";
        }
        lock("server-down"); return "server-down";
      })
      .catch(function () { verifiedOnce = true; lock("server-down"); return "server-down"; });
  }

  /* Ouverture : reprise sans clic tant que la session est dans l'heure
     qui suit le dernier travail et encore valable cote serveur ; boite de
     reconnexion MANUELLE sinon (session connue mais delai d'1 h depasse
     ou plus valable cote serveur — avec deconnexion automatique du jeton
     quand le delai d'1 h est depasse) ; boite de connexion automatique
     pour un visiteur jamais connecte. En mode reconnexion, AUCUNE
     verification automatique n'est tentee : seul le clic sur
     « Se reconnecter » relance la verification. */
  function resumeOrReconnect() {
    var pin = pinApi();
    if (!pin || !pin.isLoggedIn) return;
    if (pin.isLoggedIn()) {
      if (sessionKeptExpired()) { autoLogoutExpired(); return; }
      verify(true);
    } else if (hadSession()) {
      lock("session-expired");
    } else {
      verify(true);
    }
  }

  function start() {
    var td = trusted(); if (td) td.init({ app: APP }); // appareil de confiance : enregistrement + restauration du miroir de session
    buildOverlay(); applyLabels();
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (pinApi() && pinApi().isLoggedIn) {
        clearInterval(timer);
        resumeOrReconnect();
      } else if (tries > 40) { clearInterval(timer); lock("server-down"); }
    }, 500);
    document.addEventListener("fame-pin:login", function () { setTimeout(function () { verify(true); }, 300); });
    document.addEventListener("fame-pin:logout", function () {
      var td = trusted();
      if (td && td.handleLogoutEvent()) { setTimeout(function () { verify(true); }, 400); return; } // appareil de confiance : la déconnexion est annulée, on revérifie
      clearSessionMarkers();
      releaseClaim();
      if (autoLoggedOut) { autoLoggedOut = false; return; } // la boite de reconnexion est deja affichee
      setTimeout(function () { verify(true); }, 400);
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden || !verifiedOnce) return;
      if (locked && (reconnectMode || alreadyConnectedMode)) return; // boite manuelle : on attend le clic
      if (!locked && sessionKeptExpired()) { autoLogoutExpired(); return; }
      if (!locked && !heartbeatClaim()) { lock("already-connected"); return; } // place prise par un autre onglet
      verify(false);
    });
    setInterval(function () {
      if (!verifiedOnce) return;
      if (locked && (reconnectMode || alreadyConnectedMode)) return; // boite manuelle : on attend le clic
      if (!locked && sessionKeptExpired()) { autoLogoutExpired(); return; }
      if (!locked && !heartbeatClaim()) { lock("already-connected"); return; } // place prise par un autre onglet
      if (window.FameTrustedDevice) FameTrustedDevice.maybeRefresh(); // appareil de confiance : rafraîchissement anticipé (404 tant que le backend ne l'offre pas)
      verify(false);
    }, 60000);
    /* Utilisation = clic, touche, envoi de formulaire, navigation (clics).
       Chaque activite repousse l'echeance d'1 h ; sans activite, la
       deconnexion automatique se declenche au controle suivant. */
    document.addEventListener("pointerdown", function () { touchActivity(false); });
    document.addEventListener("keydown", function () { touchActivity(false); });
    document.addEventListener("submit", function () { touchActivity(false); }, true);
    /* Tant que l'acces est bloque, aucun formulaire hors de la boite ne
       peut etre envoye (defense en profondeur : le contenu est deja masque
       par body.bu-locked #main). */
    document.addEventListener("submit", function (ev) {
      if (locked && overlay && !overlay.contains(ev.target)) { ev.preventDefault(); ev.stopPropagation(); openLogin(); }
    }, true);
    /* Fermeture de l'onglet : on libere la place « une seule connexion
       par compte » pour que l'autre onglet puisse la reprendre. */
    window.addEventListener("pagehide", function () { releaseClaim(); });
    window.addEventListener("beforeunload", function () { releaseClaim(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
