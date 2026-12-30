/* Chantis Lager – reine Logik + Startdaten (ohne DOM, in Node testbar).
   Quellen der Soll-Mengen: BLE-Vorratstabelle / BBK, linear auf 90 Tage hochgerechnet
   (Recherche vom 30.12.2026). Haferflocken sind durch Grieß, Knäckebrot und mehr Mehl
   ersetzt – Chanti mag keine Haferflocken. */
'use strict';

var SCHWELLE_PROZENT = 50;   /* Chantis Regel: unter 50 % Bestand -> auf die Einkaufsliste */
var SCHWELLE_TAGE = 45;      /* Chantis Regel: unter 45 Tagen Reichweite (1,5 Monate) -> kaufen */
var MHD_ROT_TAGE = 30;       /* MHD-Ampel: rot = abgelaufen oder < 30 Tage */
var MHD_GELB_TAGE = 90;      /* MHD-Ampel: gelb = 30–90 Tage, grün = > 90 Tage */
var STARTDATEN_VERSION = 1;

var KATEGORIEN = ['Getreide & Basis', 'Konserven & Protein', 'Gemüse & Obst', 'Milch & Fette', 'Wasser', 'Sonstiges & Genuss', 'Hygiene-Vorrat'];
var LEBENSMITTEL_KATEGORIEN = ['Getreide & Basis', 'Konserven & Protein', 'Gemüse & Obst', 'Milch & Fette', 'Sonstiges & Genuss'];
var LAGERORTE = ['Keller', 'Speiseschrank', 'Wohnung'];
var EINHEITEN = ['kg', 'l', 'Stück', 'Rollen', 'Packungen'];

/* soll = Menge für 90 Tage / 1 Person. preis = ca. Normalpreis (Eigenmarke) pro Einheit in Euro.
   pack = übliche Packungsgröße in derselben Einheit. mhdMonate = Richtwert für die MHD-Vorauswahl. */
