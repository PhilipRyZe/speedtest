import SpeedTest from "./speedtest-lib.js";

const $ = (id) => document.getElementById(id);
const istZahl = (x) => typeof x === "number" && Number.isFinite(x);

/* ---------- Dark Mode ---------- */

$("dark-toggle").addEventListener("click", () => {
  const an = !document.documentElement.classList.contains("dark-mode");
  document.documentElement.classList.toggle("dark-mode", an);
  $("dark-toggle").setAttribute("aria-pressed", String(an));
  try { localStorage.setItem("speedtest-dark", an ? "1" : "0"); } catch {}
});
$("dark-toggle").setAttribute(
  "aria-pressed",
  String(document.documentElement.classList.contains("dark-mode"))
);

/* ---------- Reiter ---------- */

const reiter = { speedtest: $("tab-speedtest"), ip: $("tab-ip") };
const felder = { speedtest: $("panel-speedtest"), ip: $("panel-ip") };
let ipGeladen = false;

function zeigeReiter(name) {
  for (const k of Object.keys(reiter)) {
    const aktiv = k === name;
    reiter[k].setAttribute("aria-selected", String(aktiv));
    reiter[k].tabIndex = aktiv ? 0 : -1;
    felder[k].hidden = !aktiv;
  }
  history.replaceState(null, "", name === "ip" ? "#ip" : location.pathname + location.search);
  if (name === "ip" && !ipGeladen) ladeIp();
}

for (const k of Object.keys(reiter)) {
  reiter[k].addEventListener("click", () => zeigeReiter(k));
  reiter[k].addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const ziel = k === "speedtest" ? "ip" : "speedtest";
      zeigeReiter(ziel);
      reiter[ziel].focus();
    }
  });
}

/* ---------- Anzeige-Hilfen ---------- */

function format(v) {
  const stellen = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return v.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
}

function formatMs(v) {
  const stellen = v >= 10 ? 0 : 1;
  return v.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
}

/* ---------- Tacho ---------- */

const fuellung = $("gauge-fill");
const gaugeZahl = $("gauge-zahl");
const wenigBewegung = matchMedia("(prefers-reduced-motion: reduce)").matches;
let ziel = 0;
let angezeigt = 0;
let animation = null;

// Logarithmische Skala: 0 bis 1000 Mbit/s
function skala(v) {
  return Math.min(1, Math.log10(1 + Math.max(0, v)) / Math.log10(1001));
}

function zeichneGauge() {
  const anteil = skala(angezeigt);
  gaugeZahl.textContent = format(angezeigt);
  fuellung.style.strokeDashoffset = String(100 - anteil * 100);
  fuellung.style.opacity = anteil > 0.002 ? "1" : "0";
}

function schritt() {
  angezeigt += (ziel - angezeigt) * 0.18;
  if (Math.abs(ziel - angezeigt) < Math.max(0.05, ziel * 0.002)) angezeigt = ziel;
  zeichneGauge();
  animation = angezeigt === ziel ? null : requestAnimationFrame(schritt);
}

function setzeGauge(wert) {
  ziel = wert;
  if (wenigBewegung) {
    angezeigt = ziel;
    zeichneGauge();
  } else if (!animation) {
    animation = requestAnimationFrame(schritt);
  }
}

function gaugeNullen() {
  if (animation) cancelAnimationFrame(animation);
  animation = null;
  ziel = 0;
  angezeigt = 0;
  zeichneGauge();
}

/* ---------- Speedtest ---------- */

const startKnopf = $("start");
const phase = (text) => { $("phase").textContent = text; };
let laufId = 0;
let aktuellerTest = null;

function werteNullen() {
  for (const id of ["v-down", "v-up", "v-ping", "v-jitter"]) $(id).textContent = "–";
  $("fehler").hidden = true;
  gaugeNullen();
}

function setzeLaeuft(laeuft) {
  startKnopf.classList.toggle("laeuft", laeuft);
  startKnopf.textContent = laeuft ? "Abbrechen" : "Nochmal testen";
}

