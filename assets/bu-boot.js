/* Mon compte — vue simple, identique pour tous les comptes (client, owner, vip).
   Reutilise assets/fame-pin.js (window.FamePin) ; ne lit que les donnees locales
   de ce navigateur (localStorage "business-ultimum.v1" : clients, factures).
   Aucun appel serveur, aucun mot de passe affiche, aucun ordre ni mouvement d'argent.
   R44 : rendu en DOM pur (0 innerHTML) ; le HTML servi affiche deja l'etat
   deconnecte honnete, ce script ne fait que le mettre a jour. */
!function(){"use strict";
var LS_KEY="business-ultimum.v1";
/* Les encaissements R3R Production declares par Steve (72,80 EUR en novembre 2026,
   29,24 EUR en decembre 2026) sont affiches dans la section Mensuel de cette page. */
function readLocal(){try{var raw=localStorage.getItem(LS_KEY);if(!raw)return{clients:0,invoices:0};var d=JSON.parse(raw);return{clients:Array.isArray(d.clients)?d.clients.length:0,invoices:Array.isArray(d.invoices)?d.invoices.length:0}}catch(e){return{clients:0,invoices:0}}}
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function render(){
  var body=document.getElementById("mon-compte-body");if(!body)return;
  var loggedIn=false,email="";
  try{if(window.FamePin&&FamePin.isLoggedIn()){loggedIn=true;email=FamePin.getEmail()||""}}catch(e){loggedIn=false}
  body.replaceChildren();
  if(!loggedIn){
    body.appendChild(el("p","lede","Connectez-vous pour voir votre compte."));
    var p=document.createElement("p");var a=document.createElement("a");a.className="btn";a.href="#fame-pin";a.textContent="Aller à la connexion (PIN)";p.appendChild(a);body.appendChild(p);
    body.appendChild(el("p","fame-pin-note","Données locales non vérifiées — aucun appel serveur, chiffres lus uniquement dans ce navigateur."));
    return;
  }
  var data=readLocal();
  var p3=el("p","lede","Compte : ");var b=document.createElement("b");b.textContent=email;p3.appendChild(b);body.appendChild(p3);
  body.appendChild(el("p","fame-pin-note","Données locales non vérifiées — aucun appel serveur, chiffres lus uniquement dans ce navigateur."));
  var r1=el("div","row");r1.appendChild(el("span",null,"Clients enregistrés"));var b1=el("b","mono",String(data.clients));r1.appendChild(b1);body.appendChild(r1);
  var r2=el("div","row");r2.appendChild(el("span",null,"Factures"));var b2=el("b","mono",String(data.invoices));r2.appendChild(b2);body.appendChild(r2);
  if(data.clients===0&&data.invoices===0){var pe=el("p",null,"Aucun client enregistré.");pe.style.cssText="color:var(--muted);margin:12px 0 0";body.appendChild(pe)}
  body.appendChild(el("p","fame-pin-note","Données enregistrées dans ce navigateur — synchronisation serveur non disponible."));
  var pr=document.createElement("p");var btn=document.createElement("button");btn.className="btn secondary";btn.type="button";btn.id="mon-compte-refresh";btn.textContent="Actualiser";btn.addEventListener("click",render);pr.appendChild(btn);body.appendChild(pr);
}
function init(){
  render();
  document.addEventListener("fame-pin:login",render);
  document.addEventListener("fame-pin:logout",render);
  window.addEventListener("storage",function(ev){if(!ev||ev.key===LS_KEY)render()});
}
if(document.readyState==="loading"){document.addEventListener("DOMContentLoaded",init)}else{init()}
}();