var STANDARD_ARTIKEL = [
  /* ---------- Getreide & Basis (Ziel laut BLE ≈ 29,7 kg) ---------- */
  { id: 'reis', name: 'Reis (Langkorn, weiß)', kategorie: 'Getreide & Basis', einheit: 'kg', soll: 9, preis: 1.60, pack: 1, lagerort: 'Speiseschrank', mhdMonate: 24, stichwoerter: ['reis'], nicht: ['milchreis', 'reiswaffel', 'reismehl'] },
  { id: 'nudeln', name: 'Nudeln (Hartweizen)', kategorie: 'Getreide & Basis', einheit: 'kg', soll: 9, preis: 1.58, pack: 0.5, lagerort: 'Speiseschrank', mhdMonate: 24, stichwoerter: ['nudeln', 'pasta', 'spaghetti', 'penne', 'fusilli', 'makaroni'], nicht: ['instant', 'chinanudeln', 'glasnudeln'] },
  { id: 'mehl', name: 'Weizenmehl', kategorie: 'Getreide & Basis', einheit: 'kg', soll: 5, preis: 0.75, pack: 1, lagerort: 'Speiseschrank', mhdMonate: 12, stichwoerter: ['mehl', 'weizenmehl'], nicht: ['paniermehl', 'backmischung'] },
  { id: 'griess', name: 'Grieß', kategorie: 'Getreide & Basis', einheit: 'kg', soll: 3, preis: 1.20, pack: 0.5, lagerort: 'Speiseschrank', mhdMonate: 12, stichwoerter: ['grieß', 'griess'], nicht: ['baby'] },
  { id: 'knaeckebrot', name: 'Knäckebrot & Zwieback', kategorie: 'Getreide & Basis', einheit: 'kg', soll: 4, preis: 3.00, pack: 0.25, lagerort: 'Speiseschrank', mhdMonate: 12, stichwoerter: ['knäckebrot', 'knaeckebrot', 'zwieback'], nicht: [] },
  { id: 'kartoffelpueree', name: 'Kartoffelpüree-Pulver', kategorie: 'Getreide & Basis', einheit: 'kg', soll: 1.5, preis: 2.70, pack: 0.25, lagerort: 'Speiseschrank', mhdMonate: 12, stichwoerter: ['kartoffelpüree', 'kartoffelbrei', 'püree', 'pueree'], nicht: ['frisch'] },
  /* ---------- Konserven & Protein (Ziel laut BLE ≈ 10,8 kg) ---------- */
  { id: 'thunfisch', name: 'Thunfisch (Dose)', kategorie: 'Konserven & Protein', einheit: 'Stück', soll: 15, preis: 1.09, pack: 1, lagerort: 'Keller', mhdMonate: 36, stichwoerter: ['thunfisch'], nicht: ['pizza', 'salat', 'aufstrich'], muss: ['dose'] },
  { id: 'fertiggericht-dose', name: 'Fertiggericht in Dose (Ravioli, Eintopf)', kategorie: 'Konserven & Protein', einheit: 'Stück', soll: 10, preis: 1.99, pack: 1, lagerort: 'Keller', mhdMonate: 24, stichwoerter: ['ravioli', 'eintopf', 'gulasch'], nicht: ['frisch', 'tiefkühl'], muss: ['dose'] },
  { id: 'dauerwurst', name: 'Dauerwurst (luftgetrocknet)', kategorie: 'Konserven & Protein', einheit: 'kg', soll: 1, preis: 12.00, pack: 0.25, lagerort: 'Speiseschrank', mhdMonate: 6, stichwoerter: ['dauerwurst', 'salami'], nicht: ['aufschnitt', 'streich', 'frisch'] },
  { id: 'volleipulver', name: 'Volleipulver', kategorie: 'Konserven & Protein', einheit: 'kg', soll: 1, preis: 12.00, pack: 0.5, lagerort: 'Speiseschrank', mhdMonate: 24, stichwoerter: ['eipulver', 'volleipulver'], nicht: [] },
  /* ---------- Gemüse & Obst (Ziele laut BLE ≈ 36 kg + 22,5 kg) ---------- */
  { id: 'linsen', name: 'Linsen, getrocknet', kategorie: 'Gemüse & Obst', einheit: 'kg', soll: 4, preis: 1.80, pack: 0.5, lagerort: 'Speiseschrank', mhdMonate: 18, stichwoerter: ['linsen'], nicht: ['eintopf', 'suppe', 'dose'] },
  { id: 'bohnen-trocken', name: 'Bohnen & Kichererbsen, getrocknet', kategorie: 'Gemüse & Obst', einheit: 'kg', soll: 3, preis: 2.00, pack: 0.5, lagerort: 'Speiseschrank', mhdMonate: 18, stichwoerter: ['bohnen', 'kichererbsen'], nicht: ['kaffee', 'eintopf', 'dose', 'frisch'] },
  { id: 'gemuesekonserven', name: 'Gemüsekonserven (Dose)', kategorie: 'Gemüse & Obst', einheit: 'Stück', soll: 24, preis: 0.89, pack: 1, lagerort: 'Keller', mhdMonate: 24, stichwoerter: ['erbsen', 'mais', 'möhren', 'karotten'], nicht: ['frisch', 'tiefkühl', 'baby'], muss: ['dose'] },
  { id: 'tomatenkonserven', name: 'Tomatenkonserven (Dose)', kategorie: 'Gemüse & Obst', einheit: 'Stück', soll: 10, preis: 0.59, pack: 1, lagerort: 'Keller', mhdMonate: 24, stichwoerter: ['tomaten', 'passata'], nicht: ['frisch', 'ketchup', 'tomatenmark', 'tomatensaft', 'suppe'], muss: ['dose'] },
  { id: 'obstkonserven', name: 'Obstkonserven (Dose)', kategorie: 'Gemüse & Obst', einheit: 'Stück', soll: 8, preis: 1.49, pack: 1, lagerort: 'Keller', mhdMonate: 12, stichwoerter: ['pfirsich', 'birne', 'mandarine', 'fruchtcocktail'], nicht: ['frisch', 'saft', 'joghurt'], muss: ['dose'] },
  { id: 'trockenobst', name: 'Trockenobst (Rosinen, Pflaumen)', kategorie: 'Gemüse & Obst', einheit: 'kg', soll: 2, preis: 6.00, pack: 0.25, lagerort: 'Speiseschrank', mhdMonate: 9, stichwoerter: ['rosinen', 'trockenobst', 'pflaumen', 'aprikosen'], nicht: ['saft', 'tomaten'] },
  { id: 'nuesse', name: 'Nüsse & Erdnüsse', kategorie: 'Gemüse & Obst', einheit: 'kg', soll: 2, preis: 7.00, pack: 0.25, lagerort: 'Speiseschrank', mhdMonate: 9, stichwoerter: ['nüsse', 'nuesse', 'erdnüsse', 'erdnuesse', 'haselnüsse', 'mandeln', 'cashew'], nicht: ['nougat', 'schoko', 'gebrannt'] },
  /* ---------- Milch & Fette (Ziele laut BLE ≈ 22,5 kg + 3 kg) ---------- */
  { id: 'h-milch', name: 'H-Milch (1-l-Packung)', kategorie: 'Milch & Fette', einheit: 'l', soll: 15, preis: 1.15, pack: 1, lagerort: 'Keller', mhdMonate: 5, stichwoerter: ['h-milch', 'haltbare milch', 'milch'], nicht: ['frisch', 'hafer', 'soja', 'sojadrink', 'sojamilch', 'mandel', 'schoko', 'kondens'] },
  { id: 'milchpulver', name: 'Vollmilchpulver', kategorie: 'Milch & Fette', einheit: 'kg', soll: 1.5, preis: 9.00, pack: 0.5, lagerort: 'Speiseschrank', mhdMonate: 18, stichwoerter: ['milchpulver'], nicht: [] },
  { id: 'oel', name: 'Speiseöl (Raps / Sonnenblume)', kategorie: 'Milch & Fette', einheit: 'l', soll: 3, preis: 1.99, pack: 1, lagerort: 'Keller', mhdMonate: 12, stichwoerter: ['rapsöl', 'rapsoel', 'sonnenblumenöl', 'sonnenblumenoel', 'speiseöl', 'speiseoel'], nicht: ['oliven', 'trüffel', 'motor'] },
  { id: 'erdnussbutter', name: 'Erdnussbutter', kategorie: 'Milch & Fette', einheit: 'kg', soll: 1, preis: 5.00, pack: 0.35, lagerort: 'Speiseschrank', mhdMonate: 18, stichwoerter: ['erdnussbutter', 'erdnusscreme'], nicht: [] },
  /* ---------- Wasser (Ziel laut BBK: 2 l pro Tag -> 180 l) ---------- */
  { id: 'wasser', name: 'Mineralwasser (PET-Flasche 1,5 l)', kategorie: 'Wasser', einheit: 'l', soll: 180, preis: 0.20, pack: 1.5, lagerort: 'Keller', mhdMonate: 12, stichwoerter: ['mineralwasser', 'tafelwasser', 'wasser'], nicht: ['heilwasser', 'aromatisiert', 'energy'] },
  /* ---------- Sonstiges & Genuss ---------- */
  { id: 'zucker', name: 'Zucker', kategorie: 'Sonstiges & Genuss', einheit: 'kg', soll: 2, preis: 1.10, pack: 1, lagerort: 'Speiseschrank', mhdMonate: 60, stichwoerter: ['zucker'], nicht: ['gelier', 'zuckerfrei', 'stevia', 'puder', 'süßstoff', 'suessstoff'] },
  { id: 'honig', name: 'Honig', kategorie: 'Sonstiges & Genuss', einheit: 'kg', soll: 1, preis: 5.98, pack: 0.5, lagerort: 'Speiseschrank', mhdMonate: 36, stichwoerter: ['honig'], nicht: ['melone', 'senf', 'schinken'] },
  { id: 'salz', name: 'Salz', kategorie: 'Sonstiges & Genuss', einheit: 'kg', soll: 1, preis: 0.78, pack: 0.5, lagerort: 'Speiseschrank', mhdMonate: 60, stichwoerter: ['salz', 'speisesalz', 'jodsalz'], nicht: ['badesalz', 'salzstangen', 'brezel'] },
  { id: 'marmelade', name: 'Marmelade / Konfitüre', kategorie: 'Sonstiges & Genuss', einheit: 'Stück', soll: 2, preis: 1.29, pack: 1, lagerort: 'Speiseschrank', mhdMonate: 12, stichwoerter: ['marmelade', 'konfitüre', 'konfituere', 'fruchtaufstrich'], nicht: [] },
  { id: 'schokolade', name: 'Schokolade', kategorie: 'Sonstiges & Genuss', einheit: 'kg', soll: 1, preis: 8.90, pack: 0.1, lagerort: 'Speiseschrank', mhdMonate: 12, stichwoerter: ['schokolade'], nicht: ['trinkschokolade', 'kakaopulver', 'adventskalender', 'schokoriegel'] },
  { id: 'kaffee', name: 'Kaffee, gemahlen', kategorie: 'Sonstiges & Genuss', einheit: 'kg', soll: 1, preis: 13.00, pack: 0.5, lagerort: 'Speiseschrank', mhdMonate: 12, stichwoerter: ['kaffee'], nicht: ['pads', 'kapseln', 'eiskaffee', 'bohnen', 'entkoffeiniert'] },
  { id: 'gewuerze', name: 'Gewürze & Brühe (Grundset)', kategorie: 'Sonstiges & Genuss', einheit: 'Stück', soll: 1, preis: 10.00, pack: 1, lagerort: 'Speiseschrank', mhdMonate: 24, stichwoerter: ['gemüsebrühe', 'gemuesebruehe', 'brühe', 'bruehe'], nicht: [] },
  /* ---------- Hygiene-Vorrat (90-Tage-Richtwerte) ---------- */
  { id: 'toilettenpapier', name: 'Toilettenpapier', kategorie: 'Hygiene-Vorrat', einheit: 'Rollen', soll: 30, preis: 0.45, pack: 10, lagerort: 'Wohnung', mhdMonate: 60, stichwoerter: ['toilettenpapier', 'klopapier'], nicht: [] },
  { id: 'seife', name: 'Seife / Duschgel', kategorie: 'Hygiene-Vorrat', einheit: 'Stück', soll: 6, preis: 0.80, pack: 1, lagerort: 'Wohnung', mhdMonate: 36, stichwoerter: ['seife', 'duschgel'], nicht: ['geschirr', 'spül', 'spuel'] },
  { id: 'zahnpasta', name: 'Zahnpasta', kategorie: 'Hygiene-Vorrat', einheit: 'Stück', soll: 4, preis: 0.95, pack: 1, lagerort: 'Wohnung', mhdMonate: 24, stichwoerter: ['zahnpasta', 'zahncreme'], nicht: [] },
  { id: 'muellbeutel', name: 'Müllbeutel', kategorie: 'Hygiene-Vorrat', einheit: 'Packungen', soll: 3, preis: 1.50, pack: 1, lagerort: 'Wohnung', mhdMonate: 60, stichwoerter: ['müllbeutel', 'muellbeutel', 'abfallbeutel'], nicht: [] },
  { id: 'kuechenpapier', name: 'Küchenpapier', kategorie: 'Hygiene-Vorrat', einheit: 'Rollen', soll: 8, preis: 0.70, pack: 4, lagerort: 'Wohnung', mhdMonate: 60, stichwoerter: ['küchenpapier', 'kuechenpapier', 'küchenrolle', 'haushaltspapier'], nicht: [] },
  { id: 'waschmittel', name: 'Waschmittel', kategorie: 'Hygiene-Vorrat', einheit: 'Packungen', soll: 2, preis: 5.00, pack: 1, lagerort: 'Wohnung', mhdMonate: 24, stichwoerter: ['waschmittel'], nicht: ['weichspüler', 'weichspueler'] },
  { id: 'desinfektion', name: 'Desinfektionsmittel', kategorie: 'Hygiene-Vorrat', einheit: 'Stück', soll: 2, preis: 2.50, pack: 1, lagerort: 'Wohnung', mhdMonate: 24, stichwoerter: ['desinfektion', 'desinfektionsmittel'], nicht: [] },
  { id: 'feuchttuecher', name: 'Feuchttücher', kategorie: 'Hygiene-Vorrat', einheit: 'Packungen', soll: 4, preis: 1.00, pack: 1, lagerort: 'Wohnung', mhdMonate: 24, stichwoerter: ['feuchttücher', 'feuchttuecher'], nicht: [] }
];

