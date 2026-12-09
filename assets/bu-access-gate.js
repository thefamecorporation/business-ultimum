/* bu-access-gate.js — Acces Business Ultimum reserve aux comptes inscrits (Steve, 2026-12-07).
 * Boîte COMPACTE style Zeta (2026-12-07) : fond noir, bordure fine couleur
 * accent Business Ultimum, coins coupés en biseau, 340 px max, connexion
 * en haut (courriel, mot de passe, double PIN, « Se connecter »), inscription
 * repliée en dessous, pied en petits liens texte. Logique d'accès inchangée.
 * Adapte omega-access-gate-v1.1.js (OMEGA AI, commits 9a6f619 / ad6b4d6 / befd45d)
 * a Business Ultimum ; ne copie pas aveuglement : Business Ultimum n'a pas de
 * chat a verrouiller, c'est toute l'application (tableau de bord, clients,
 * devis et factures, projets, abonnements, OMEGA AI) qui est bloquee tant
 * qu'aucun compte actif n'est VERIFIE COTE SERVEUR.
 *
 * - ACCUEIL NEUTRE (2026-12-08, Google Safe Browsing) : la boite de
 *   connexion ne s'ouvre PLUS automatiquement a l'ouverture de la page.
 *   Le visiteur anonyme voit d'abord l'accueil neutre (assets/bu-landing.js)
 *   avec un bouton « Se connecter » ; le formulaire (assets/bu-login-form.js,
 *   absent du HTML servi) est injecte dans la page seulement a ce clic,
 *   puis la boite s'ouvre (window.BuGate.openLogin). Une session deja active
 *   ouvre toujours l'application normalement, sans boite. Apres 1 h sans
 *   utilisation, retour a l'accueil neutre (bouton « Se reconnecter »).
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
  var pinFormReady = false; // formulaire injecte + FamePin.init appele (une fois)

  /* Accueil neutre (2026-12-08) : montre l'accueil, cache l'application
     (#main reste masque : body.bu-locked + #main{display:none} dans
     index.html) et cache la boite de connexion. */
  function showLanding() {
    locked = true;
    hideOverlay();
    document.body.classList.add("bu-locked");
    document.body.classList.remove("bu-unlocked");
    var l = $("bu-landing");
    if (l) l.hidden = false;
  }
  function hideLanding() {
    var l = $("bu-landing");
    if (l) l.hidden = true;
  }

  /* Injecte le formulaire de connexion (absent du HTML servi) puis
     initialise FamePin dessus, une seule fois. bu-boot.js a deja appele
     FamePin.init au chargement, mais la section etait absente : l'appel
     etait sans effet et doit etre rejoue ici. */
  function ensurePinForm() {
    if (pinFormReady) return !!$("fame-pin");
    if (window.BuLoginForm && window.BuLoginForm.inject) { try { window.BuLoginForm.inject(); } catch (e) {} }
    if (!$("fame-pin")) return false;
    var pin = pinApi();
    if (pin && pin.init) { try { pin.init({ app: APP }); } catch (e) {} }
    pinFormReady = true;
    wireLoginExtras();
    return true;
  }

  /* Phase 0.1 (2026-12-08) — sondage PIN allege : plus de minuteur fixe
     a 60 s vers le Worker (GET /api/pin/status). Onglet visible : la
     verification serveur part sur activite seulement (au plus 1x / 5 min).
     Onglet masque : 1 verification / 5 min. Trafic Worker divise par 5.
     Le battement du verrou local (localStorage, 0 requete Worker) garde
     son rythme : il ne depend pas du sondage. */
  var VERIFY_IDLE_MS = 5 * 60 * 1000;       // 5 min : onglet inactif
  var VERIFY_ACTIVE_MIN_MS = 5 * 60 * 1000; // 5 min : delai minimal entre 2 verifications sur activite
  var lastServerVerifyAt = 0;               // horodatage de la derniere verification serveur

  function periodicServerCheck() {
    if (!verifiedOnce) return;
    if (locked && (reconnectMode || alreadyConnectedMode)) return; // boite manuelle : on attend le clic
    if (!locked && sessionKeptExpired()) { autoLogoutExpired(); return; }
    if (window.FameTrustedDevice) FameTrustedDevice.maybeRefresh(); // appareil de confiance : rafraîchissement anticipé (404 tant que le backend ne l'offre pas)
    lastServerVerifyAt = Date.now();
    verify(false);
  }

  function serverCheckOnActivity() {
    if (document.hidden || !verifiedOnce) return;
    var now = Date.now();
    if (now - lastServerVerifyAt < VERIFY_ACTIVE_MIN_MS) return;
    periodicServerCheck();
  }
  /* Boîte COMPACTE style Zeta (Steve, 2026-12-07) : fond noir, bordure fine
     couleur accent Business Ultimum (#0B6B4F), coins coupés en biseau,
     340 px max, connexion en haut, inscription repliée en dessous, petits
     liens texte en pied. Aucun changement de logique d'accès : les textes
     longs sont raccourcis, les messages de statut détaillés restent. */
  var STR = {
    fr: {
      title: "BUSINESS ULTIMUM",
      lede: "Connexion requise",
      notLoggedIn: "Vous n'êtes pas connecté. Connectez-vous ou créez un compte ci-dessous.",
      sessionInvalid: "Votre session n'est plus valable côté serveur. Reconnectez-vous.",
      serverDown: "Vérification impossible : le serveur ne répond pas. Accès bloqué — réessayez dans un instant, aucune connexion n'est accordée sans vérification.",
      closeBlocked: "Connexion requise : Business Ultimum est réservé aux comptes inscrits et actifs.",
      close: "Fermer", retry: "Se reconnecter",
      reconnectTitle: "BUSINESS ULTIMUM",
      reconnectLede: "Session expirée — Reconnectez-vous",
      sessionExpired: "Votre session a été fermée après 1 heure sans utilisation (ou n'est plus valable côté serveur). Cliquez sur « Se reconnecter ».",
      reconnect: "Se reconnecter",
      alreadyConnectedTitle: "BUSINESS ULTIMUM",
      alreadyConnectedLede: "Compte déjà connecté",
      alreadyConnected: "Ce compte est déjà connecté sur cette application. Fermez l'autre onglet de ce navigateur, puis cliquez sur « Se reconnecter ».",
      forgotPassword: "Mot de passe oublié ? Seul l'administrateur (Steve) peut réinitialiser un mot de passe. Contactez-le par votre canal habituel.",
      forgotPin: "PIN oubliés ? Seul l'administrateur (Steve) peut réinitialiser les PIN. Contactez-le par votre canal habituel : il réinitialisera vos PIN, puis vous pourrez en définir de nouveaux après connexion.",
      createToggleShow: "Créer un compte",
      createToggleHide: "Masquer l'inscription",
      showPassword: "Afficher le mot de passe",
      hidePassword: "Masquer le mot de passe"
    },
    en: {
      title: "BUSINESS ULTIMUM",
      lede: "Login required",
      notLoggedIn: "You are not signed in. Sign in or create an account below.",
      sessionInvalid: "Your session is no longer valid on the server. Please sign in again.",
      serverDown: "Verification impossible: the server is not answering. Access blocked — try again in a moment; no access is granted without verification.",
      closeBlocked: "Sign-in required: Business Ultimum is for registered, active accounts only.",
      close: "Close", retry: "Reconnect",
      reconnectTitle: "BUSINESS ULTIMUM",
      reconnectLede: "Session expired — Reconnect",
      sessionExpired: "Your session was closed after 1 hour without use (or is no longer valid on the server). Click “Reconnect”.",
      reconnect: "Reconnect",
      alreadyConnectedTitle: "BUSINESS ULTIMUM",
      alreadyConnectedLede: "Account already signed in",
      alreadyConnected: "This account is already signed in on this application. Close the other tab in this browser, then click “Reconnect”.",
      forgotPassword: "Forgot your password? Only the administrator (Steve) can reset a password. Contact him through your usual channel.",
      forgotPin: "Forgot your PINs? Only the administrator (Steve) can reset PINs. Contact him through your usual channel: he will reset your PINs, then you can set new ones after signing in.",
      createToggleShow: "Create an account",
      createToggleHide: "Hide sign-up",
      showPassword: "Show password",
      hidePassword: "Hide password"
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

  /* Style Zeta compact (Steve, 2026-12-07) : fond noir, bordure fine
     couleur accent Business Ultimum (#0B6B4F, éclaircie en #3CB179 pour
     le texte sur noir), coins coupés en biseau (clip-path, pas de
     border-radius), modale 340 px max. Tout est scopé à l'overlay : la
     section #fame-pin garde son style clair quand elle est affichée
     dans la page (compte déverrouillé). */
  var BU_ACCENT = "#0B6B4F";
  var BU_ACCENT_BRIGHT = "#3CB179";
  var CHAMFER = "polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px)";
  var CHAMFER_SM = "polygon(6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px)";
  function injectStyle() {
    if ($("bu-access-gate-style")) return;
    var s = document.createElement("style");
    s.id = "bu-access-gate-style";
    s.textContent =
      "#bu-access-gate-overlay{position:fixed;inset:0;background:rgba(0,0,0,.88);z-index:9995;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;overflow-y:auto}" +
      "#bu-access-gate-overlay[hidden]{display:none!important}" +
      "#bu-access-gate-overlay .bu-gate-modal{background:#000;color:#fff;border:1px solid " + BU_ACCENT + ";max-width:340px;width:100%;padding:16px 18px;box-sizing:border-box;font-family:Georgia,'Times New Roman',Times,serif;clip-path:" + CHAMFER + "}" +
      "#bu-access-gate-overlay .bu-gate-brand{display:flex;align-items:center;justify-content:center;gap:8px}" +
      "#bu-access-gate-overlay .bu-gate-brand svg{width:26px;height:32px;flex:none}" +
      "#bu-access-gate-overlay .bu-gate-brand-name{color:" + BU_ACCENT_BRIGHT + ";font-weight:700;font-size:1.05rem}" +
      "#bu-access-gate-overlay .bu-gate-modal h3{margin:10px 0 2px;font-size:1.2rem;letter-spacing:.08em;text-transform:uppercase;text-align:center}" +
      "#bu-access-gate-overlay .bu-gate-lede{color:" + BU_ACCENT_BRIGHT + ";font-size:.92rem;margin:0 0 10px;text-align:center}" +
      "#bu-access-gate-overlay .bu-gate-status{color:#ffd700;font-size:.85rem;margin:0 0 10px;min-height:1.2em;text-align:center}" +
      "#bu-access-gate-overlay .bu-gate-status.error{color:#ff8a80}" +
      "#bu-access-gate-overlay #fame-pin{display:block!important;position:static!important;margin:0!important;max-width:none!important;width:100%!important;background:transparent!important;border:none!important;padding:0!important;color:#fff}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-title{display:none}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-panel{margin:0!important;padding:0!important;border-top:none!important}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-label{color:#cfcfcf;font-size:.82rem;margin-bottom:4px}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-field{margin-bottom:10px}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-field>svg{color:" + BU_ACCENT_BRIGHT + "}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-input{max-width:none!important;background:#0d0d0d!important;color:#fff!important;border:1px solid #3a3a3a!important;border-radius:0!important;clip-path:" + CHAMFER_SM + "}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-input::placeholder{color:#777}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-input:focus{border-color:" + BU_ACCENT + "!important;outline:none}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-eye{color:#999}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-stay{color:#cfcfcf}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-sep{border-top:1px solid #2a2a2a}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-btn{border:1px solid #3a3a3a!important;background:#111!important;color:#fff!important;border-radius:0!important;clip-path:" + CHAMFER_SM + "}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-btn-primary{background:" + BU_ACCENT + "!important;border-color:" + BU_ACCENT + "!important;color:#fff!important;width:100%;padding:12px 16px!important;font-size:1rem}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-create-toggle{width:100%;margin-top:12px}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-note{color:#999;font-size:.82rem}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-status{color:#e8e8e8;font-size:.85rem}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-status.error{color:#ff8a80}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-server-note{border:1px solid #B3372C!important;background:transparent!important;color:#ffb3ab;border-radius:0!important;clip-path:" + CHAMFER_SM + "}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-box{background:#0d0d0d!important;color:#fff!important;border:1px solid #3a3a3a!important;border-radius:0!important}" +
      "#bu-access-gate-overlay #fame-pin .fame-pin-key{background:#111!important;color:#fff!important;border:1px solid #3a3a3a!important;border-radius:0!important}" +
      "#bu-access-gate-overlay .bu-gate-footer{display:flex;flex-wrap:wrap;gap:2px 10px;justify-content:center;margin-top:12px}" +
      "#bu-access-gate-overlay .bu-gate-link{background:none;border:none;color:#9a9a9a;font:inherit;font-size:.8rem;cursor:pointer;padding:2px 0}" +
      "#bu-access-gate-overlay .bu-gate-link:hover{color:#fff;text-decoration:underline}" +
      "#bu-access-gate-overlay .bu-gate-secure{text-align:center;color:#666;font-size:.72rem;margin:10px 0 0}" +
      /* La boite flottante de verification des 2 PIN (fame-pin.js) fait
         partie du parcours de connexion : elle doit passer AU-DESSUS de
         la boite de connexion, jamais dessous — et garder le même style. */
      "#fame-pin-modal-overlay{z-index:9996!important;background:rgba(0,0,0,.8)}" +
      "#fame-pin-modal-overlay .fame-pin-modal{background:#000;color:#fff;border:1px solid " + BU_ACCENT + ";border-radius:0;max-width:340px;clip-path:" + CHAMFER + "}" +
      "#fame-pin-modal-overlay .fame-pin-modal .fame-pin-note{color:#999}" +
      "#fame-pin-modal-overlay .fame-pin-modal .fame-pin-box{background:#0d0d0d;color:#fff;border:1px solid #3a3a3a;border-radius:0}" +
      "#fame-pin-modal-overlay .fame-pin-modal .fame-pin-key{background:#111;color:#fff;border:1px solid #3a3a3a;border-radius:0}" +
      "#fame-pin-modal-overlay .fame-pin-modal .fame-pin-btn{background:#111;color:#fff;border:1px solid #3a3a3a;border-radius:0;clip-path:" + CHAMFER_SM + "}" +
      "#fame-pin-modal-overlay .fame-pin-modal .fame-pin-btn-primary{background:" + BU_ACCENT + ";border-color:" + BU_ACCENT + "}" +
      "#fame-pin-modal-overlay .fame-pin-modal .fame-pin-status{color:#e8e8e8}" +
      "#fame-pin-modal-overlay .fame-pin-modal .fame-pin-status.error{color:#ff8a80}" +
      "#fame-pin-modal-open{background:#000!important;color:#fff!important;border:1px solid " + BU_ACCENT + "!important;border-radius:0!important}" +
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
      '<div class="bu-gate-brand"><svg viewBox="0 0 32 40" aria-hidden="true"><path d="M16 1 L29 6 V20 C29 30 23 36 16 39 C9 36 3 30 3 20 V6 Z" fill="none" stroke="' + BU_ACCENT_BRIGHT + '" stroke-width="2"/><path d="M11 12 H21 V16 H15.5 V19 H20 V23 H15.5 V29 H11 Z" fill="' + BU_ACCENT_BRIGHT + '"/></svg><span class="bu-gate-brand-name">Fame Software</span></div>' +
      '<h3 id="bu-gate-title"></h3><p class="bu-gate-lede"></p>' +
      '<p class="bu-gate-status" id="bu-gate-status" role="status" aria-live="polite"></p>' +
      '<div id="bu-gate-pin-slot"></div>' +
      '<div class="bu-gate-footer">' +
      '<button type="button" class="bu-gate-link" id="bu-gate-forgot-password">Mot de passe oublié</button>' +
      '<span aria-hidden="true">•</span>' +
      '<button type="button" class="bu-gate-link" id="bu-gate-forgot-pin">PIN oublié</button>' +
      '<span aria-hidden="true">•</span>' +
      '<button type="button" class="bu-gate-link" id="bu-gate-retry"></button>' +
      '<span aria-hidden="true">•</span>' +
      '<button type="button" class="bu-gate-link" id="bu-gate-close"></button>' +
      '</div>' +
      '<p class="bu-gate-secure">Encrypted Session • Quantum TLS 1.4 • Do not share your access credentials</p>' +
      "</div>";
    document.body.appendChild(overlay);
    overlay.querySelector("#bu-gate-retry").addEventListener("click", function () { verify(true); });
    overlay.querySelector("#bu-gate-close").addEventListener("click", function () {
      if (locked) { setStatus(t("closeBlocked"), true); setTimeout(function () { if (locked) openLogin(); }, 600); }
      else hideOverlay();
    });
    /* « Mot de passe oublié » / « PIN oublié » : aucune réinitialisation
       en libre-service n'existe côté serveur — seul l'administrateur
       (Steve) peut réinitialiser, comme pour les PIN (fame-pin.js). On
       l'explique, on n'invente pas de parcours. */
    overlay.querySelector("#bu-gate-forgot-password").addEventListener("click", function () { setStatus(t("forgotPassword"), true); });
    overlay.querySelector("#bu-gate-forgot-pin").addEventListener("click", function () { setStatus(t("forgotPin"), true); });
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
    /* Le titre est toujours le nom de l'application en capitales ; seul
       le sous-titre court change selon le mode. */
    o.querySelector("#bu-gate-title").textContent = t("title");
    if (reconnectMode) o.querySelector(".bu-gate-lede").textContent = t("reconnectLede");
    else if (alreadyConnectedMode) o.querySelector(".bu-gate-lede").textContent = t("alreadyConnectedLede");
    else o.querySelector(".bu-gate-lede").textContent = t("lede");
    o.querySelector("#bu-gate-retry").textContent = t("reconnect");
    o.querySelector("#bu-gate-close").textContent = t("close");
  }

  /* --- Extras de la boîte compacte (aucune logique fame-pin.js touchée) --- */
  function staySignedIn() {
    /* « Rester connecté » coché par défaut = comportement existant :
       connecté pendant l'utilisation, déconnexion auto après 1 h sans
       utilisation. Décoché : la session n'est pas reprise à la prochaine
       ouverture (boîte de connexion simple au lieu de « Session
       expirée »). La règle d'1 h s'applique toujours, jamais contournée ;
       l'appareil de confiance de Steve n'est jamais affecté. */
    var box = $("bu-stay-signed-in");
    return !box || box.checked;
  }
  function wireLoginExtras() {
    var eye = $("fame-pin-show-password"), pw = $("fame-pin-password");
    if (eye && pw && !eye.dataset.buWired) {
      eye.dataset.buWired = "1";
      eye.setAttribute("aria-label", t("showPassword"));
      eye.addEventListener("click", function () {
        var show = pw.type === "password";
        pw.type = show ? "text" : "password";
        eye.setAttribute("aria-label", show ? t("hidePassword") : t("showPassword"));
        eye.setAttribute("aria-pressed", show ? "true" : "false");
        try { pw.focus(); } catch (e) {}
      });
    }
    var tog = $("bu-create-toggle"), panel = $("fame-pin-create-account");
    if (tog && panel && !tog.dataset.buWired) {
      tog.dataset.buWired = "1";
      tog.addEventListener("click", function () {
        panel.hidden = !panel.hidden;
        tog.setAttribute("aria-expanded", String(!panel.hidden));
        tog.textContent = panel.hidden ? t("createToggleShow") : t("createToggleHide");
        if (!panel.hidden) { var em = $("fame-pin-email-new"); if (em) { try { em.focus(); } catch (e) {} } }
      });
    }
    ["bu-login-pin1", "bu-login-pin2"].forEach(function (id) {
      var el = $(id);
      if (!el || el.dataset.buWired) return;
      el.dataset.buWired = "1";
      el.addEventListener("input", function () { el.value = el.value.replace(/\D/g, "").slice(0, 4); });
      el.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") { ev.preventDefault(); var b = $("fame-pin-login-btn"); if (b) b.click(); }
      });
    });
  }
  function tryLoginPins() {
    /* Les deux PIN saisis dans le formulaire de connexion sont vérifiés
       par la logique EXISTANTE (FamePin.verifyPins, groupes v1/v2) : ce
       fichier ne fait que recopier les chiffres puis appeler la fonction.
       Les champs sont effacés aussitôt lus — jamais conservés. Si les
       PIN sont vides ou incomplets, rien ne se passe : le parcours
       existant continue (création des PIN après connexion si aucun PIN,
       vérification séparée sinon). */
    var pin = pinApi();
    if (!pin || !pin.verifyPins || !pin.isLoggedIn || !pin.isLoggedIn()) return;
    var p1 = $("bu-login-pin1"), p2 = $("bu-login-pin2");
    if (!p1 || !p2) return;
    var v1 = (p1.value || "").replace(/\D/g, ""), v2 = (p2.value || "").replace(/\D/g, "");
    p1.value = ""; p2.value = "";
    if (v1.length !== 4 || v2.length !== 4) return;
    var g1 = document.querySelectorAll('[data-fame-pin-group="v1"] input.fame-pin-box');
    var g2 = document.querySelectorAll('[data-fame-pin-group="v2"] input.fame-pin-box');
    if (g1.length !== 4 || g2.length !== 4) return;
    for (var i = 0; i < 4; i++) { g1[i].value = v1.charAt(i); g2[i].value = v2.charAt(i); }
    try { pin.verifyPins(); } catch (e) {}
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
    var email = $("fame-pin-email");
    if (email) setTimeout(function () { try { email.focus(); } catch (e) {} }, 100);
  }
  function hideOverlay() { if (overlay) overlay.hidden = true; }

  function lock(reason) {
    locked = true;
    document.body.classList.add("bu-locked");
    document.body.classList.remove("bu-unlocked");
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
    document.body.classList.add("bu-unlocked");
    hideOverlay();
    hideLanding();
    unmountPinSection();
    markHadSession();
    /* Vie privée (2026-12-08, fame-privacy-lockdown.js v1.0.0) : le compte
       vérifié devient le seul propriétaire visible ; les données
       personnelles d'autrui restent masquées / refusées, même pour le
       compte créateur. */
    try { if (window.FamePrivacyLockdown && window.FamePrivacyLockdown.setCurrentUser) window.FamePrivacyLockdown.setCurrentUser((pinApi() && pinApi().getEmail && pinApi().getEmail()) || ""); } catch (e) {}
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
    try { if (window.FamePrivacyLockdown && window.FamePrivacyLockdown.clearDecryptedCache) window.FamePrivacyLockdown.clearDecryptedCache(); } catch (e) {} // vie privée : aucune donnée déchiffrée ne survit à la déconnexion
    try { if (pin && pin.logout) pin.logout(); } catch (e) {}
    showLanding(); // retour a l'accueil neutre (bouton « Se reconnecter »)
  }

  function verify(openIfLocked) {
    var pin = pinApi();
    if (!pin || !pin.isLoggedIn) return Promise.resolve("pending");
    if (!pin.isLoggedIn()) {
      if (openIfLocked) lock(hadSession() ? "session-expired" : "not-logged-in");
      else showLanding(); // visiteur anonyme : accueil neutre, pas de boite
      return Promise.resolve("need-login");
    }
    var email = (pin.getEmail && pin.getEmail()) || "";
    /* Une seule connexion par compte (garde navigateur) : si un autre
       onglet vivant detient deja la place pour ce compte, on bloque ici,
       sans meme appeler le serveur. */
    if (email && claimHeldByOther(email)) { lock("already-connected"); return Promise.resolve("already-connected"); }
    var headers = (pin.authHeaders && pin.authHeaders()) || {};
    /* Cache client v1.0.0 (fame-cache.js, 8 déc. 2026) : le statut PIN est
       mis en cache 10 min et les appels simultanés sont dédupliqués — le
       gate et FamePin partagent la même vérification au lieu d'en faire
       deux. Les vérifications manuelles (openIfLocked) forcent une
       lecture fraîche ; les vérifications périodiques utilisent le cache.
       Sans fame-cache.js, repli sur l'appel direct (comportement d'avant). */
    var pinStatusPromise = (window.FameCache && FameCache.getPinStatus)
      ? FameCache.getPinStatus(email, headers, openIfLocked)
      : fetch(SERVER + "/api/pin/status?email=" + encodeURIComponent(email), { headers: headers })
          .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, status: r.status, data: d }; }); });
    return pinStatusPromise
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
    } else {
      /* Visiteur non connecte (jamais connecte ou session expiree) :
         accueil neutre, sans boite. La boite n'apparait qu'apres le
         clic sur « Se connecter » (BuGate.openLogin). */
      showLanding();
    }
  }

  function start() {
    var td = trusted(); if (td) td.init({ app: APP }); // appareil de confiance : enregistrement + restauration du miroir de session
    buildOverlay(); applyLabels();
    wireLoginExtras();
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (pinApi() && pinApi().isLoggedIn) {
        clearInterval(timer);
        resumeOrReconnect();
      } else if (tries > 40) { clearInterval(timer); lock("server-down"); }
    }, 500);
    document.addEventListener("fame-pin:login", function () { setTimeout(function () { tryLoginPins(); verify(true); }, 300); });
    document.addEventListener("fame-pin:logout", function () {
      var td = trusted();
      if (td && td.handleLogoutEvent()) { setTimeout(function () { verify(true); }, 400); return; } // appareil de confiance : la déconnexion est annulée, on revérifie
      clearSessionMarkers();
      releaseClaim();
      if (autoLoggedOut) { autoLoggedOut = false; return; } // l'accueil neutre est deja affiche
      setTimeout(function () { showLanding(); }, 400);
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden || !verifiedOnce) return;
      if (locked && (reconnectMode || alreadyConnectedMode)) return; // boite manuelle : on attend le clic
      if (!locked && sessionKeptExpired()) { autoLogoutExpired(); return; }
      if (!locked && !heartbeatClaim()) { lock("already-connected"); return; } // place prise par un autre onglet
      lastServerVerifyAt = Date.now(); verify(false);
    });
        /* Phase 0.1 (2026-12-08) — sondage PIN allege : le minuteur fixe
       a 60 s est remplace. Onglet visible : la verification serveur
       part sur activite seulement (serverCheckOnActivity, au plus
       1x / 5 min). Onglet masque : 1 verification / 5 min. */
    setInterval(function () {
      if (!document.hidden) return; // onglet visible : l'activite pilote la verification
      periodicServerCheck();
    }, VERIFY_IDLE_MS);

    /* Battement du verrou local seul (localStorage, 0 requete Worker) :
       rythme inchange (60 s) — la session unique ne depend pas du sondage. */
    setInterval(function () {
      if (!verifiedOnce) return;
      if (locked && (reconnectMode || alreadyConnectedMode)) return; // boite manuelle : on attend le clic
      if (!locked && !heartbeatClaim()) { lock("already-connected"); return; } // place prise par un autre onglet
    }, 60000);
    /* Utilisation = clic, touche, envoi de formulaire, navigation (clics).
       Chaque activite repousse l'echeance d'1 h ; sans activite, la
       deconnexion automatique se declenche au controle suivant. */
    document.addEventListener("pointerdown", function () { touchActivity(false); serverCheckOnActivity(); });
    document.addEventListener("keydown", function () { touchActivity(false); serverCheckOnActivity(); });
    document.addEventListener("submit", function () { touchActivity(false); serverCheckOnActivity(); }, true);
    /* Tant que l'acces est bloque, aucun formulaire hors de la boite ne
       peut etre envoye (defense en profondeur : le contenu est deja masque
       par body.bu-locked #main). */
    document.addEventListener("submit", function (ev) {
      if (locked && overlay && !overlay.contains(ev.target)) { ev.preventDefault(); ev.stopPropagation(); openLogin(); }
    }, true);
    /* Fermeture de l'onglet : on libere la place « une seule connexion
       par compte » pour que l'autre onglet puisse la reprendre. */
    window.addEventListener("pagehide", function () {
      releaseClaim();
      /* « Rester connecté » décoché : pas de reprise de session à la
         prochaine ouverture (boîte de connexion simple). Jamais appliqué
         sur l'appareil de confiance de Steve. */
      if (!staySignedIn() && !(window.FameTrustedDevice && FameTrustedDevice.isOwnerTrusted())) clearSessionMarkers();
    });
    window.addEventListener("beforeunload", function () { releaseClaim(); });
  }
  /* Ouverture de la connexion depuis l'accueil neutre (clic sur
     « Se connecter ») : injecte le formulaire, initialise FamePin, puis
     ouvre la boite via verify(true). Sans formulaire injectable, la boite
     s'ouvre quand meme avec le message « serveur indisponible ». */
  function openLoginFlow() {
    buildOverlay();
    if (!ensurePinForm()) { lock("server-down"); return; }
    verify(true);
    var email = $("fame-pin-email");
    if (email) setTimeout(function () { try { email.focus(); } catch (e) {} }, 150);
  }
  window.BuGate = { openLogin: openLoginFlow, showLanding: showLanding };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