function aktualisiere(s, typ) {
  if (istZahl(s.latency)) $("v-ping").textContent = formatMs(s.latency);
  if (istZahl(s.jitter)) $("v-jitter").textContent = formatMs(s.jitter);
  if (istZahl(s.download)) $("v-down").textContent = format(s.download / 1e6);
  if (istZahl(s.upload)) $("v-up").textContent = format(s.upload / 1e6);

  if (typ === "download" && istZahl(s.download)) {
    phase("Download");
    setzeGauge(s.download / 1e6);
  } else if (typ === "upload" && istZahl(s.upload)) {
    phase("Upload");
    setzeGauge(s.upload / 1e6);
  } else if (typ === "latency") {
    phase("Ping");
  }
}

function starten() {
  const id = ++laufId;
  werteNullen();
  setzeLaeuft(true);
  phase("Test startet …");

  const test = new SpeedTest({ autoStart: false });
  aktuellerTest = test;

  test.onResultsChange = ({ type }) => {
    if (id !== laufId) return;
    aktualisiere(test.results.getSummary(), type);
  };

  test.onFinish = (ergebnis) => {
    if (id !== laufId) return;
    const s = ergebnis.getSummary();
    aktuellerTest = null;
    setzeLaeuft(false);
    aktualisiere(s, "ende");
    if (!istZahl(s.download) && !istZahl(s.upload)) {
      phase("Fehlgeschlagen");
      $("fehler").hidden = false;
      return;
    }
    if (istZahl(s.download)) setzeGauge(s.download / 1e6);
    phase("Fertig");
  };

  test.onError = (fehler) => {
    if (id !== laufId) return;
    console.warn("Speedtest-Fehler:", fehler);
  };

  test.play();
}

function abbrechen() {
  laufId++;
  if (aktuellerTest) aktuellerTest.pause();
  aktuellerTest = null;
  setzeLaeuft(false);
  phase("Abgebrochen");
}

startKnopf.addEventListener("click", () => {
  if (aktuellerTest) abbrechen();
  else starten();
});

/* ---------- Meine IP ---------- */

function setzeText(id, text) {
  $(id).textContent = text || "unbekannt";
}

async function ladeIp() {
  ipGeladen = true;
  try {
    const antwort = await fetch("/api/ip", { cache: "no-store" });
    if (!antwort.ok) throw new Error("HTTP " + antwort.status);
    const d = await antwort.json();

    $("ip-adresse").textContent = d.ip;
    $("ip-kopieren").disabled = false;
    $("ip-fehler").hidden = true;

    let land = d.land;
    try {
      land = new Intl.DisplayNames(["de"], { type: "region" }).of(d.land) || d.land;
    } catch {}

    setzeText("ip-provider", d.provider);
    setzeText("ip-asn", d.asn ? "AS" + d.asn : null);
    setzeText("ip-ort", [d.stadt, d.region].filter(Boolean).join(", "));
    setzeText("ip-land", land);
    setzeText("ip-zeitzone", d.zeitzone);
    setzeText("ip-verbindung", [d.protokoll, d.tls].filter(Boolean).join(", "));
    setzeText("ip-standort", d.standort);
  } catch (fehler) {
    console.warn("IP-Abfrage fehlgeschlagen:", fehler);
    ipGeladen = false;
    $("ip-adresse").textContent = "Nicht verfügbar";
    $("ip-fehler").hidden = false;
  }
}

$("ip-kopieren").addEventListener("click", async () => {
  const knopf = $("ip-kopieren");
  try {
    await navigator.clipboard.writeText($("ip-adresse").textContent);
    knopf.textContent = "Kopiert";
  } catch {
    knopf.textContent = "Nicht möglich";
  }
  setTimeout(() => { knopf.textContent = "Kopieren"; }, 1500);
});

/* ---------- Start ---------- */

startKnopf.textContent = "Test starten";
zeigeReiter(location.hash === "#ip" ? "ip" : "speedtest");