/* Überlebensplan nach BBK-Kategorien. Keine persönlichen Medikamente (Chantis Vorgabe) –
   nur die allgemeine Hausapotheke. */
var PLAN_KATEGORIEN = [
  { id: 'plan-wasser', name: '💧 Wasser & Aufbereitung', punkte: [
    { id: 'filter', text: 'Hohlfaser-Wasserfilter (z. B. Sawyer / LifeStraw)' },
    { id: 'tabletten', text: 'Wasserentkeimungs-Tabletten (z. B. Micropur)' },
    { id: 'kanister', text: 'Lebensmittelechte Kanister (10–20 l), mit Datum beschriftet' },
    { id: 'abkochen', text: 'Abkochen möglich (Kocher + Brennstoff vorhanden)' }
  ] },
  { id: 'plan-kochen', name: '🔥 Kochen ohne Strom', warnung: '⚠ Achtung: Niemals mit Holzkohlegrill in der Wohnung kochen oder heizen – Kohlenmonoxid-Gefahr! Gaskocher nur mit Lüftung und nie unbeaufsichtigt.', punkte: [
    { id: 'kocher', text: 'Camping-/Gaskocher oder Spirituskocher' },
    { id: 'brennstoff', text: 'Brennstoff-Vorrat (Gaskartuschen oder 2–3 l Spiritus)' },
    { id: 'feuer', text: 'Feuerzeug & Streichhölzer (mehrfach vorhanden)' }
  ] },
  { id: 'plan-licht', name: '🔦 Licht, Wärme & Info', punkte: [
    { id: 'radio', text: 'Kurbel-/Batterieradio' },
    { id: 'lampe', text: 'Taschenlampe + Reservebatterien' },
    { id: 'kerzen', text: 'Kerzen / Teelichter' },
    { id: 'powerbank', text: 'Powerbank (geladen)' },
    { id: 'decken', text: 'Warme Decken / Schlafsack' }
  ] },
  { id: 'plan-hygiene', name: '🧼 Hygiene (Ausrüstung)', punkte: [
    { id: 'toilette', text: 'Campingtoilette oder Eimer-System + Beutel' },
    { id: 'handschuhe', text: 'Haushaltshandschuhe' },
    { id: 'einweg', text: 'Einweggeschirr & -besteck (spart Spülwasser)' }
  ] },
  { id: 'plan-gesundheit', name: '🩹 Gesundheit (Hausapotheke)', punkte: [
    { id: 'verband', text: 'DIN-Verbandskasten' },
    { id: 'schmerzmittel', text: 'Schmerzmittel (allgemein)' },
    { id: 'wunddesinfektion', text: 'Haut- & Wunddesinfektionsmittel' },
    { id: 'thermometer', text: 'Fieberthermometer' },
    { id: 'durchfall', text: 'Mittel gegen Durchfall & Erkältung' }
  ] },
  { id: 'plan-dokumente', name: '🗂 Dokumente & Geld', punkte: [
    { id: 'mappe', text: 'Dokumentenmappe (wasserfest, Kopien aller wichtigen Unterlagen)' },
    { id: 'bargeld', text: 'Bargeld in kleinen Scheinen & Münzen (ca. doppelter Wocheneinkauf)' },
    { id: 'nummern', text: 'Wichtige Telefonnummern auf Papier' },
    { id: 'usb', text: 'Dokumenten-Scans auf USB-Stick' }
  ] },
  { id: 'plan-brand', name: '🧯 Brandschutz & Notgepäck', punkte: [
    { id: 'loescher', text: 'Feuerlöscher oder Löschdecke' },
    { id: 'rucksack', text: 'Notfallrucksack gepackt (Kleidung, Schlafsack, Lampe)' },
    { id: 'loeschwasser', text: 'Wassereimer / Löschwasser-Behälter bereit' }
  ] }
];

