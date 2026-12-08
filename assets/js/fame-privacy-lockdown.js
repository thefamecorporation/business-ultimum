/* fame-privacy-lockdown.js — Verrouillage vie privée + chiffrement de bout en bout
 * Business Ultimum, v1.0.0, 2026-12-08 (ordre de Steve).
 *
 * RÈGLE DE PORTÉE — écrite noir sur blanc, appliquée par ce module :
 * - BLOQUÉ : courriel, mot de passe / PIN, téléphone / appareil,
 *   localisation, date de naissance, données clients / entreprise
 *   d'autrui, informations de paiement, export de données personnelles
 *   d'autrui. Aucun accès administrateur ni créateur aux données
 *   personnelles d'autrui, MÊME le compte créateur de Steve (le rôle
 *   « owner » / « creator » / « admin » ne donne AUCUN droit sur les
 *   données personnelles d'un autre utilisateur).
 * - RESTE VISIBLE : nom public / identifiant public, le cas échéant.
 * - RESTE POSSIBLE : chacun voit et modifie SES propres informations
 *   personnelles et SES propres données d'entreprise ; statistiques
 *   agrégées anonymes sans identification.
 *
 * CHIFFREMENT DE BOUT EN BOUT (ordre de Steve, 2026-12-08) — toutes les
 * données compilées des utilisateurs (profils, messages, statistiques,
 * historiques ; ici : clients, devis/factures, projets, données
 * d'entreprise compilées) sont chiffrées avec le chiffrement le plus
 * fort disponible dans le navigateur :
 * - AES-256-GCM (chiffrement authentifié, IV aléatoire 96 bits, AAD =
 *   application + type + empreinte du propriétaire) pour chaque enregistrement.
 * - Échange de clés ECDH P-384 + dérivation HKDF-SHA-256 : la clé AES
 *   de chaque enregistrement est dérivée du secret partagé ECDH ; la clé
 *   privée ECDH est NON EXTRACTABLE (WebCrypto), stockée uniquement
 *   dans IndexedDB sur cet appareil, JAMAIS sur le serveur, jamais dans
 *   localStorage, jamais envoyée sur le réseau. Seule la clé PUBLIQUE
 *   (JWK) peut quitter l'appareil. exportPrivateKey() refuse toujours.
 * - Données au repos chiffrées : les données compilées exportées /
 *   sauvegardées via ce module partent en enveloppe chiffrée
 *   (encryptCompiled / encryptLocalData) ; rien en clair en local via ce
 *   module, rien en clair en transit (enveloppe chiffrée envoyée, TLS en
 *   plus — encryptForTransit).
 *
 * CE QUI EST CHIFFRÉ / CE QUI NE PEUT PAS L'ÊTRE CÔTÉ CLIENT SEUL :
 * - Chiffré par ce module : toute donnée compilée qui passe par
 *   encryptCompiled / encryptLocalData / encryptForTransit (exports,
 *   sauvegardes compilées, envois au serveur), et le journal des
 *   tentatives refusées ne contient jamais de contenu privé.
 * - NE PEUT PAS être chiffré par ce module seul : le magasin local
 *   historique « business-ultimum.v1 », lu en clair par assets/bu-app.js
 *   (qui ne sait pas lire une enveloppe chiffrée). migratePlaintextLocalStore()
 *   chiffre ce magasin et efface le clair, mais ne doit être appelée
 *   qu'après mise à jour de bu-app.js pour lire « .enc » — sinon
 *   l'application ne verrait plus ses propres données. De même, le
 *   serveur ne peut pas appliquer ce verrouillage côté client : les
 *   routes /api/bu/* doivent refuser côté serveur (spec serveur :
 *   ~/workspace/fame-software/vie-privee-7-apps/docs/SPEC-serveur-vie-privee.md,
 *   section Business Ultimum, travail Kit1).
 * - CORRECTIF SAFE BROWSING : ce verrouillage (aucune donnée personnelle
 *   d'autrui affichée, exportée ou envoyée) et ce chiffrement font
 *   partie des correctifs Safe Browsing de Business Ultimum ; ils sont à
 *   mentionner dans la demande de révision Search Console, une fois les
 *   correctifs en ligne et vérifiés.
 *
 * LIMITE HONNÊTE : protection côté client = défense en profondeur,
 * jamais une garantie. Un utilisateur qui ouvre les outils de
 * développement de SON navigateur voit SES propres données déchiffrées
 * (c'est son droit) ; la vraie barrière contre l'accès aux données
 * d'autrui est le serveur (refus + chiffrement côté serveur, Kit1).
 * Ce module ne lit, ne stocke et n'envoie AUCUN mot de passe ni PIN.
 */
