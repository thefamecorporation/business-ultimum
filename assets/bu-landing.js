/* bu-landing.js — Accueil neutre Business Ultimum (2026-12-08, Safe Browsing).
 * FR/EN (motif data-fr/data-en) sur l'accueil ; le bouton « Se connecter »
 * injecte le formulaire (assets/bu-login-form.js) puis ouvre la boite de
 * connexion obligatoire via la gate (window.BuGate.openLogin). Aucun champ
 * d'identifiant n'existe dans le HTML servi avant ce clic.
 * Si une session avait deja ete ouverte ici (bu-had-session), le bouton
 * devient « Se reconnecter ».
 */
(function () {
  "use strict";
  var LS_LANG = "bu-lang";
  var LS_HAD_SESSION = "bu-had-session";
  function lsGet(k) { try { return window.localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function currentLang() {
    var saved = lsGet(LS_LANG);
    if (saved === "fr" || saved === "en") return saved;
    return (document.documentElement.lang || "fr").slice(0, 2) === "en" ? "en" : "fr";
  }
  function applyLang(lang) {
    document.documentElement.lang = lang;
    var nodes = document.querySelectorAll("#bu-landing [data-fr]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var txt = el.getAttribute(lang === "en" ? "data-en" : "data-fr");
      if (txt !== null) el.textContent = txt;
    }
    var tog = document.getElementById("bu-lang-toggle");
    if (tog) {
      tog.textContent = lang === "fr" ? "EN" : "FR";
      tog.setAttribute("aria-label", lang === "fr" ? "Switch to English" : "Passer en français");
    }
  }
  function init() {
    var landing = document.getElementById("bu-landing");
    if (!landing) return;
    var signin = document.getElementById("bu-landing-signin");
    if (signin && lsGet(LS_HAD_SESSION) === "1") {
      signin.setAttribute("data-fr", "Se reconnecter");
      signin.setAttribute("data-en", "Reconnect");
    }
    applyLang(currentLang());
    var tog = document.getElementById("bu-lang-toggle");
    if (tog) tog.addEventListener("click", function () {
      var next = currentLang() === "fr" ? "en" : "fr";
      lsSet(LS_LANG, next);
      applyLang(next);
    });
    if (signin) signin.addEventListener("click", function () {
      var status = document.getElementById("bu-landing-status");
      if (window.BuGate && window.BuGate.openLogin) {
        if (status) status.textContent = "";
        window.BuGate.openLogin();
      } else {
        if (status) status.textContent = currentLang() === "en"
          ? "Sign-in is momentarily unavailable — please reload the page."
          : "La connexion est momentanément indisponible — rechargez la page.";
      }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