/* ---------------- Berechnungen ---------------- */

function runde2(x) { return Math.round(x * 100) / 100; }

function istBerechnen(artikel) {
  var summe = 0;
  (artikel.chargen || []).forEach(function (c) { summe += Number(c.menge) || 0; });
  return runde2(summe);
}

function sollEffektiv(artikel, einst) {
  var personen = (einst && Number(einst.personen) > 0) ? Number(einst.personen) : 1;
  return runde2((Number(artikel.soll) || 0) * personen);
}

function prozentVon(ist, soll) {
  if (!soll || soll <= 0) return 100;
  return (ist / soll) * 100;
}

/* Reichweite eines Artikels in Tagen: Ist ÷ (Soll ÷ Ziel-Tage) */
function reichweiteTage(artikel, einst) {
  var ziel = (einst && Number(einst.zielTage) > 0) ? Number(einst.zielTage) : 90;
  var soll = sollEffektiv(artikel, einst);
  if (soll <= 0) return ziel;
  return Math.round((istBerechnen(artikel) / soll) * ziel * 10) / 10;
}

function tageZwischen(vonIso, bisIso) {
  var a = new Date(vonIso + 'T00:00:00Z').getTime();
  var b = new Date(bisIso + 'T00:00:00Z').getTime();
  return Math.round((b - a) / 86400000);
}