(function () {
  "use strict";
  var VERSION = "1.0.0";
  var APP = "business-ultimum";
  var LS_LOG = "fame-privacy-lockdown.log.v1";
  var LS_PUBKEY = "fame-privacy-lockdown.pubkey.v1";
  var IDB_NAME = "fame-privacy-lockdown";
  var IDB_STORE = "keys";
  var MASK_TEXT = "••• masqué •••";
  var LOG_MAX = 200;
  var PLAIN_STORE_KEY = "business-ultimum.v1";
  var BLOCKED = ["courriel", "mot de passe / PIN", "téléphone / appareil",
    "localisation", "date de naissance", "données clients / entreprise d'autrui",
    "informations de paiement", "export de données personnelles d'autrui"];
  var decryptedCache = {}; // clés déchiffrées EN MÉMOIRE seulement, jamais persistées
  var currentOwner = ""; // courriel normalisé du compte connecté, "" = anonyme

  function root() {
    if (typeof window !== "undefined") return window;
    if (typeof globalThis !== "undefined") return globalThis;
    return {};
  }
  var R = root();
  function subtle() {
    try {
      if (R.crypto && R.crypto.subtle) return R.crypto.subtle;
      if (typeof crypto !== "undefined" && crypto.subtle) return crypto.subtle;
    } catch (e) {}
    return null;
  }
  function normOwner(v) { return String(v || "").trim().toLowerCase(); }
  function ownerHash(v) { // empreinte non réversible (FNV-1a), jamais l'identifiant en clair
    var s = normOwner(v), h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
    return ("0000000" + h.toString(16)).slice(-8);
  }
  function lsGet(k) { try { return R.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { R.localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { R.localStorage.removeItem(k); } catch (e) {} }
  function b64(buf) {
    var bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf), s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    if (typeof btoa !== "undefined") return btoa(s);
    return Buffer.from(s, "binary").toString("base64");
  }
  function unb64(s) {
    var bin;
    if (typeof atob !== "undefined") bin = atob(s);
    else bin = Buffer.from(s, "base64").toString("binary");
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function rand(n) {
    var a = new Uint8Array(n);
    if (R.crypto && R.crypto.getRandomValues) R.crypto.getRandomValues(a);
    else for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
    return a;
  }

  /* --- Identité : le compte connecté seulement. Le rôle ne donne rien. --- */
  function currentUserEmail() {
    try {
      if (R.FamePin && R.FamePin.getEmail) return normOwner(R.FamePin.getEmail());
    } catch (e) {}
    try {
      var el = R.document && R.document.getElementById("fame-pin-current-email");
      if (el && el.textContent) return normOwner(el.textContent);
    } catch (e) {}
    return currentOwner;
  }
  function setCurrentUser(email) {
    currentOwner = normOwner(email || currentUserEmail());
    return currentOwner;
  }
  function getRole() {
    try {
      if (R.FamePin && R.FamePin.getRole) return String(R.FamePin.getRole() || "");
    } catch (e) {}
    return "";
  }
  function isOwn(owner) {
    var me = currentUserEmail();
    if (!me) return false; // anonyme : rien n'est « à soi »
    return normOwner(owner) === me;
  }
  function canAccess(owner) {
    // AUCUNE exception créateur / owner / admin : seul le propriétaire voit ses données.
    if (!currentUserEmail()) return false;
    return isOwn(owner);
  }

  /* --- Journal local des tentatives refusées : métadonnées seulement. --- */
  function logAttempt(action, kind, owner) {
    var entry = { ts: new Date().toISOString(), app: APP, action: String(action || ""),
      kind: String(kind || ""), ownerHash: ownerHash(owner), denied: true };
    var log = [];
    try { log = JSON.parse(lsGet(LS_LOG) || "[]"); if (!Array.isArray(log)) log = []; } catch (e) { log = []; }
    log.push(entry);
    if (log.length > LOG_MAX) log = log.slice(-LOG_MAX);
    lsSet(LS_LOG, JSON.stringify(log));
    return entry;
  }
  function getLog() {
    try { var l = JSON.parse(lsGet(LS_LOG) || "[]"); return Array.isArray(l) ? l : []; }
    catch (e) { return []; }
  }
  function clearLog() { lsDel(LS_LOG); }

  /* --- Masquage des champs privés d'autrui. --- */
  function maskElement(el) {
    if (!el || el.dataset.famePrivacyMasked === "1") return false;
    try {
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT") {
        el.value = ""; el.placeholder = MASK_TEXT; el.setAttribute("aria-label", "Donnée personnelle masquée — accès refusé");
      } else {
        el.textContent = MASK_TEXT;
      }
      el.dataset.famePrivacyMasked = "1";
      el.classList.add("fame-privacy-masked");
      el.setAttribute("data-fame-privacy", "masked");
    } catch (e) { return false; }
    return true;
  }
  function scrubContainer(rootEl) {
    var doc = rootEl || R.document;
    if (!doc || !doc.querySelectorAll) return 0;
    var n = 0;
    var els = doc.querySelectorAll("[data-private-owner], [data-fame-private-owner], [data-owner]");
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var owner = el.getAttribute("data-private-owner") || el.getAttribute("data-fame-private-owner") || el.getAttribute("data-owner");
      if (!canAccess(owner)) {
        logAttempt("view", el.getAttribute("data-private-kind") || "personal-field", owner);
        if (maskElement(el)) n++;
      }
    }
    return n;
  }

  /* --- Refus d'export d'autrui. --- */
  function guardExport(owner, kind) {
    if (canAccess(owner)) return { allowed: true };
    logAttempt("export", kind || "export", owner);
    return { allowed: false, reason: "Accès refusé : les données personnelles d'un autre utilisateur ne peuvent pas être exportées, même par le compte créateur." };
  }
  function guardView(owner, kind) {
    if (canAccess(owner)) return { allowed: true };
    logAttempt("view", kind || "view", owner);
    return { allowed: false, reason: "Accès refusé : données personnelles d'un autre utilisateur." };
  }

  /* --- Révocation : efface les copies locales de données personnelles d'autrui. --- */
  function revokeOtherData() {
    var removed = [], kept = [];
    var me = currentUserEmail();
    var stores = [];
    try { if (R.localStorage) stores.push(R.localStorage); } catch (e) {}
    try { if (R.sessionStorage) stores.push(R.sessionStorage); } catch (e) {}
    for (var s = 0; s < stores.length; s++) {
      var keys = [];
      try { for (var i = 0; i < stores[s].length; i++) keys.push(stores[s].key(i)); } catch (e) {}
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        if (!key || key === LS_LOG || key === LS_PUBKEY) continue;
        var val = null;
        try { val = stores[s].getItem(key); } catch (e) {}
        var drop = false;
        if (key.indexOf("@") !== -1) { // clé nominative d'un autre compte
          var m = key.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
          if (m && normOwner(m[0]) !== me) drop = true;
        }
        if (!drop && val) {
          try {
            var obj = JSON.parse(val);
            if (obj && typeof obj === "object" && obj.owner && normOwner(obj.owner) !== me) drop = true;
            if (obj && typeof obj === "object" && obj.email && key.indexOf("business-ultimum") === 0 && normOwner(obj.email) !== me) drop = true;
          } catch (e) {}
        }
        if (drop) { try { stores[s].removeItem(key); removed.push(key); } catch (e) {} }
        else kept.push(key);
      }
    }
    decryptedCache = {};
    return { removed: removed, kept: kept };
  }
  function clearDecryptedCache() { decryptedCache = {}; }

  /* --- Chiffrement de bout en bout : ECDH P-384 + AES-256-GCM. --- */
  function idb() {
    return new Promise(function (resolve) {
      try {
        if (!R.indexedDB) return resolve(null);
        var req = R.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = function () { try { req.result.createObjectStore(IDB_STORE); } catch (e) {} };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
  }
  function idbGet(db, key) {
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(IDB_STORE, "readonly").objectStore(IDB_STORE).get(key);
        tx.onsuccess = function () { resolve(tx.result || null); };
        tx.onerror = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
  }
  function idbPut(db, key, val) {
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(IDB_STORE, "readwrite").objectStore(IDB_STORE).put(val, key);
        tx.onsuccess = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
      } catch (e) { resolve(false); }
    });
  }
  var ephemeralKeyPair = null; // repli session seulement si IndexedDB indisponible
  function ensureKeyPair() {
    var S = subtle();
    if (!S) return Promise.reject(new Error("WebCrypto indisponible : chiffrement impossible dans ce navigateur."));
    return idb().then(function (db) {
      var getStored = db ? idbGet(db, "ecdh-p384") : Promise.resolve(null);
      return getStored.then(function (stored) {
        if (stored && stored.privateKey && stored.publicKey) return stored;
        if (ephemeralKeyPair) return ephemeralKeyPair; // repli sans IndexedDB : réutiliser la paire de la session
        return S.generateKey({ name: "ECDH", namedCurve: "P-384" }, false, ["deriveKey", "deriveBits"])
          .then(function (kp) {
            var pair = { privateKey: kp.privateKey, publicKey: kp.publicKey };
            if (db) return idbPut(db, "ecdh-p384", pair).then(function () { return pair; });
            ephemeralKeyPair = pair; // repli : clé éphémère, perdue à la fermeture
            return pair;
          });
      });
    }).then(function (pair) {
      return S.exportKey("jwk", pair.publicKey).then(function (jwk) {
        lsSet(LS_PUBKEY, JSON.stringify(jwk)); // clé PUBLIQUE seulement
        return { keyPair: pair, publicJwk: jwk };
      });
    });
  }
  function getPublicKeyJwk() {
    try { var j = JSON.parse(lsGet(LS_PUBKEY) || "null"); return j || null; }
    catch (e) { return null; }
  }
  function exportPrivateKey() {
    // La clé privée ne quitte JAMAIS l'appareil : refus systématique.
    logAttempt("export-private-key", "private-key", currentUserEmail());
    return Promise.reject(new Error("Refusé : la clé privée ECDH ne quitte jamais cet appareil."));
  }
  function deriveAesKey(keyPair, peerPublicJwk, type, owner) {
    var S = subtle();
    return S.importKey("jwk", peerPublicJwk, { name: "ECDH", namedCurve: "P-384" }, false, [])
      .then(function (peerKey) {
        return S.deriveBits({ name: "ECDH", public: peerKey }, keyPair.privateKey, 256);
      })
      .then(function (shared) {
        var salt = rand(16);
        var info = new TextEncoder().encode("fame-privacy-lockdown v1|" + APP + "|" + String(type || "") + "|" + ownerHash(owner));
        return S.importKey("raw", shared, "HKDF", false, ["deriveKey"]).then(function (base) {
          return S.deriveKey({ name: "HKDF", hash: "SHA-256", salt: salt, info: info },
            base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])
            .then(function (aes) { return { aes: aes, salt: salt }; });
        });
      });
  }
  function encryptCompiled(owner, data, type) {
    if (!canAccess(owner)) {
      logAttempt("encrypt", type || "compiled", owner);
      return Promise.reject(new Error("Refusé : chiffrement de données d'un autre utilisateur impossible."));
    }
    var S = subtle();
    if (!S) return Promise.reject(new Error("WebCrypto indisponible."));
    var plain = new TextEncoder().encode(JSON.stringify(data));
    var iv = rand(12);
    var aad = new TextEncoder().encode("fame-privacy-lockdown|" + APP + "|" + String(type || "compiled") + "|" + ownerHash(owner));
    return ensureKeyPair().then(function (kp) {
      return deriveAesKey(kp.keyPair, kp.publicJwk, type, owner).then(function (d) {
        return S.encrypt({ name: "AES-GCM", iv: iv, additionalData: aad }, d.aes, plain).then(function (ct) {
          return { v: 1, app: APP, type: String(type || "compiled"), ownerHash: ownerHash(owner),
            alg: "AES-256-GCM", kdf: "ECDH-P384+HKDF-SHA-256",
            iv: b64(iv), salt: b64(d.salt), ct: b64(ct), createdAt: new Date().toISOString() };
        });
      });
    });
  }
  function decryptCompiled(envelope, owner) {
    if (!envelope || envelope.alg !== "AES-256-GCM" || !canAccess(owner) || envelope.ownerHash !== ownerHash(owner)) {
      logAttempt("decrypt", (envelope && envelope.type) || "compiled", owner);
      return Promise.reject(new Error("Refusé : déchiffrement impossible (propriétaire différent ou enveloppe invalide)."));
    }
    var S = subtle();
    if (!S) return Promise.reject(new Error("WebCrypto indisponible."));
    var iv = unb64(envelope.iv), ct = unb64(envelope.ct);
    var aad = new TextEncoder().encode("fame-privacy-lockdown|" + APP + "|" + String(envelope.type || "compiled") + "|" + envelope.ownerHash);
    return ensureKeyPair().then(function (kp) {
      // La dérivation utilise le sel stocké dans l'enveloppe : on le rejoue via HKDF.
      return S.importKey("jwk", kp.publicJwk, { name: "ECDH", namedCurve: "P-384" }, false, [])
        .then(function (peerKey) { return S.deriveBits({ name: "ECDH", public: peerKey }, kp.keyPair.privateKey, 256); })
        .then(function (shared) {
          var info = new TextEncoder().encode("fame-privacy-lockdown v1|" + APP + "|" + String(envelope.type || "compiled") + "|" + envelope.ownerHash);
          return S.importKey("raw", shared, "HKDF", false, ["deriveKey"]).then(function (base) {
            return S.deriveKey({ name: "HKDF", hash: "SHA-256", salt: unb64(envelope.salt), info: info },
              base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
          });
        })
        .then(function (aes) { return S.decrypt({ name: "AES-GCM", iv: iv, additionalData: aad }, aes, ct); })
        .then(function (pt) { return JSON.parse(new TextDecoder().decode(pt)); });
    });
  }
  function encryptForTransit(owner, data, type) { return encryptCompiled(owner, data, type); } // enveloppe chiffrée à envoyer, jamais le clair
  function encryptLocalData(owner, storeKey, data, type) {
    return encryptCompiled(owner, data, type || "local-store").then(function (env) {
      lsSet(storeKey + ".enc", JSON.stringify(env));
      return env;
    });
  }
  function migratePlaintextLocalStore(owner) {
    // Chiffre le magasin historique en clair puis efface le clair.
    // N'appeler qu'après mise à jour de bu-app.js pour lire « .enc »
    // (sinon l'application ne verrait plus ses propres données).
    if (!canAccess(owner)) return Promise.reject(new Error("Refusé : migration des données d'un autre utilisateur impossible."));
    var raw = lsGet(PLAIN_STORE_KEY);
    if (!raw) return Promise.resolve({ migrated: false, reason: "no-plaintext-store" });
    var data;
    try { data = JSON.parse(raw); } catch (e) { return Promise.reject(new Error("Magasin en clair illisible : migration refusée, clair conservé.")); }
    return encryptLocalData(owner, PLAIN_STORE_KEY, data, "local-store").then(function (env) {
      lsDel(PLAIN_STORE_KEY);
      return { migrated: true, envelope: env };
    });
  }
  function wipePlaintextCopies(owner) {
    if (!canAccess(owner)) return { wiped: [], reason: "not-owner" };
    var wiped = [];
    if (lsGet(PLAIN_STORE_KEY + ".enc")) { lsDel(PLAIN_STORE_KEY); wiped.push(PLAIN_STORE_KEY); }
    return { wiped: wiped };
  }

  /* --- Branchement : masquage en continu + boutons d'export gardés. --- */
  function hookExportButtons() {
    var doc = R.document;
    if (!doc || !doc.addEventListener) return;
    doc.addEventListener("click", function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest("[data-fame-export]") : null;
      if (!t) return;
      var owner = t.getAttribute("data-export-owner") || currentUserEmail();
      var g = guardExport(owner, t.getAttribute("data-export-kind") || "export");
      if (!g.allowed) { ev.preventDefault(); ev.stopPropagation(); try { alert(g.reason); } catch (e) {} }
    }, true);
  }
  function init() {
    setCurrentUser();
    scrubContainer();
    hookExportButtons();
    try {
      if (R.document && R.MutationObserver) {
        var obs = new R.MutationObserver(function () { scrubContainer(); });
        obs.observe(R.document.documentElement || R.document.body, { childList: true, subtree: true });
      }
    } catch (e) {}
    try {
      if (R.document) R.document.addEventListener("fame-pin:login", function () { setCurrentUser(); scrubContainer(); });
      if (R.document) R.document.addEventListener("fame-pin:logout", function () { clearDecryptedCache(); setCurrentUser(""); });
    } catch (e) {}
    return api;
  }

  var api = {
    VERSION: VERSION, APP: APP, SCOPE_BLOCKED: BLOCKED,
    setCurrentUser: setCurrentUser, currentUserEmail: currentUserEmail,
    getRole: getRole, isOwn: isOwn, canAccess: canAccess,
    maskElement: maskElement, scrubContainer: scrubContainer,
    guardExport: guardExport, guardView: guardView,
    logAttempt: logAttempt, getLog: getLog, clearLog: clearLog,
    revokeOtherData: revokeOtherData, clearDecryptedCache: clearDecryptedCache,
    ensureKeyPair: ensureKeyPair, getPublicKeyJwk: getPublicKeyJwk,
    exportPrivateKey: exportPrivateKey,
    encryptCompiled: encryptCompiled, decryptCompiled: decryptCompiled,
    encryptForTransit: encryptForTransit, encryptLocalData: encryptLocalData,
    migratePlaintextLocalStore: migratePlaintextLocalStore,
    wipePlaintextCopies: wipePlaintextCopies,
    ownerHash: ownerHash, MASK_TEXT: MASK_TEXT, init: init
  };
  R.FamePrivacyLockdown = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (R.document) {
    if (R.document.readyState === "loading") R.document.addEventListener("DOMContentLoaded", init);
    else init();
  }
})();