!function(){var el=document.getElementById("last-update-date");if(el){var d=null,lm=document.lastModified;if(lm){var p=new Date(lm);isNaN(p)||(d=p)}if(!d){var f=el.getAttribute("data-last-update");if(f){var q=new Date(f+"T00:00:00");isNaN(q)||(d=q)}}if(d){var lang=document.documentElement.lang||"fr";try{el.textContent=d.toLocaleDateString("en"===lang?"en-CA":"fr-CA",{day:"numeric",month:"long",year:"numeric"})}catch(e){el.textContent=d.toISOString().slice(0,10)}}}}();
window.FamePin&&FamePin.init({app:"business-ultimum"});
!function(){"use strict";
/* R34 — tiroir Écosystème (#fame-nav-panel partagé : OMEGA/Relay/MarketPulse) + table des matières. */
var btn=document.getElementById("fame-nav-btn"),panel=document.getElementById("fame-nav-panel"),overlay=document.getElementById("fame-nav-overlay"),closeBtn=document.getElementById("fame-nav-close"),listBox=document.getElementById("fame-nav-list");
function closePanel(){if(panel){panel.classList.remove("open")}if(overlay){overlay.classList.remove("open")}if(btn){btn.setAttribute("aria-expanded","false")}}
function tabFor(key){return document.querySelector('.tab[data-tab="'+key+'"]')}
if(btn&&panel&&overlay&&listBox){
  var sections=Array.prototype.slice.call(document.querySelectorAll("section.panel[data-nav-section]"));
  var ul=document.createElement("ul");ul.className="fame-nav-list";
  sections.forEach(function(sec){
    var key=sec.getAttribute("data-nav-section");
    var h=sec.querySelector("h1,h2");
    var li=document.createElement("li"),b=document.createElement("button");b.type="button";
    b.textContent=h?h.textContent.replace(/\s+/g," ").trim():"Section";
    b.setAttribute("data-nav-target",key);
    b.addEventListener("click",function(){var t=tabFor(key);if(t){t.click()}closePanel();window.scrollTo(0,0)});
    li.appendChild(b);ul.appendChild(li);
  });
  listBox.appendChild(ul);
  btn.addEventListener("click",function(){if(panel.classList.contains("open")){closePanel()}else{panel.classList.add("open");overlay.classList.add("open");btn.setAttribute("aria-expanded","true")}});
  if(closeBtn){closeBtn.addEventListener("click",closePanel)}
  overlay.addEventListener("click",closePanel);
  document.addEventListener("keydown",function(ev){if("Escape"===ev.key){closePanel()}});
}
/* Table des matières : les 37 h2 des 9 panneaux, groupés par panneau. Clic = ouvrir le panneau puis défiler jusqu'au titre. */
var toc=document.getElementById("bu-toc-list");
if(toc){
  var h2s=Array.prototype.slice.call(document.querySelectorAll("section.panel h2"));
  var curKey=null,curUl=null;
  h2s.forEach(function(h,i){
    var panelEl=h.closest("section.panel");if(!panelEl){return}
    var key=panelEl.getAttribute("data-nav-section")||panelEl.id.replace(/^panel-/,"");
    if(key!==curKey){
      curKey=key;
      var tb=tabFor(key);
      var gh=document.createElement("li");gh.className="bu-toc-group";
      var gb=document.createElement("button");gb.type="button";
      gb.textContent=tb?tb.textContent.replace(/\s+/g," ").trim():key;
      gb.addEventListener("click",function(){var t=tabFor(key);if(t){t.click()}window.scrollTo(0,0)});
      gh.appendChild(gb);toc.appendChild(gh);
      curUl=document.createElement("ul");toc.appendChild(curUl);
    }
    if(!h.id){h.id="bu-toc-h2-"+i}
    var li=document.createElement("li"),a=document.createElement("a");
    a.href="#"+h.id;a.textContent=h.textContent.replace(/\s+/g," ").trim();
    a.addEventListener("click",function(ev){
      ev.preventDefault();
      var t=tabFor(key);if(t){t.click()}
      var id=h.id;
      setTimeout(function(){var el=document.getElementById(id);if(el){el.scrollIntoView({behavior:"smooth",block:"start"})}},650);
    });
    li.appendChild(a);curUl.appendChild(li);
  });
}
}();