function mhdAmpel(mhdIso, heuteIso) {
  if (!mhdIso) return 'keine';
  var tage = tageZwischen(heuteIso, mhdIso);
  if (tage < MHD_ROT_TAGE) return 'rot';
  if (tage <= MHD_GELB_TAGE) return 'gelb';
  return 'gruen';
}

function naechstesMhd(artikel) {
  var bestes = null;
  (artikel.chargen || []).forEach(function (c) {
    if ((Number(c.menge) || 0) > 0 && c.mhd) {
      if (!bestes || c.mhd < bestes) bestes = c.mhd;
    }
  });
  return bestes;
}

function artikelAmpel(artikel, heuteIso) {
  if (istBerechnen(artikel) <= 0) return 'keine';
  var mhd = naechstesMhd(artikel);
  if (!mhd) return 'keine';
  return mhdAmpel(mhd, heuteIso);
}

function mhdWarnungen(artikelListe, heuteIso) {
  var liste = [];
  artikelListe.forEach(function (a) {
    var mhd = naechstesMhd(a);
    if (!mhd) return;
    var tage = tageZwischen(heuteIso, mhd);
    if (tage < MHD_ROT_TAGE) liste.push({ artikel: a, mhd: mhd, tage: tage, menge: chargeMengeFuerMhd(a, mhd) });
  });
  liste.sort(function (x, y) { return x.tage - y.tage; });
  return liste;
}

