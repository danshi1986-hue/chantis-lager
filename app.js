/* Chantis Lager – App-Logik & Oberfläche. Daten nur lokal (localStorage). */
'use strict';

var APP_VERSION = '1.0';
var SPEICHER_KEY = 'chantis-lager-v1';
var L = window.LagerLogik;

var state = null;
var angeboteDaten = { angebote: [], stand: null };
var aktuelleView = 'start';
var lagerSuche = '';
var dialog = null; /* {typ, artikelId, chargenKopie, loeschBestaetigung} */
var einstStatus = '';

/* ---------- Helfer ---------- */

function heuteIso() {
  var d = new Date();
  var m = String(d.getMonth() + 1).padStart(2, '0');
  var t = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + t;
}

function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function fmtMenge(x) {
  var v = Math.round((Number(x) || 0) * 100) / 100;
  return v.toLocaleString('de-DE', { maximumFractionDigits: 2 });
}

function fmtEuro(x) {
  return (Number(x) || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}

function fmtDatum(iso) {
  if (!iso) return '–';
  var teile = iso.split('-');
  return teile[2] + '.' + teile[1] + '.' + teile[0];
}

function parseZahl(s) {
  var v = parseFloat(String(s || '').replace(',', '.'));
  return isNaN(v) ? 0 : v;
}

function toast(text, istFehler) {
  var el = document.getElementById('toast');
  el.textContent = text;
  el.className = 'toast' + (istFehler ? ' fehler' : '');
  setTimeout(function () { el.classList.add('versteckt'); }, 2800);
}

function vergleicheVersion(a, b) {
  var pa = String(a).split('.').map(Number);
  var pb = String(b).split('.').map(Number);
  for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
    var d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

/* ---------- Zustand ---------- */

function standardArtikel(id) {
  for (var i = 0; i < L.STANDARD_ARTIKEL.length; i++) {
    if (L.STANDARD_ARTIKEL[i].id === id) return L.STANDARD_ARTIKEL[i];
  }
  return null;
}

function neuerArtikelAusStandard(vorlage) {
  var kopie = JSON.parse(JSON.stringify(vorlage));
  kopie.chargen = [];
  kopie.standard = true;
  return kopie;
}

function leererZustand() {
  return {
    version: 1,
    seedVersion: 0,
    einstellungen: { personen: 1, zielTage: 90 },
    artikel: L.STANDARD_ARTIKEL.map(neuerArtikelAusStandard),
    entfernteStandard: [],
    plan: {},
    manuell: []
  };
}

/* Startdaten versionsweise zusammenführen: neue Standard-Artikel ergänzen,
   gelöschte nicht wiederbeleben, vorhandene (auch bearbeitete) nie überschreiben. */
function startdatenZusammenfuehren(z) {
  if (z.seedVersion >= L.STARTDATEN_VERSION) return z;
  var vorhanden = {};
  z.artikel.forEach(function (a) { vorhanden[a.id] = true; });
  var entfernt = {};
  (z.entfernteStandard || []).forEach(function (id) { entfernt[id] = true; });
  L.STANDARD_ARTIKEL.forEach(function (vorlage) {
    if (!vorhanden[vorlage.id] && !entfernt[vorlage.id]) {
      z.artikel.push(neuerArtikelAusStandard(vorlage));
    }
  });
  z.seedVersion = L.STARTDATEN_VERSION;
  return z;
}

function laden() {
  var roh = null;
  try { roh = window.localStorage.getItem(SPEICHER_KEY); } catch (e) { roh = null; }
  if (!roh) { state = leererZustand(); state.seedVersion = L.STARTDATEN_VERSION; speichern(); return; }
  try {
    var z = JSON.parse(roh);
    if (!z || !Array.isArray(z.artikel) || !z.einstellungen) throw new Error('kaputt');
    z.plan = z.plan || {};
    z.manuell = z.manuell || [];
    z.entfernteStandard = z.entfernteStandard || [];
    state = startdatenZusammenfuehren(z);
  } catch (e) {
    state = leererZustand();
    state.seedVersion = L.STARTDATEN_VERSION;
  }
  speichern();
}

function speichern() {
  try { window.localStorage.setItem(SPEICHER_KEY, JSON.stringify(state)); } catch (e) { /* voll/blockiert */ }
}

function artikelById(id) {
  for (var i = 0; i < state.artikel.length; i++) {
    if (state.artikel[i].id === id) return state.artikel[i];
  }
  return null;
}

function einst() { return state.einstellungen; }

/* ---------- Navigation & Grundgerüst ---------- */

function zeigeView(name) {
  aktuelleView = name;
  ['start', 'lager', 'kaufen', 'plan', 'einstellungen'].forEach(function (v) {
    document.getElementById('view-' + v).classList.toggle('versteckt', v !== name);
  });
  var knöpfe = document.querySelectorAll('.bottomnav button');
  knöpfe.forEach(function (b) { b.classList.toggle('aktiv', b.getAttribute('data-view') === name); });
  window.scrollTo(0, 0);
  render();
}

function render() {
  var scrollY = window.scrollY || 0;
  document.getElementById('kopf-unter').textContent =
    'Ziel: ' + einst().zielTage + ' Tage überleben · ' + einst().personen + (einst().personen === 1 ? ' Person' : ' Personen');
  renderStart();
  renderLager();
  renderKaufen();
  renderPlan();
  renderEinstellungen();
  var anzahl = L.kaufVorschlaege(state.artikel, [], einst(), heuteIso()).length + state.manuell.filter(function (m) { return !m.erledigt; }).length;
  var badge = document.getElementById('nav-badge');
  badge.textContent = anzahl;
  badge.classList.toggle('versteckt', anzahl === 0);
  window.scrollTo(0, scrollY);
}

function balkenFarbe(prozent) {
  if (prozent >= 75) return 'gruen';
  if (prozent >= 40) return 'gelb';
  return 'rot';
}

function ampelBadge(artikel) {
  var heute = heuteIso();
  var ampel = L.artikelAmpel(artikel, heute);
  var mhd = L.naechstesMhd(artikel);
  if (!mhd) return '<span class="badge b-grau">kein MHD</span>';
  var tage = L.tageZwischen(heute, mhd);
  if (ampel === 'rot') return '<span class="badge b-rot">' + (tage < 0 ? 'ABGELAUFEN' : 'MHD bald') + '</span>';
  if (ampel === 'gelb') return '<span class="badge b-gelb">MHD ' + fmtDatum(mhd) + '</span>';
  return '<span class="badge b-gruen">MHD ok</span>';
}

/* ---------- Start ---------- */

function renderStart() {
  var heute = heuteIso();
  var gesamt = L.gesamtReichweite(state.artikel, einst());
  var plan = L.planFortschritt(state.plan);
  var bef = L.erstbefuellung(state.artikel, einst());
  var warnungen = L.mhdWarnungen(state.artikel, heute);
  var ziel = einst().zielTage;
  var gesamtPct = Math.min(100, Math.round((gesamt.gesamt / ziel) * 100));
  var kaufAnzahl = L.kaufVorschlaege(state.artikel, [], einst(), heute).length;

  var h = '';
  h += '<div class="karte"><div class="ring"><div class="zahl">' + Math.floor(gesamt.gesamt) + ' <small>Tage</small></div>' +
    '<div class="label">REICHWEITE DEINES VORRATS</div></div>' +
    '<div class="balken"><i class="' + balkenFarbe(gesamtPct) + '" style="width:' + gesamtPct + '%"></i></div>' +
    '<div class="klein">' + gesamtPct + ' % vom ' + ziel + '-Tage-Ziel' +
    (gesamt.schwaechster ? ' · schwächste Position: <b>' + esc(gesamt.schwaechster.name) + '</b> (noch ' + fmtMenge(gesamt.schwaechster.tage) + ' Tage)' : '') +
    '</div></div>';

  function gruppenZeile(name, stats, istWasser) {
    var p = istWasser ? stats.prozent : stats.prozent;
    return '<div class="zeile"><span class="name"><span class="ampel ' + balkenFarbe(p) + '"></span>' + name + '</span>' +
      '<span class="wert">noch ' + fmtMenge(stats.reichweite) + ' Tage · <span class="pct" style="color:' + (p >= 75 ? '#43b581' : (p >= 40 ? '#f5a623' : '#e5534b')) + '">' + p + ' %</span></span></div>';
  }
  var lmStats = L.gruppenStats(state.artikel.filter(function (a) { return L.LEBENSMITTEL_KATEGORIEN.indexOf(a.kategorie) >= 0; }), einst());
  h += '<div class="karte"><div class="gross">Deine Gruppen</div>' +
    gruppenZeile('Lebensmittel', lmStats, false) +
    gruppenZeile('Wasser', gesamt.wasser, true) +
    '<div class="zeile"><span class="name"><span class="ampel ' + balkenFarbe(plan.prozent) + '"></span>Überlebens-Ausrüstung</span>' +
    '<span class="wert">' + plan.erledigt + ' von ' + plan.gesamt + ' Punkten · <span class="pct" style="color:' + (plan.prozent >= 75 ? '#43b581' : (plan.prozent >= 40 ? '#f5a623' : '#e5534b')) + '">' + plan.prozent + ' %</span></span></div>' +
    '</div>';

  if (warnungen.length) {
    h += '<div class="karte"><div class="gross">⚠️ MHD-Warnungen</div><div class="klein">' +
      warnungen.length + (warnungen.length === 1 ? ' Artikel läuft' : ' Artikel laufen') + ' in unter 30 Tagen ab oder ' + (warnungen.length === 1 ? 'ist' : 'sind') + ' abgelaufen:<br>' +
      warnungen.slice(0, 5).map(function (w) {
        return '• ' + esc(w.artikel.name) + ' (' + fmtMenge(w.menge) + ' ' + esc(w.artikel.einheit) + ') – MHD ' + fmtDatum(w.mhd) +
          (w.tage < 0 ? ' – <b style="color:#e5534b">ABGELAUFEN</b>' : ' – noch ' + w.tage + ' Tage');
      }).join('<br>') +
      '<br><span class="warnung">Tipp: Zuerst verbrauchen (FIFO), dann nachkaufen.</span></div></div>';
  } else {
    h += '<div class="karte"><div class="gross">✅ Keine MHD-Warnungen</div><div class="klein">Nichts läuft in den nächsten 30 Tagen ab.</div></div>';
  }

  h += '<div class="karte"><div class="gross">Fortschritt Erstbefüllung</div>' +
    '<div class="balken"><i class="' + balkenFarbe(bef.prozent) + '" style="width:' + bef.prozent + '%"></i></div>' +
    '<div class="klein">ca. <b>' + fmtEuro(bef.aufgebaut) + '</b> von ca. <b>' + fmtEuro(bef.sollKosten) + '</b> aufgebaut (' + bef.prozent + ' %) · noch ca. <b>' + fmtEuro(bef.offen) + '</b> offen<br>' +
    'Gerechnet mit Normalpreisen (Eigenmarken). Mit Angeboten wird es günstiger – langsam aufbauen ist der Plan.</div></div>';

  h += '<button class="knopf" data-action="goto" data-view="lager">＋ Bestand hinzufügen</button>';
  h += '<button class="knopf2" data-action="goto" data-view="kaufen">🛒 Einkaufsliste ansehen (' + kaufAnzahl + (kaufAnzahl === 1 ? ' Artikel' : ' Artikel') + ')</button>';

  document.getElementById('view-start').innerHTML = h;
}

/* ---------- Lager ---------- */

function artikelZeile(a) {
  var ist = L.istBerechnen(a);
  var soll = L.sollEffektiv(a, einst());
  var prozent = Math.min(100, Math.round(L.prozentVon(ist, soll)));
  var reich = L.reichweiteTage(a, einst());
  var mhd = L.naechstesMhd(a);
  var chargenAnzahl = (a.chargen || []).filter(function (c) { return (Number(c.menge) || 0) > 0; }).length;
  var meta = esc(a.lagerort) + ' · Packung: ' + fmtMenge(a.pack) + ' ' + esc(a.einheit);
  if (mhd) meta += ' · nächstes MHD: ' + fmtDatum(mhd);
  if (chargenAnzahl > 1) meta += ' · ' + chargenAnzahl + ' Chargen (FIFO: älteste zuerst)';
  return '<div class="artikel">' +
    '<div class="artikel-kopf" data-action="open-artikel" data-id="' + esc(a.id) + '">' +
      '<div style="min-width:0"><div class="name">' + esc(a.name) + '</div><div class="artikel-meta">' + meta + '</div></div>' +
      '<div class="wert"><span class="pct" style="color:' + (prozent >= 75 ? '#43b581' : (prozent >= 40 ? '#f5a623' : '#e5534b')) + '">' + prozent + ' %</span><br>noch ' + fmtMenge(reich) + ' Tage</div>' +
    '</div>' +
    '<div class="balken"><i class="' + balkenFarbe(prozent) + '" style="width:' + prozent + '%"></i></div>' +
    '<div class="artikel-aktion">' +
      '<button class="mini-knopf" data-action="minus" data-id="' + esc(a.id) + '" aria-label="Entnahme">−</button>' +
      '<div class="ist-anzeige">Ist: <b>' + fmtMenge(ist) + '</b> / ' + fmtMenge(soll) + ' ' + esc(a.einheit) + ' ' + ampelBadge(a) + '</div>' +
      '<button class="mini-knopf plus" data-action="plus" data-id="' + esc(a.id) + '" aria-label="Hinzufügen">+</button>' +
    '</div></div>';
}

function renderLager() {
  var suche = lagerSuche.trim().toLowerCase();
  var h = '<input class="suchfeld" id="lager-suche" type="search" placeholder="Artikel suchen …" value="' + esc(lagerSuche) + '">' +
    '<button class="knopf" data-action="neu-artikel" style="margin-bottom:11px">＋ Neuer Artikel</button>';
  var gefunden = 0;
  L.KATEGORIEN.forEach(function (kat) {
    var artikel = state.artikel.filter(function (a) {
      return a.kategorie === kat && (!suche || a.name.toLowerCase().indexOf(suche) >= 0);
    });
    if (!artikel.length) return;
    gefunden += artikel.length;
    var stats = L.gruppenStats(state.artikel.filter(function (a) { return a.kategorie === kat; }), einst());
    h += '<div class="karte"><div class="kat-titel"><span class="gross" style="margin:0">' + esc(kat) + '</span><span class="pct">' + stats.prozent + ' %</span></div>' +
      artikel.map(artikelZeile).join('') + '</div>';
  });
  if (!gefunden) h += '<div class="karte"><div class="klein">Keine Artikel gefunden.</div></div>';
  h += '<div class="klein" style="padding:0 2px">Tippe auf einen Artikel, um Soll, Chargen und MHD zu bearbeiten. Entnahme (−) bucht immer die älteste Charge zuerst (FIFO).</div>';
  document.getElementById('view-lager').innerHTML = h;
  var feld = document.getElementById('lager-suche');
  if (feld) {
    feld.addEventListener('input', function () {
      lagerSuche = feld.value;
      var pos = feld.selectionStart;
      renderLager();
      var neu = document.getElementById('lager-suche');
      if (neu) { neu.focus(); try { neu.setSelectionRange(pos, pos); } catch (e) { /* egal */ } }
    });
  }
}

/* ---------- Kaufen ---------- */

function rabattProzent(v) {
  if (!v.angebot || v.angebot.proBasis === null || v.angebot.proBasis === undefined) return null;
  var basisNormal = (Number(v.artikel.preis) || 0) / (v.artikel.einheit === 'kg' || v.artikel.einheit === 'l' ? 1000 : 1);
  if (basisNormal <= 0) return null;
  var r = Math.round((1 - v.angebot.proBasis / basisNormal) * 100);
  return r > 0 ? r : null;
}

function kaufZeile(v) {
  var a = v.artikel;
  var kopf = '<div class="zeile" style="align-items:flex-start"><div style="min-width:0">' +
    '<div class="name">' + esc(a.name) + '</div>' +
    '<div class="artikel-meta">Fehlen: ' + fmtMenge(v.fehlt) + ' ' + esc(a.einheit) + ' · Bestand ' + v.prozent + ' % · reicht noch ' + fmtMenge(v.reichweite) + ' Tage</div>';
  var fuss = '</div><button class="check-knopf" data-action="gekauft" data-id="' + esc(a.id) + '">Gekauft ✓</button></div>';
  var mitte = '';
  if (v.status === 'angebot' && v.angebot) {
    var ang = v.angebot.angebot;
    var rab = rabattProzent(v);
    mitte = '<div class="klein" style="margin-top:3px"><span class="kauf-status angebot">🟢 Jetzt im Angebot – kaufen lohnt sich</span><br>' +
      '<span class="preis">' + fmtEuro(ang.preis) + '</span> für ' + fmtMenge(ang.menge) + ' ' + esc(ang.einheit) + ' bei ' + esc(ang.laden) +
      (rab ? ' · <span class="preis">−' + rab + ' %</span> gegenüber Normalpreis' : '') +
      (v.angebot.gesamt !== null && v.angebot.packungen ? '<br>Für die fehlende Menge: ' + v.angebot.packungen + ' × kaufen = ca. <b>' + fmtEuro(v.angebot.gesamt) + '</b> (Normalpreis ca. ' + fmtEuro(v.normalGesamt) + ')' : '<br>Packungsgröße bitte im Laden prüfen.') +
      '</div>';
  } else if (v.status === 'knapp') {
    mitte = '<div class="klein" style="margin-top:3px"><span class="kauf-status knapp">🔴 Kein Angebot – und es wird knapp</span><br>' +
      'Normalpreis ca. <b>' + fmtEuro(v.normalGesamt) + '</b> für die fehlende Menge. Reichweite nur noch ' + fmtMenge(v.reichweite) + ' Tage – notfalls zum Normalpreis kaufen.</div>';
  } else {
    mitte = '<div class="klein" style="margin-top:3px"><span class="kauf-status warten">🟡 Kein Angebot – warten ok</span><br>' +
      'Normalpreis ca. <b>' + fmtEuro(v.normalGesamt) + '</b> für die fehlende Menge. Reichweite noch ' + fmtMenge(v.reichweite) + ' Tage – in Ruhe auf ein Angebot warten.</div>';
  }
  return kopf + mitte + fuss;
}

function renderKaufen() {
  var heute = heuteIso();
  var vorschlaege = L.kaufVorschlaege(state.artikel, angeboteDaten.angebote, einst(), heute);
  var spar = L.sparSumme(vorschlaege);
  var h = '';

  if (angeboteDaten.stand) {
    h += '<div class="karte"><div class="klein">📋 <b>Angebote Stand: ' + fmtDatum(angeboteDaten.stand) + '</b> · ' + angeboteDaten.angebote.length + ' Angebote geladen. ' +
      'Die Liste unten gleicht deine fehlenden Artikel automatisch damit ab.</div></div>';
  } else {
    h += '<div class="karte"><div class="klein">📋 <b>Keine Angebotsdaten geladen</b> (offline oder noch nicht geladen). Die Liste zeigt dann nur Normalpreise.</div></div>';
  }

  if (spar.anzahl > 0) {
    h += '<div class="karte"><div class="gross">💰 Spar-Anzeige</div><div class="klein">' +
      'Für ' + spar.anzahl + (spar.anzahl === 1 ? ' Artikel gibt' : ' Artikel gibt') + ' es aktuell Angebote: zusammen ca. <b>' + fmtEuro(spar.angebot) + '</b> statt ca. ' + fmtEuro(spar.normal) + ' Normalpreis' +
      (spar.ersparnis > 0 ? ' → <span class="preis">' + fmtEuro(spar.ersparnis) + ' gespart</span>' : '') + '.</div></div>';
  }

  if (!vorschlaege.length) {
    h += '<div class="karte"><div class="gross">✅ Alles über 50 %</div><div class="klein">Kein Artikel ist unter der Nachkauf-Schwelle (50 % Bestand / 45 Tage Reichweite).</div></div>';
  } else {
    var gruppen = [
      { status: 'angebot', titel: '🟢 Jetzt im Angebot' },
      { status: 'knapp', titel: '🔴 Wird knapp – kein Angebot' },
      { status: 'warten', titel: '🟡 Kein Angebot – warten ok' }
    ];
    gruppen.forEach(function (g) {
      var zeilen = vorschlaege.filter(function (v) { return v.status === g.status; });
      if (!zeilen.length) return;
      h += '<div class="karte"><div class="gross">' + g.titel + '</div>' + zeilen.map(kaufZeile).join('') + '</div>';
    });
  }

  h += '<div class="karte"><div class="gross">✏️ Eigene Einträge</div>';
  if (!state.manuell.length) h += '<div class="klein">Keine eigenen Einträge.</div>';
  state.manuell.forEach(function (m) {
    h += '<div class="manuell-zeile"><input type="checkbox" data-manuell-check="' + esc(m.id) + '"' + (m.erledigt ? ' checked' : '') + '>' +
      '<span class="text' + (m.erledigt ? ' erledigt' : '') + '">' + esc(m.text) + '</span>' +
      '<button class="loeschen-knopf" data-action="manuell-loeschen" data-id="' + esc(m.id) + '" aria-label="Eintrag löschen">✕</button></div>';
  });
  h += '<button class="knopf2" data-action="manuell-neu">＋ Eintrag hinzufügen</button></div>';

  document.getElementById('view-kaufen').innerHTML = h;
}

/* ---------- Plan ---------- */

function renderPlan() {
  var plan = L.planFortschritt(state.plan);
  var h = '<div class="karte"><div class="ring"><div class="zahl">' + plan.prozent + ' <small>%</small></div>' +
    '<div class="label">ÜBERLEBENSPLAN · ' + plan.erledigt + ' VON ' + plan.gesamt + ' PUNKTEN</div></div>' +
    '<div class="balken"><i class="' + balkenFarbe(plan.prozent) + '" style="width:' + plan.prozent + '%"></i></div>' +
    '<div class="klein">Checkliste nach den BBK-Kategorien. Hake ab, was du hast – der Fortschritt zählt auf der Startseite als „Überlebens-Ausrüstung“.</div></div>';

  L.PLAN_KATEGORIEN.forEach(function (kat) {
    var erledigt = kat.punkte.filter(function (p) { return state.plan[p.id]; }).length;
    h += '<div class="karte"><div class="kat-titel"><span class="gross" style="margin:0">' + esc(kat.name) + '</span><span class="pct">' + erledigt + '/' + kat.punkte.length + '</span></div>';
    if (kat.warnung) h += '<div class="plan-warnung">' + esc(kat.warnung) + '</div>';
    kat.punkte.forEach(function (p) {
      var an = !!state.plan[p.id];
      h += '<label class="plan-punkt"><input type="checkbox" data-plan="' + esc(p.id) + '"' + (an ? ' checked' : '') + '>' +
        '<span class="text' + (an ? ' erledigt' : '') + '">' + esc(p.text) + '</span></label>';
    });
    h += '</div>';
  });

  document.getElementById('view-plan').innerHTML = h;
}

/* ---------- Einstellungen ---------- */

function renderEinstellungen() {
  var h = '';
  h += '<div class="karte"><div class="gross">⚙️ Einstellungen</div>' +
    '<div class="einst-zeile"><span class="name">Personen</span><input type="number" id="einst-personen" min="1" max="10" step="1" value="' + einst().personen + '"></div>' +
    '<div class="einst-zeile"><span class="name">Ziel-Tage (Vorrat)</span><input type="number" id="einst-zieltage" min="7" max="365" step="1" value="' + einst().zielTage + '"></div>' +
    '<div class="klein" style="margin-top:8px">Die Soll-Mengen der Standardliste gelten für 1 Person und 90 Tage und werden mit diesen Werten hochgerechnet.</div></div>';

  h += '<div class="karte"><div class="gross">📏 Feste Regeln</div><div class="klein">' +
    'Nachkauf-Warnung: Bestand unter <b>' + L.SCHWELLE_PROZENT + ' %</b> oder Reichweite unter <b>' + L.SCHWELLE_TAGE + ' Tagen</b> (1,5 Monate).<br>' +
    'MHD-Ampel: <b>rot</b> = abgelaufen oder unter 30 Tagen · <b>gelb</b> = 30–90 Tage · <b>grün</b> = über 90 Tage.<br>' +
    'Entnahmen buchen immer die älteste Charge zuerst (FIFO – „zuerst verbrauchen, was zuerst abläuft“).</div></div>';

  h += '<div class="karte"><div class="gross">💾 Sicherung</div><div class="klein">Alle Daten liegen nur auf diesem Gerät. Exportiere sie als JSON, um sie zu sichern oder auf ein anderes Gerät zu übertragen.</div>' +
    '<button class="knopf2" data-action="export">📤 Export anzeigen / herunterladen</button>' +
    '<div id="export-bereich"></div>' +
    '<div class="feld" style="margin-top:11px"><label for="import-text">Import: JSON hier einfügen</label><textarea id="import-text" placeholder="Export-JSON hier einfügen …"></textarea></div>' +
    '<button class="knopf2" data-action="import">📥 Importieren (überschreibt aktuelle Daten)</button></div>';

  h += '<div class="karte"><div class="gross">🔄 Version & Update</div><div class="klein">Installierte Version: <b>' + APP_VERSION + '</b>' + (einstStatus ? '<br>' + esc(einstStatus) : '') + '</div>' +
    '<button class="knopf2" data-action="update-suchen">Nach Update suchen</button></div>';

  h += '<div class="karte"><div class="gross">⚠️ Zurücksetzen</div><div class="klein">Setzt Bestand, Plan und Einstellungen auf den Anfangszustand zurück (Standardliste leer). Exportiere vorher deine Daten, wenn du sie behalten willst.</div>' +
    '<button class="knopf2 knopf-gefahr" data-action="reset">App zurücksetzen</button></div>';

  document.getElementById('view-einstellungen').innerHTML = h;

  document.getElementById('einst-personen').addEventListener('change', function (ev) {
    var v = Math.max(1, Math.min(10, parseInt(ev.target.value, 10) || 1));
    state.einstellungen.personen = v; speichern(); render(); toast('Personen: ' + v + ' ✓');
  });
  document.getElementById('einst-zieltage').addEventListener('change', function (ev) {
    var v = Math.max(7, Math.min(365, parseInt(ev.target.value, 10) || 90));
    state.einstellungen.zielTage = v; speichern(); render(); toast('Ziel: ' + v + ' Tage ✓');
  });
}

/* ---------- Dialoge ---------- */

function dialogOeffnen(html) {
  document.getElementById('dialog-wurzel').innerHTML =
    '<div class="dialog-decke" data-action="dialog-decke"><div class="dialog">' + html + '</div></div>';
}

function dialogSchliessen() {
  dialog = null;
  document.getElementById('dialog-wurzel').innerHTML = '';
}

function oeffneChargeDialog(artikelId, modus, vorschlagMenge) {
  var a = artikelById(artikelId);
  if (!a) return;
  var heute = heuteIso();
  dialog = { typ: 'charge', artikelId: artikelId, modus: modus };
  var menge = vorschlagMenge || a.pack;
  var mhd = L.mhdVorschlag(heute, a.mhdMonate || 12);
  dialogOeffnen(
    '<h3>' + (modus === 'gekauft' ? '🛒 Als gekauft eintragen' : '＋ Bestand hinzufügen') + ': ' + esc(a.name) + '</h3>' +
    '<div class="feld"><label for="d-menge">Menge (' + esc(a.einheit) + ')</label><input id="d-menge" type="number" inputmode="decimal" step="any" min="0" value="' + String(menge).replace('.', ',') + '"></div>' +
    '<div class="feld"><label for="d-mhd">Mindesthaltbarkeitsdatum (MHD) dieser Charge</label><input id="d-mhd" type="date" value="' + mhd + '"></div>' +
    '<div class="klein">Lagerort: ' + esc(a.lagerort) + ' · Das MHD steht auf der Packung – der Vorschlag (' + fmtDatum(mhd) + ') ist nur ein Richtwert.</div>' +
    '<div class="dialog-knöpfe"><button class="knopf2" data-action="dialog-zu" style="flex:1">Abbrechen</button>' +
    '<button class="knopf" data-action="charge-speichern" style="flex:1">Speichern</button></div>'
  );
}

function chargenListeHtml(chargen) {
  if (!chargen.length) return '<div class="klein">Noch keine Chargen – Bestand ist 0.</div>';
  return chargen.map(function (c, i) {
    return '<div class="charge-zeile"><span>' + fmtMenge(c.menge) + ' · MHD ' + (c.mhd ? fmtDatum(c.mhd) : 'ohne MHD') + '</span>' +
      '<button class="loeschen-knopf" data-action="dialog-charge-loeschen" data-idx="' + i + '" aria-label="Charge löschen">✕</button></div>';
  }).join('');
}

function oeffneArtikelDialog(artikelId) {
  var a = artikelId ? artikelById(artikelId) : null;
  var vorlage = a || { name: '', kategorie: L.KATEGORIEN[0], einheit: 'kg', soll: 1, preis: 0, pack: 1, lagerort: 'Speiseschrank', mhdMonate: 12, chargen: [] };
  dialog = {
    typ: 'artikel', artikelId: artikelId || null, loeschBestaetigung: false,
    chargenKopie: JSON.parse(JSON.stringify(vorlage.chargen || []))
  };
  var katOptionen = L.KATEGORIEN.map(function (k) { return '<option' + (k === vorlage.kategorie ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('');
  var einOptionen = L.EINHEITEN.map(function (e) { return '<option' + (e === vorlage.einheit ? ' selected' : '') + '>' + esc(e) + '</option>'; }).join('');
  var ortOptionen = L.LAGERORTE.map(function (o) { return '<option' + (o === vorlage.lagerort ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('');
  dialogOeffnen(
    '<h3>' + (a ? '✏️ Artikel bearbeiten' : '＋ Neuer Artikel') + '</h3>' +
    '<div class="feld"><label for="a-name">Name</label><input id="a-name" type="text" value="' + esc(vorlage.name) + '"></div>' +
    '<div class="feld-reihe">' +
      '<div class="feld"><label for="a-kategorie">Kategorie</label><select id="a-kategorie">' + katOptionen + '</select></div>' +
      '<div class="feld"><label for="a-lagerort">Lagerort</label><select id="a-lagerort">' + ortOptionen + '</select></div>' +
    '</div>' +
    '<div class="feld-reihe">' +
      '<div class="feld"><label for="a-soll">Soll-Menge (90 Tage, 1 Person)</label><input id="a-soll" type="number" inputmode="decimal" step="any" min="0" value="' + String(vorlage.soll).replace('.', ',') + '"></div>' +
      '<div class="feld"><label for="a-einheit">Einheit</label><select id="a-einheit">' + einOptionen + '</select></div>' +
    '</div>' +
    '<div class="feld-reihe">' +
      '<div class="feld"><label for="a-preis">Normalpreis pro Einheit (€)</label><input id="a-preis" type="number" inputmode="decimal" step="any" min="0" value="' + String(vorlage.preis).replace('.', ',') + '"></div>' +
      '<div class="feld"><label for="a-pack">Packungsgröße</label><input id="a-pack" type="number" inputmode="decimal" step="any" min="0" value="' + String(vorlage.pack).replace('.', ',') + '"></div>' +
    '</div>' +
    '<div class="gross" style="margin-top:6px">Chargen (Bestand mit MHD)</div>' +
    '<div id="dialog-chargen">' + chargenListeHtml(dialog.chargenKopie) + '</div>' +
    '<div class="feld-reihe" style="margin-top:9px">' +
      '<div class="feld"><label for="a-cmenge">Menge</label><input id="a-cmenge" type="number" inputmode="decimal" step="any" min="0" value="' + String(vorlage.pack || 1).replace('.', ',') + '"></div>' +
      '<div class="feld"><label for="a-cmhd">MHD</label><input id="a-cmhd" type="date" value="' + L.mhdVorschlag(heuteIso(), vorlage.mhdMonate || 12) + '"></div>' +
    '</div>' +
    '<button class="knopf2" data-action="dialog-charge-add" style="margin:0 0 6px">＋ Charge hinzufügen</button>' +
    '<div class="dialog-knöpfe"><button class="knopf2" data-action="dialog-zu" style="flex:1">Abbrechen</button>' +
    '<button class="knopf" data-action="artikel-speichern" style="flex:1">Speichern</button></div>' +
    (a ? '<button class="knopf2 knopf-gefahr" data-action="artikel-loeschen" style="margin-top:9px">' + (dialog.loeschBestaetigung ? 'Wirklich löschen? Nochmal tippen' : 'Artikel löschen') + '</button>' : '')
  );
}

function oeffneManuellDialog() {
  dialog = { typ: 'manuell' };
  dialogOeffnen(
    '<h3>✏️ Eigener Einkaufs-Eintrag</h3>' +
    '<div class="feld"><label for="m-text">Was wird gebraucht?</label><input id="m-text" type="text" placeholder="z. B. Batterien AA, 8 Stück"></div>' +
    '<div class="dialog-knöpfe"><button class="knopf2" data-action="dialog-zu" style="flex:1">Abbrechen</button>' +
    '<button class="knopf" data-action="manuell-speichern" style="flex:1">Hinzufügen</button></div>'
  );
}

/* ---------- Aktionen ---------- */

function artikelSpeichern() {
  var name = document.getElementById('a-name').value.trim();
  if (!name) { toast('Bitte einen Namen eingeben', true); return; }
  var daten = {
    name: name,
    kategorie: document.getElementById('a-kategorie').value,
    lagerort: document.getElementById('a-lagerort').value,
    einheit: document.getElementById('a-einheit').value,
    soll: Math.max(0, parseZahl(document.getElementById('a-soll').value)),
    preis: Math.max(0, parseZahl(document.getElementById('a-preis').value)),
    pack: Math.max(0, parseZahl(document.getElementById('a-pack').value)) || 1,
    chargen: dialog.chargenKopie
  };
  if (dialog.artikelId) {
    var a = artikelById(dialog.artikelId);
    if (a) { Object.keys(daten).forEach(function (k) { a[k] = daten[k]; }); }
  } else {
    daten.id = 'eig-' + Date.now();
    daten.standard = false;
    daten.mhdMonate = 12;
    daten.stichwoerter = [name.toLowerCase()];
    daten.nicht = [];
    state.artikel.push(daten);
  }
  speichern();
  dialogSchliessen();
  render();
  toast('Artikel gespeichert ✓');
}

document.addEventListener('click', function (ev) {
  var ziel = ev.target.closest('[data-action]');
  var nav = ev.target.closest('.bottomnav button');
  if (nav) { zeigeView(nav.getAttribute('data-view')); return; }
  if (ev.target.id === 'btn-einstellungen') { zeigeView('einstellungen'); return; }
  if (ev.target.id === 'btn-update') { window.location.reload(); return; }
  if (!ziel) return;
  var action = ziel.getAttribute('data-action');
  var id = ziel.getAttribute('data-id');

  if (action === 'goto') zeigeView(ziel.getAttribute('data-view'));
  else if (action === 'plus') oeffneChargeDialog(id, 'plus');
  else if (action === 'minus') {
    var a = artikelById(id);
    if (a && L.istBerechnen(a) > 0) {
      a.chargen = L.fifoAbbuchen(a.chargen, a.pack || 1);
      speichern(); render();
      toast('Entnahme gebucht (älteste Charge zuerst)');
    }
  }
  else if (action === 'open-artikel') oeffneArtikelDialog(id);
  else if (action === 'neu-artikel') oeffneArtikelDialog(null);
  else if (action === 'gekauft') {
    var art = artikelById(id);
    if (art) {
      var vorschlag = L.kaufVorschlaege([art], angeboteDaten.angebote, einst(), heuteIso())[0];
      var menge = art.pack;
      if (vorschlag && vorschlag.angebot && vorschlag.angebot.packungen) {
        var ang = vorschlag.angebot.angebot;
        var faktor = (ang.einheit === 'kg' || ang.einheit === 'l') ? 1 : (ang.einheit === 'g' || ang.einheit === 'ml') ? 0.001 : 1;
        if (L.einheitFamilie(ang.einheit) === L.einheitFamilie(art.einheit)) {
          menge = Math.round(vorschlag.angebot.packungen * ang.menge * faktor * 100) / 100;
        }
      } else if (vorschlag) {
        menge = vorschlag.fehlt;
      }
      oeffneChargeDialog(id, 'gekauft', menge);
    }
  }
  else if (action === 'manuell-neu') oeffneManuellDialog();
  else if (action === 'manuell-loeschen') {
    state.manuell = state.manuell.filter(function (m) { return m.id !== id; });
    speichern(); render();
  }
  else if (action === 'dialog-zu') dialogSchliessen();
  else if (action === 'dialog-decke') { if (ev.target === ziel) dialogSchliessen(); }
  else if (action === 'charge-speichern') {
    var artikel = artikelById(dialog.artikelId);
    var menge = parseZahl(document.getElementById('d-menge').value);
    var mhd = document.getElementById('d-mhd').value || null;
    if (artikel && menge > 0) {
      var modus = dialog.modus;
      artikel.chargen = L.chargeHinzufuegen(artikel.chargen, menge, mhd);
      speichern(); dialogSchliessen(); render();
      toast(modus === 'gekauft' ? 'Gekauft und eingelagert ✓' : 'Bestand hinzugefügt ✓');
    } else {
      toast('Bitte eine Menge größer 0 eingeben', true);
    }
  }
  else if (action === 'dialog-charge-add') {
    var cm = parseZahl(document.getElementById('a-cmenge').value);
    var cmhd = document.getElementById('a-cmhd').value || null;
    if (cm > 0) {
      dialog.chargenKopie = L.chargeHinzufuegen(dialog.chargenKopie, cm, cmhd);
      document.getElementById('dialog-chargen').innerHTML = chargenListeHtml(dialog.chargenKopie);
    } else toast('Bitte eine Menge größer 0 eingeben', true);
  }
  else if (action === 'dialog-charge-loeschen') {
    dialog.chargenKopie.splice(parseInt(ziel.getAttribute('data-idx'), 10), 1);
    document.getElementById('dialog-chargen').innerHTML = chargenListeHtml(dialog.chargenKopie);
  }
  else if (action === 'artikel-speichern') artikelSpeichern();
  else if (action === 'artikel-loeschen') {
    if (!dialog.loeschBestaetigung) {
      dialog.loeschBestaetigung = true;
      ziel.textContent = 'Wirklich löschen? Nochmal tippen';
      ziel.classList.add('knopf-gefahr');
      return;
    }
    var loesch = artikelById(dialog.artikelId);
    if (loesch && loesch.standard) state.entfernteStandard.push(loesch.id);
    state.artikel = state.artikel.filter(function (x) { return x.id !== dialog.artikelId; });
    speichern(); dialogSchliessen(); render();
    toast('Artikel gelöscht');
  }
  else if (action === 'manuell-speichern') {
    var text = document.getElementById('m-text').value.trim();
    if (!text) { toast('Bitte Text eingeben', true); return; }
    state.manuell.push({ id: 'm-' + Date.now(), text: text, erledigt: false });
    speichern(); dialogSchliessen(); render();
    toast('Eintrag hinzugefügt ✓');
  }
  else if (action === 'export') {
    var json = JSON.stringify(state, null, 2);
    document.getElementById('export-bereich').innerHTML =
      '<div class="feld" style="margin-top:11px"><label>Export-JSON (markieren & kopieren)</label><textarea id="export-text" readonly>' + esc(json) + '</textarea></div>';
    try {
      var blob = new Blob([json], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url; link.download = 'chantis-lager-export.json';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    } catch (e) { /* Download nicht möglich – Textfeld bleibt */ }
    toast('Export erstellt ✓');
  }
  else if (action === 'import') {
    var text = document.getElementById('import-text').value.trim();
    if (!text) { toast('Bitte zuerst das JSON einfügen', true); return; }
    try {
      var neu = JSON.parse(text);
      if (!neu || !Array.isArray(neu.artikel) || !neu.einstellungen) throw new Error('Format');
      neu.plan = neu.plan || {}; neu.manuell = neu.manuell || []; neu.entfernteStandard = neu.entfernteStandard || [];
      state = startdatenZusammenfuehren(neu);
      speichern(); render();
      toast('Import erfolgreich ✓');
    } catch (e) {
      toast('Import fehlgeschlagen – ungültiges JSON', true);
    }
  }
  else if (action === 'reset') {
    if (!ziel.dataset.bestaetigt) {
      ziel.dataset.bestaetigt = '1';
      ziel.textContent = 'Wirklich alles löschen? Nochmal tippen';
      return;
    }
    state = leererZustand();
    state.seedVersion = L.STARTDATEN_VERSION;
    speichern(); render(); zeigeView('start');
    toast('App zurückgesetzt');
  }
  else if (action === 'update-suchen') pruefeUpdate(true);
});

document.addEventListener('change', function (ev) {
  var planId = ev.target.getAttribute && ev.target.getAttribute('data-plan');
  if (planId) {
    state.plan[planId] = ev.target.checked;
    speichern(); render();
    return;
  }
  var manuellId = ev.target.getAttribute && ev.target.getAttribute('data-manuell-check');
  if (manuellId) {
    state.manuell.forEach(function (m) { if (m.id === manuellId) m.erledigt = ev.target.checked; });
    speichern(); render();
  }
});

/* ---------- Angebote & Update-Prüfung ---------- */

function ladeAngebote() {
  if (typeof fetch === 'undefined') return;
  fetch('angebote.json', { cache: 'no-cache' })
    .then(function (r) { return r.json(); })
    .then(function (daten) {
      if (daten && Array.isArray(daten.angebote)) {
        angeboteDaten = { angebote: daten.angebote, stand: daten.stand || null };
        render();
      }
    })
    .catch(function () { /* offline: letzte Anzeige bleibt */ });
}

function pruefeUpdate(manuell) {
  if (typeof fetch === 'undefined') { if (manuell) toast('Update-Prüfung hier nicht möglich', true); return; }
  fetch('version.json?ts=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { return r.json(); })
    .then(function (daten) {
      if (daten && daten.version && vergleicheVersion(daten.version, APP_VERSION) > 0) {
        document.getElementById('update-banner').classList.remove('versteckt');
        einstStatus = 'Neue Version ' + daten.version + ' verfügbar – Banner oben antippen.';
      } else if (manuell) {
        einstStatus = 'Kein Update gefunden – Version ' + APP_VERSION + ' ist aktuell.';
        toast('Du hast die neueste Version ✓');
      }
      if (manuell) renderEinstellungen();
    })
    .catch(function () {
      if (manuell) { einstStatus = 'Update-Prüfung fehlgeschlagen (offline?).'; renderEinstellungen(); toast('Update-Prüfung fehlgeschlagen', true); }
    });
}

/* ---------- Start ---------- */

laden();
render();
ladeAngebote();
pruefeUpdate(false);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(function () { /* ohne SW läuft die App trotzdem */ });
}

document.addEventListener('visibilitychange', function () {
  if (!document.hidden) { render(); pruefeUpdate(false); }
});
