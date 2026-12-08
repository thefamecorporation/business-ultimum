/* bu-login-form.js — Formulaire de connexion Business Ultimum (2026-12-08).
 * Le formulaire complet (#fame-pin : courriel, mot de passe, double PIN,
 * creation de compte, re-verification PIN) vivait en HTML statique dans
 * index.html : 37 champs type="password" servis a chaque visiteur anonyme,
 * signature classique de page d'hameconnage pour Google Safe Browsing.
 * Il est desormais injecte par JavaScript UNIQUEMENT quand l'utilisateur
 * clique sur « Se connecter » sur l'accueil neutre : le HTML servi avant
 * clic ne contient plus aucun champ d'identifiant.
 * Contenu repris VERBATIM de index.html (2026-12-08) : aucune logique
 * changee, seul le mode de livraison change. Apres injection,
 * bu-access-gate.js appelle FamePin.init({app:"business-ultimum"}) puis
 * monte la section dans la boite de connexion, comme avant.
 * Injection juste avant le <footer> de #main, a l'emplacement d'origine
 * de la section : apres deverrouillage, la section retrouve sa place
 * dans l'application (panneau « Mon compte »).
 */
(function () {
  "use strict";
  var FORM_HTML = `<section class="fame-pin" id="fame-pin" aria-label="Double vérification par PIN">
<h2 class="fame-pin-title">Connexion — Business Ultimum</h2>
<div class="fame-pin-server-note" id="fame-pin-server-note" hidden><span>La double vérification par PIN n’est pas encore activée sur le serveur. Vos comptes et votre connexion actuelle restent disponibles.</span> <button class="fame-pin-btn fame-pin-btn-small" type="button" id="fame-pin-server-retry">Réessayer</button></div>
<div id="fame-pin-account">
<div class="fame-pin-panel" id="fame-pin-login">
<label class="fame-pin-label" for="fame-pin-email">Courriel</label>
<div class="fame-pin-field"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg><input class="fame-pin-input" id="fame-pin-email" type="email" autocomplete="email" placeholder="vous@exemple.ca"></div>
<label class="fame-pin-label" for="fame-pin-password">Mot de passe</label>
<div class="fame-pin-field fame-pin-field-eye"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="1"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg><input class="fame-pin-input" id="fame-pin-password" type="password" autocomplete="current-password" placeholder="Votre mot de passe"><button class="fame-pin-eye" type="button" id="fame-pin-show-password" aria-label="Afficher le mot de passe" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/></svg></button></div>
<div class="fame-pin-pinrow"><div><label class="fame-pin-label" for="bu-login-pin1">PIN 1</label><input class="fame-pin-input" id="bu-login-pin1" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="4" pattern="[0-9]*" placeholder="••••"></div><div><label class="fame-pin-label" for="bu-login-pin2">PIN 2</label><input class="fame-pin-input" id="bu-login-pin2" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="4" pattern="[0-9]*" placeholder="••••"></div></div>
<label class="fame-pin-stay" title="Connecté pendant l'utilisation ; déconnexion automatique après 1 h sans utilisation."><input type="checkbox" id="bu-stay-signed-in" checked> Rester connecté</label>
<div class="fame-pin-actions"><button class="fame-pin-btn fame-pin-btn-primary" type="button" id="fame-pin-login-btn">Se connecter</button></div>
</div>
<div class="fame-pin-sep" aria-hidden="true"></div>
<button class="fame-pin-btn fame-pin-create-toggle" type="button" id="bu-create-toggle" aria-expanded="false" aria-controls="fame-pin-create-account">Créer un compte</button>
<div class="fame-pin-panel" id="fame-pin-create-account" hidden>
<h3 class="fame-pin-subtitle">Créer mon compte</h3>
<label class="fame-pin-label" for="fame-pin-email-new">Courriel</label>
<input class="fame-pin-input" id="fame-pin-email-new" type="email" autocomplete="email" placeholder="vous@exemple.ca">
<label class="fame-pin-label" for="fame-pin-password-new">Mot de passe (8 caractères minimum)</label>
<input class="fame-pin-input" id="fame-pin-password-new" type="password" autocomplete="new-password" placeholder="Au moins 8 caractères">
<label class="fame-pin-label" for="fame-pin-password-confirm">Confirmer le mot de passe</label>
<input class="fame-pin-input" id="fame-pin-password-confirm" type="password" autocomplete="new-password" placeholder="Retapez votre mot de passe">
<div class="fame-pin-actions"><button class="fame-pin-btn fame-pin-btn-primary" type="button" id="fame-pin-create-account-btn">Créer mon compte</button></div>
<p class="fame-pin-note">Compte client : inscription libre. Les comptes « owner » (Steve) et « VIP » sont créés par l’administrateur.</p>
</div>
</div>
<div id="fame-pin-forms" hidden>
<p id="fame-pin-logged-in" hidden><span>Connecté : </span><span id="fame-pin-current-email"></span> <button class="fame-pin-btn fame-pin-btn-small" type="button" id="fame-pin-logout-btn">Se déconnecter</button></p>
<div class="fame-pin-panel" id="fame-pin-create" data-fame-pin-panel="create" hidden>
<h3 class="fame-pin-subtitle">Créer mes deux PIN</h3>
<p class="fame-pin-note">Chaque PIN : exactement 4 chiffres. PIN 1 et PIN 2 doivent être différents. Saisissez chaque PIN deux fois (confirmation).</p>
<div id="fame-pin-current-pins" hidden>
<p class="fame-pin-group-label">Vos PIN actuels (pour modifier la paire)</p>
<p class="fame-pin-group-label">PIN 1 actuel</p>
<div class="fame-pin-group" role="group" aria-label="PIN 1 actuel" data-fame-pin-group="cur1"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 1 actuel, chiffre 1 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 1 actuel, chiffre 2 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 1 actuel, chiffre 3 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 1 actuel, chiffre 4 sur 4"></div>
<p class="fame-pin-group-label">PIN 2 actuel</p>
<div class="fame-pin-group" role="group" aria-label="PIN 2 actuel" data-fame-pin-group="cur2"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 2 actuel, chiffre 1 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 2 actuel, chiffre 2 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 2 actuel, chiffre 3 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 2 actuel, chiffre 4 sur 4"></div>
</div>
<p class="fame-pin-group-label">PIN 1 (nouveau)</p>
<div class="fame-pin-group" role="group" aria-label="PIN 1" data-fame-pin-group="new1"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 1, chiffre 1 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 1, chiffre 2 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 1, chiffre 3 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 1, chiffre 4 sur 4"></div>
<p class="fame-pin-group-label">Confirmer le PIN 1</p>
<div class="fame-pin-group" role="group" aria-label="Confirmer le PIN 1" data-fame-pin-group="new1c"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="Confirmer le PIN 1, chiffre 1 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="Confirmer le PIN 1, chiffre 2 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="Confirmer le PIN 1, chiffre 3 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="Confirmer le PIN 1, chiffre 4 sur 4"></div>
<p class="fame-pin-group-label">PIN 2 (nouveau, différent du PIN 1)</p>
<div class="fame-pin-group" role="group" aria-label="PIN 2" data-fame-pin-group="new2"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 2, chiffre 1 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 2, chiffre 2 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 2, chiffre 3 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 2, chiffre 4 sur 4"></div>
<p class="fame-pin-group-label">Confirmer le PIN 2</p>
<div class="fame-pin-group" role="group" aria-label="Confirmer le PIN 2" data-fame-pin-group="new2c"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="Confirmer le PIN 2, chiffre 1 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="Confirmer le PIN 2, chiffre 2 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="Confirmer le PIN 2, chiffre 3 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="Confirmer le PIN 2, chiffre 4 sur 4"></div>
<div class="fame-pin-keypad" id="fame-pin-keypad-create" aria-label="Clavier numérique"></div>
<div class="fame-pin-actions"><button class="fame-pin-btn fame-pin-btn-primary" type="button" id="fame-pin-set-btn">Définir mes deux PIN</button></div>
</div>
<div class="fame-pin-panel" id="fame-pin-verify" data-fame-pin-panel="verify" hidden>
<h3 class="fame-pin-subtitle">Vérifier mes deux PIN</h3>
<p class="fame-pin-note">Saisissez votre PIN 1 puis votre PIN 2 (4 chiffres chacun). Après 5 échecs, le compte est verrouillé 5 minutes.</p>
<p class="fame-pin-group-label">PIN 1</p>
<div class="fame-pin-group" role="group" aria-label="PIN 1" data-fame-pin-group="v1"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 1, chiffre 1 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 1, chiffre 2 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 1, chiffre 3 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 1, chiffre 4 sur 4"></div>
<p class="fame-pin-group-label">PIN 2</p>
<div class="fame-pin-group" role="group" aria-label="PIN 2" data-fame-pin-group="v2"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 2, chiffre 1 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 2, chiffre 2 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 2, chiffre 3 sur 4"><input class="fame-pin-box" type="password" inputmode="numeric" autocomplete="off" autocorrect="off" maxlength="1" pattern="[0-9]*" aria-label="PIN 2, chiffre 4 sur 4"></div>
<div class="fame-pin-keypad" id="fame-pin-keypad-verify" aria-label="Clavier numérique"></div>
<div class="fame-pin-actions"><button class="fame-pin-btn fame-pin-btn-primary" type="button" id="fame-pin-verify-btn">Vérifier mes PIN</button><button class="fame-pin-btn" type="button" id="fame-pin-verify-cancel" hidden>Annuler</button><button class="fame-pin-btn" type="button" id="fame-pin-forgot-btn">PIN oubliés ?</button></div>
</div>
<div class="fame-pin-panel" id="fame-pin-locked" hidden>
<h3 class="fame-pin-subtitle">Compte verrouillé</h3>
<p>Trop de tentatives échouées. Réessayez dans <span id="fame-pin-countdown">…</span>. Votre connexion (courriel + mot de passe) continue de fonctionner en lecture seule.</p>
</div>
<div class="fame-pin-panel" id="fame-pin-reset" hidden>
<h3 class="fame-pin-subtitle">PIN oubliés — réinitialisation</h3>
<p class="fame-pin-note" id="fame-pin-reset-hint">Seul l’administrateur (Steve) peut réinitialiser les PIN. Contactez-le par votre canal habituel : il réinitialisera vos PIN, puis vous pourrez en définir de nouveaux après connexion.</p>
<div id="fame-pin-reset-admin" hidden>
<label class="fame-pin-label" for="fame-pin-reset-email">Courriel du compte</label>
<input class="fame-pin-input" id="fame-pin-reset-email" type="email" autocomplete="email" placeholder="vous@exemple.ca">
<div class="fame-pin-actions"><button class="fame-pin-btn" type="button" id="fame-pin-reset-btn">Réinitialiser les PIN</button></div>
</div>
</div>
<div class="fame-pin-panel" id="fame-pin-elevate" hidden>
<h3 class="fame-pin-subtitle">Action sensible</h3>
<p class="fame-pin-note">Les actions sensibles (confirmer un dépôt, révoquer une clé, révéler un jeton) exigent une re-vérification de vos deux PIN.</p>
<div class="fame-pin-actions"><button class="fame-pin-btn" type="button" id="fame-pin-elevate-btn">Vérifier mes PIN pour une action sensible</button></div>
</div>
</div>
<p class="fame-pin-status" id="fame-pin-status" role="status" aria-live="polite"></p>
</section>`;
  var injected = false;
  function inject() {
    if (injected) return !!document.getElementById("fame-pin");
    if (document.getElementById("fame-pin")) { injected = true; return true; }
    var footer = document.querySelector("#main footer") || document.querySelector("footer");
    var tpl = document.createElement("template");
    tpl.innerHTML = FORM_HTML.trim();
    var section = tpl.content ? tpl.content.firstElementChild : null;
    if (!section) return false;
    if (footer && footer.parentNode) footer.parentNode.insertBefore(section, footer);
    else if (document.body) document.body.appendChild(section);
    else return false;
    injected = true;
    return true;
  }
  window.BuLoginForm = { inject: inject };
})();