function chargeMengeFuerMhd(artikel, mhdIso) {
  var summe = 0;
  (artikel.chargen || []).forEach(function (c) { if (c.mhd === mhdIso) summe += Number(c.menge) || 0; });
  return runde2(summe);
}

function brauchtKauf(artikel, einst) {
  var ist = istBerechnen(artikel);
  var soll = sollEffektiv(artikel, einst);
  if (soll <= 0) return false;
  return prozentVon(ist, soll) < SCHWELLE_PROZENT || reichweiteTage(artikel, einst) < SCHWELLE_TAGE;
}

function fehlmenge(artikel, einst) {
  return Math.max(0, runde2(sollEffektiv(artikel, einst) - istBerechnen(artikel)));
}

/* FIFO: Entnahme bucht zuerst die Charge mit dem ältesten MHD ab (ohne MHD zuletzt). */
function fifoAbbuchen(chargen, menge) {
  var rest = Number(menge) || 0;
  var sortiert = (chargen || []).map(function (c, i) { return { c: c, i: i }; });
  sortiert.sort(function (a, b) {
    var ma = a.c.mhd || '9999-12-31';
    var mb = b.c.mhd || '9999-12-31';
    if (ma < mb) return -1; if (ma > mb) return 1; return a.i - b.i;
  });
  var ergebnis = (chargen || []).map(function (c) { return { menge: Number(c.menge) || 0, mhd: c.mhd || null }; });
  sortiert.forEach(function (eintrag) {
    if (rest <= 0) return;
    var idx = eintrag.i;
    var weg = Math.min(ergebnis[idx].menge, rest);
    ergebnis[idx].menge = runde2(ergebnis[idx].menge - weg);
    rest = runde2(rest - weg);
  });
  return ergebnis.filter(function (c) { return c.menge > 0; });
}

function chargeHinzufuegen(chargen, menge, mhdIso) {
  var liste = (chargen || []).map(function (c) { return { menge: Number(c.menge) || 0, mhd: c.mhd || null }; });
  var mhd = mhdIso || null;
  for (var i = 0; i < liste.length; i++) {
    if (liste[i].mhd === mhd) { liste[i].menge = runde2(liste[i].menge + (Number(menge) || 0)); return liste; }
  }
  liste.push({ menge: runde2(Number(menge) || 0), mhd: mhd });
  return liste;
}

/* Gruppen-Statistik: Prozent = Mittel der (bei 100 gekappten) Artikel-Prozente,
   Reichweite = Minimum der Artikel-Reichweiten (das schwächste Glied zählt). */
function gruppenStats(artikelListe, einst) {
  var prozente = [];
  var reichweiten = [];
  var schwaechster = null;
  artikelListe.forEach(function (a) {
    var p = Math.min(100, prozentVon(istBerechnen(a), sollEffektiv(a, einst)));
    var r = reichweiteTage(a, einst);
    prozente.push(p);
    reichweiten.push(r);
    if (!schwaechster || r < schwaechster.tage) schwaechster = { name: a.name, tage: r };
  });
  var mittel = prozente.length ? prozente.reduce(function (s, x) { return s + x; }, 0) / prozente.length : 0;
  return {
    prozent: Math.round(mittel),
    reichweite: reichweiten.length ? Math.min.apply(null, reichweiten) : 0,
    schwaechster: schwaechster
  };
}

function gesamtReichweite(alleArtikel, einst) {
  var lebensmittel = alleArtikel.filter(function (a) { return LEBENSMITTEL_KATEGORIEN.indexOf(a.kategorie) >= 0; });
  var wasser = alleArtikel.filter(function (a) { return a.kategorie === 'Wasser'; });
  var lm = gruppenStats(lebensmittel, einst);
  var wa = gruppenStats(wasser, einst);
  var gesamt = Math.min(lm.reichweite, wa.reichweite);
  var schwaechster = (lm.schwaechster && wa.schwaechster)
    ? (lm.schwaechster.tage <= wa.schwaechster.tage ? lm.schwaechster : wa.schwaechster)
    : (lm.schwaechster || wa.schwaechster);
  return { gesamt: gesamt, lebensmittel: lm, wasser: wa, schwaechster: schwaechster };
}

function erstbefuellung(alleArtikel, einst) {
  var sollKosten = 0, aufgebaut = 0;
  alleArtikel.forEach(function (a) {
    var preis = Number(a.preis) || 0;
    var soll = sollEffektiv(a, einst);
    var ist = Math.min(istBerechnen(a), soll);
    sollKosten += soll * preis;
    aufgebaut += ist * preis;
  });
  return {
    sollKosten: runde2(sollKosten),
    aufgebaut: runde2(aufgebaut),
    offen: runde2(sollKosten - aufgebaut),
    prozent: sollKosten > 0 ? Math.round((aufgebaut / sollKosten) * 100) : 0
  };
}

function planFortschritt(planZustand) {
  var gesamt = 0, erledigt = 0;
  PLAN_KATEGORIEN.forEach(function (kat) {
    kat.punkte.forEach(function (p) {
      gesamt += 1;
      if (planZustand && planZustand[p.id]) erledigt += 1;
    });
  });
  return { gesamt: gesamt, erledigt: erledigt, prozent: gesamt ? Math.round((erledigt / gesamt) * 100) : 0 };
}

/* ---------------- Angebots-Abgleich ---------------- */

function falten(s) {
  return String(s || '').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
}

function einheitFamilie(einheit) {
  if (einheit === 'g' || einheit === 'kg') return 'gewicht';
  if (einheit === 'ml' || einheit === 'l') return 'volumen';
  return 'stueck';
}

function inBasis(menge, einheit) {
  if (einheit === 'kg' || einheit === 'l') return (Number(menge) || 0) * 1000;
  return Number(menge) || 0;
}

function faltenTokens(s) {
  return falten(s).split(/[^a-z0-9]+/).filter(function (t) { return t.length > 0; });
}

/* Begriff-Abgleich auf Wort-Ebene statt roher Teilstrings – sonst trifft z. B.
   „Reis" das Wort „P_reis" in „Rouladen (Preis je 100 g)".
   Regeln: Mehrwort-Begriffe müssen als zusammenhängende Token-Folge vorkommen;
   Einwort-Begriffe als ganzes Token oder (ab 5 Zeichen) als Wortanfang/-ende
   (für Komposita wie „Vollmilch", „Bandnudeln", „Kaffeepulver"). */
function begriffTreffer(tokens, begriff) {
  var bTokens = faltenTokens(begriff);
  if (!bTokens.length) return false;
  if (bTokens.length > 1) {
    for (var i = 0; i + bTokens.length <= tokens.length; i++) {
      var ok = true;
      for (var j = 0; j < bTokens.length; j++) {
        if (tokens[i + j] !== bTokens[j]) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }
  var b = bTokens[0];
  return tokens.some(function (t) {
    if (t === b) return true;
    if (b.length >= 5 && (t.indexOf(b) === 0 || t.slice(-b.length) === b)) return true;
    return false;
  });
}

function angebotPasst(artikel, angebot) {
  var tokens = faltenTokens((angebot.produkt || '') + ' ' + ((angebot.stichwoerter || []).join(' ')));
  var verboten = artikel.nicht || [];
  for (var i = 0; i < verboten.length; i++) {
    if (begriffTreffer(tokens, verboten[i])) return false;
  }
  var muss = artikel.muss || [];
  for (var k = 0; k < muss.length; k++) {
    if (!begriffTreffer(tokens, muss[k])) return false;
  }
  var woerter = artikel.stichwoerter || [];
  for (var j = 0; j < woerter.length; j++) {
    if (begriffTreffer(tokens, woerter[j])) return true;
  }
  return false;
}

function angebotGueltig(angebot, heuteIso) {
  if (angebot.gueltigVon && heuteIso < angebot.gueltigVon) return false;
  if (angebot.gueltigBis && heuteIso > angebot.gueltigBis) return false;
  return true;
}

/* Günstigstes passendes Angebot (Preis pro Basiseinheit), inkl. Packungs-Rechnung
   für die fehlende Menge. Null, wenn nichts passt oder Einheiten unvergleichbar sind
   und kein Preisvergleich möglich ist – dann wird das erste passende Angebot als
   reiner Hinweis zurückgegeben (packungen = null). */
function bestesAngebot(artikel, angebote, einst, heuteIso) {
  var familie = einheitFamilie(artikel.einheit);
  var fehlt = fehlmenge(artikel, einst);
  var kandidaten = [];
  (angebote || []).forEach(function (ang) {
    if (!angebotGueltig(ang, heuteIso)) return;
    if (!angebotPasst(artikel, ang)) return;
    var famA = einheitFamilie(ang.einheit);
    var eintrag = { angebot: ang, vergleichbar: famA === familie, proBasis: null, packungen: null, gesamt: null };
    if (eintrag.vergleichbar) {
      var basisMenge = inBasis(ang.menge, ang.einheit);
      if (basisMenge > 0) eintrag.proBasis = ang.preis / basisMenge;
      var fehltBasis = inBasis(fehlt, artikel.einheit);
      var packBasis = inBasis(artikel.pack, artikel.einheit);
      var packungen = null;
      if (basisMenge > 0 && fehltBasis > 0) packungen = Math.ceil(fehltBasis / basisMenge);
      else if (packBasis > 0 && fehlt > 0) packungen = Math.ceil(fehlt / artikel.pack);
      if (packungen !== null) { eintrag.packungen = packungen; eintrag.gesamt = runde2(packungen * ang.preis); }
    }
    kandidaten.push(eintrag);
  });
  if (!kandidaten.length) return null;
  var vergleichbare = kandidaten.filter(function (k) { return k.proBasis !== null; });
  if (vergleichbare.length) {
    vergleichbare.sort(function (a, b) { return a.proBasis - b.proBasis; });
    return vergleichbare[0];
  }
  return kandidaten[0];
}

function kaufVorschlaege(alleArtikel, angebote, einst, heuteIso) {
  var liste = [];
  alleArtikel.forEach(function (a) {
    if (!brauchtKauf(a, einst)) return;
    var fehlt = fehlmenge(a, einst);
    var reich = reichweiteTage(a, einst);
    var treffer = bestesAngebot(a, angebote, einst, heuteIso);
    var status;
    if (treffer) status = 'angebot';
    else if (reich > SCHWELLE_TAGE) status = 'warten';
    else status = 'knapp';
    liste.push({
      artikel: a,
      fehlt: fehlt,
      reichweite: reich,
      prozent: Math.round(prozentVon(istBerechnen(a), sollEffektiv(a, einst))),
      angebot: treffer,
      normalGesamt: runde2(fehlt * (Number(a.preis) || 0)),
      status: status
    });
  });
  /* Angebote zuerst, dann nach Reichweite aufsteigend (knappste zuerst) */
  liste.sort(function (x, y) {
    var sx = x.status === 'angebot' ? 0 : (x.status === 'knapp' ? 1 : 2);
    var sy = y.status === 'angebot' ? 0 : (y.status === 'knapp' ? 1 : 2);
    if (sx !== sy) return sx - sy;
    return x.reichweite - y.reichweite;
  });
  return liste;
}

function sparSumme(vorschlaege) {
  var normal = 0, angebot = 0, anzahl = 0;
  vorschlaege.forEach(function (v) {
    if (v.angebot && v.angebot.gesamt !== null && v.angebot.gesamt !== undefined) {
      normal += v.normalGesamt;
      angebot += v.angebot.gesamt;
      anzahl += 1;
    }
  });
  return { normal: runde2(normal), angebot: runde2(angebot), ersparnis: runde2(normal - angebot), anzahl: anzahl };
}

function mhdVorschlag(heuteIso, monate) {
  var d = new Date(heuteIso + 'T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + (Number(monate) || 12));
  return d.toISOString().slice(0, 10);
}

var LagerLogik = {
  SCHWELLE_PROZENT: SCHWELLE_PROZENT,
  SCHWELLE_TAGE: SCHWELLE_TAGE,
  MHD_ROT_TAGE: MHD_ROT_TAGE,
  MHD_GELB_TAGE: MHD_GELB_TAGE,
  STARTDATEN_VERSION: STARTDATEN_VERSION,
  KATEGORIEN: KATEGORIEN,
  LEBENSMITTEL_KATEGORIEN: LEBENSMITTEL_KATEGORIEN,
  LAGERORTE: LAGERORTE,
  EINHEITEN: EINHEITEN,
  STANDARD_ARTIKEL: STANDARD_ARTIKEL,
  PLAN_KATEGORIEN: PLAN_KATEGORIEN,
  istBerechnen: istBerechnen,
  sollEffektiv: sollEffektiv,
  prozentVon: prozentVon,
  reichweiteTage: reichweiteTage,
  tageZwischen: tageZwischen,
  mhdAmpel: mhdAmpel,
  naechstesMhd: naechstesMhd,
  artikelAmpel: artikelAmpel,
  mhdWarnungen: mhdWarnungen,
  brauchtKauf: brauchtKauf,
  fehlmenge: fehlmenge,
  fifoAbbuchen: fifoAbbuchen,
  chargeHinzufuegen: chargeHinzufuegen,
  gruppenStats: gruppenStats,
  gesamtReichweite: gesamtReichweite,
  erstbefuellung: erstbefuellung,
  planFortschritt: planFortschritt,
  falten: falten,
  faltenTokens: faltenTokens,
  begriffTreffer: begriffTreffer,
  einheitFamilie: einheitFamilie,
  angebotPasst: angebotPasst,
  angebotGueltig: angebotGueltig,
  bestesAngebot: bestesAngebot,
  kaufVorschlaege: kaufVorschlaege,
  sparSumme: sparSumme,
  mhdVorschlag: mhdVorschlag,
  runde2: runde2
};

if (typeof window !== 'undefined') window.LagerLogik = LagerLogik;
if (typeof module !== 'undefined' && module.exports) module.exports = LagerLogik;
