/* ---------- Steuerung ---------- */
const GRAD = Math.PI / 180, ruhe = matchMedia("(prefers-reduced-motion: reduce)"), pause = (ms) => new Promise((r) => setTimeout(r, ms));
/* Pause zwischen zwei Arbeitsschritten: erst weiter, wenn der Browser Zeit hat, spätestens nach 0,12 Sekunden */
const luft = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 120 }) : setTimeout(r, 14)));
/* Sonne und Mond: Höhe und Himmelsrichtung (Grad, 0 Norden, 90 Osten) für Ort und Zeitpunkt, dazu der beleuchtete Teil des Monds. Sonne auf 0,1 Grad, Mond auf etwa 1 Grad genau */
const gestirn = (ms, la, lo) => {
  const d = ms / 864e5 - 10957.5, g = (357.529 + 0.98560028 * d) * GRAD, L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * GRAD, e = 23.439 * GRAD, st = (280.46062 + 360.98564737 * d + lo) * GRAD, p = la * GRAD;
  const ort = (ra, de) => { const H = st - ra; return [Math.asin(Math.sin(p) * Math.sin(de) + Math.cos(p) * Math.cos(de) * Math.cos(H)) / GRAD, (Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(p) - Math.tan(de) * Math.cos(p)) / GRAD + 540) % 360]; };
  const M = (134.963 + 13.064993 * d) * GRAD, F = (93.272 + 13.22935 * d) * GRAD, l = (218.316 + 13.176396 * d + 6.289 * Math.sin(M)) * GRAD, b = 5.128 * Math.sin(F) * GRAD;
  const s = ort(Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), Math.asin(Math.sin(e) * Math.sin(L))), m = ort(Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l)), Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l)));
  return { al: s[0], az: s[1], mal: m[0] - 0.95 * Math.cos(m[0] * GRAD), maz: m[1], mf: (1 - Math.cos(b) * Math.cos(l - L)) / 2 };
};
const strahl = (az, al) => [Math.sin(az * GRAD) * Math.cos(al * GRAD), Math.cos(az * GRAD) * Math.cos(al * GRAD), Math.sin(al * GRAD)];
/* wie hoch ringsum der echte Horizont steht (Grad, je Grad ein Wert) */
const horizont = (D) => { const o = new Float32Array(360), n = D.NS; for (let a = 0; a < 360; a++) { const j = Math.round(a / 360 * n) % n; let m = 0; for (let k = 0; k < D.ringe.length; k++) { const r = D.ringe[k], v = Math.atan((D.fh[k * n + j] - 8 - r * r / 12742000 * 0.87) / r) / GRAD; if (v > m) m = v; } o[a] = m; } return o; };

/* ---------- Gemerkte Orte (IndexedDB): Schlüssel „Breite,Länge“, wann zuletzt gebraucht steht in localStorage ---------- */
const MERK = "wetter-umg-zeit", VIELE = 8, NAHBEI = 250; let DB = null;
const db = () => DB || (DB = new Promise((ja, nein) => {
  /* am iPhone antwortet der Speicher selten einmal gar nicht: dann ohne ihn weiter */
  setTimeout(() => nein(new Error("Speicher antwortet nicht")), 5000);
  const q = indexedDB.open("wetter-umgebung", 1), zu = () => { DB = null; };
  q.onupgradeneeded = () => q.result.createObjectStore("welt", { keyPath: "k" });
  q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); zu(); }; q.result.onclose = zu; ja(q.result); };
  q.onerror = () => nein(q.error); q.onblocked = () => nein(new Error("Speicher gesperrt"));
}).catch((e) => { DB = null; throw e; }));
const frag1 = async (art, f) => { const d = await db(); return new Promise((ja, nein) => { const t = d.transaction("welt", art), q = f(t.objectStore("welt")); t.oncomplete = () => ja(q && q.result); t.onerror = t.onabort = () => nein(t.error || new Error("abgebrochen")); }); };
/* war die App länger im Hintergrund, kann die Verbindung getrennt sein: einmal neu verbinden */
const frag = async (art, f) => { try { return await frag1(art, f); } catch (e) { if (/antwortet/.test(e && e.message)) throw e; DB = null; return frag1(art, f); } };
const zeiten = () => { try { return JSON.parse(localStorage.getItem(MERK)) || {}; } catch (e) { return {}; } };
const zeitJetzt = (k) => { try { const z = zeiten(); z[k] = Date.now(); localStorage.setItem(MERK, JSON.stringify(z)); } catch (e) {} };
const abstand = (a, b, c, d) => Math.hypot((a - c) * 111200, (b - d) * 111320 * Math.cos(a * GRAD));
const hole = async (la, lo) => { const K = await frag("readonly", (s) => s.getAllKeys()); let b = null, bd = NAHBEI; for (const k of K || []) { const [x, y] = k.split(",").map(Number), d = abstand(la, lo, x, y); if (d < bd) { bd = d; b = k; } } if (!b) return null; const r = await frag("readonly", (s) => s.get(b)); if (r) zeitJetzt(b); return r || null; };
const merke = async (la, lo, t, vorl) => {
  const k = la.toFixed(5) + "," + lo.toFixed(5), Z = zeiten(), K = (await frag("readonly", (s) => s.getAllKeys())) || [];
  /* derselbe Ort in älterer Fassung und alles, was über die 8 zuletzt gesehenen hinausgeht, fliegt raus */
  const alt = K.filter((x) => { const [a, b] = x.split(",").map(Number); return x !== k && abstand(la, lo, a, b) < NAHBEI; }), rest = K.filter((x) => x !== k && !alt.includes(x)).sort((a, b) => (Z[b] || 0) - (Z[a] || 0)), weg = alt.concat(rest.slice(VIELE - 1));
  await frag("readwrite", (s) => { for (const x of weg) s.delete(x); return s.put({ k, t, z: Date.now(), vorl: vorl ? 1 : 0 }); });
  try { const n = {}; for (const x of [k, ...rest.slice(0, VIELE - 1)]) n[x] = x === k ? Date.now() : Z[x] || 0; localStorage.setItem(MERK, JSON.stringify(n)); } catch (e) {}
};

/* ---------- Neuen Ort im Hintergrund ausrechnen lassen ---------- */
let WK = null, wnr = 0, wend = 0; const WQ = new Map();
const wkAus = (err) => { if (WK) WK.terminate(); WK = null; for (const [, q] of [...WQ]) q[1](new Error(err)); WQ.clear(); };
const rechne = (la, lo) => new Promise((ja, nein) => {
  if (WQ.size) wkAus("anderer Ort"); clearTimeout(wend);
  if (!WK) { WK = new Worker("umgebung-daten.js"); WK.onmessage = (e) => { const m = e.data || {}, q = WQ.get(m.id); if (!q) return; WQ.delete(m.id); m.ok ? q[0](m.t) : q[1](new Error(m.err)); if (!WQ.size) wend = setTimeout(() => wkAus("Ende"), 15000); }; WK.onerror = (e) => { e.preventDefault && e.preventDefault(); wkAus("Hintergrund: " + (e.message || "Fehler")); }; }
  const id = ++wnr, tm = setTimeout(() => { if (WQ.has(id)) wkAus("Zeit"); }, 150000); WQ.set(id, [(t) => { clearTimeout(tm); ja(t); }, (x) => { clearTimeout(tm); nein(x); }]); WK.postMessage({ id, la, lo });
});

/* ---------- Zustand ---------- */
let O = null, art = "kopf", U = null, HI = null, fest = false, nr = 0, soll = null, qual = 1, spar = 0, lahm = 0, qs = 0, qn = 0, verl = 0, rg = 1, sichtbar = true, nacht = 0, letzte = null, wd = null, zeitv = null, weitb = false;
/* Stufe: 0 voll, 1 leicht (weniger Dreiecke, kein Schattenwurf, höchstens 20 Bilder je Sekunde), 2 ruhig (Standbilder, die weich ineinander übergehen) */
let stufe = 0;
/* Größe: BB × BH Einheiten, MS Pixel je Einheit, CX/CY: hier liegt der Ort im Bild, BF Brennweite, BU Unterkante des Himmels */
let BB = 390, BH = 520, MS = 1, CX = 195, CY = 370, BF = 620, BU = 200;
const buehne = document.createElement("div"), cHim = document.createElement("canvas"), cVor = document.createElement("canvas"); buehne.className = "umgb"; cHim.className = "umgh"; cVor.className = "umgv0"; buehne.append(cHim, cVor);
/* Kamera: az Richtung, ne Neigung, zo Abstand, folge: Ereignis, dem sie zusieht */
const K = { az: 0.6, dr: 0.02, sw: 0, ruhe: 0, nx: 0, zo: 1, x: 0, y: 0, tx: 0, ty: 0, tz: 1, folge: null, t: 0, zu: 0 };
const STEHT3 = ["unfall", "karambol", "lkw", "autobrand", "feuer", "grossbrand", "h_rettung", "baum", "baustelle", "schulbus", "fussball", "schneemann", "pumpen"], AMBODEN = [...STEHT3, "verfolgung", "rutsch", "pflug", "streu", "muell", "zug"], winkel = (a) => ((a + Math.PI) % 6.283185 + 6.283185) % 6.283185 - Math.PI;
const mitte = (a) => { const z = U.bl.zone; if (!z) return a; const m = z[0] + z[1] / 2; return Math.abs(winkel(a - m)) < z[1] / 2 ? a : m; };
const nahDran = () => (art === "kopf" ? Math.max(0.24, Math.min(0.74, 178 / U.bl.d)) : Math.max(0.2, Math.min(0.62, 150 / U.bl.d)));
const folge = (e, selbst) => { const b = AMBODEN.includes(e.art); K.folge = e; K.fz = 0; K.fs = selbst ? 1 : 0; K.zt = -9; K.hand = 0; if (b) K.tz = nahDran(); else { K.tz = 1; K.tx = K.ty = 0; K.nx = Math.min(K.nx, e.art === "h_kampf" ? 0 : -0.12); } text(); };
const loslassen = () => { K.folge = null; K.tx = K.ty = 0; K.tz = 1; K.nx = 0; text(); if (UI) UI.k.querySelectorAll("button").forEach((q) => q.setAttribute("aria-pressed", "false")); };

/* ---------- Wetter: was die App oben anzeigt, in Licht, Wolken und Niederschlag übersetzt ----------
   d.k: Symbol oben (sun, moon, pcd, pcn, cloud, fog, rain, dz, snow, storm), d.it: Stärke (d, l, m, h), d.T Temperatur, d.wi Wind (km/h), d.wd Windrichtung (Grad),
   d.cc, d.lo, d.mi, d.hi: Bewölkung gesamt, tief, mittel, hoch (%), d.mm: mm je Stunde, d.cm Schneehöhe (cm, null: unbekannt), d.off: Zeitzone (Sekunden) */
const lage = (d, D) => {
  const p = (v, x) => (v == null || !isFinite(v) ? x : v / 100), k = d.k, T = d.T == null ? 8 : d.T, wi = Math.max(0, Math.min(90, d.wi == null ? 8 : d.wi)), a = { dz: "niesel", rain: "regen", snow: "schnee", storm: "gewitter" }[k] || "", ar = a === "regen" && (d.it === "h" || d.mm >= 4) ? "stark" : a, cc = p(d.cc, 0.5);
  const lo = p(d.lo, cc), mi = p(d.mi, 0), hi = p(d.hi, 0), neb = k === "fog" ? 1 : 0, kl = (x, u, o) => Math.max(u, Math.min(o, x));
  const de = neb || ar ? 1 : k === "cloud" ? 0.86 + 0.14 * kl((cc - 0.7) / 0.25, 0, 1) : k === "pcd" || k === "pcn" ? 0.3 + 0.38 * kl((cc - 0.2) / 0.6, 0, 1) : 0.04 + 0.16 * kl(cc / 0.35, 0, 1);
  /* Schnee am Boden: gemessen oder gerechnet (cm); fällt er, ohne liegen zu bleiben, nur ein Hauch */
  const sn = d.cm != null ? (d.cm >= 0.5 ? kl(0.4 + d.cm / 5, 0, 1) : ar === "schnee" && T <= 0.6 ? 0.3 : 0) : ar === "schnee" ? (T <= 0.6 ? 0.7 : 0.25) : 0;
  /* Schneegrenze am Berg: Monatsmittel und jetzige Temperatur (0,6 Grad je 100 m) */
  const mt = D.mt, m = monat(D), mm = mt ? lin(mt[Math.floor(m) % 12], mt[(Math.floor(m) + 1) % 12], m % 1) : 8, sl = sn > 0.5 ? D.h - 400 : Math.max(D.h + 150, D.h + (Math.min(mm, (mm * 2 + T) / 3) + 3) * 160);
  return { de, ci: hi * (1 - de * 0.7), trueb: ar && ar !== "niesel" ? 0.85 : mi > 0.6 && lo > 0.6 && de > 0.8 ? 0.4 : 0, dunkel: ar === "gewitter" || ar === "stark" ? 1 : 0, wi, wd: d.wd == null ? 270 : d.wd, art: ar, T, neb, to: D.h + 450, sn, sl,
    me: d.it === "l" ? 0.55 : d.it === "h" ? 1.6 : 1, si: Math.log({ niesel: 9000, regen: 13000, stark: 4800, gewitter: 9500, schnee: 3600 }[ar] || (neb ? 1500 : de > 0.8 ? 42000 : 95000)), off: d.off || 0 };
};
/* Monat 0 bis 12 mit Bruchteil, von Monatsmitte zu Monatsmitte */
const monat = () => { const n = new Date(), t = n.getMonth() + (n.getDate() - 15) / 30.4; return (t + 12) % 12; };
const gleite = (z, dt) => { if (!wd) { wd = Object.assign({}, z); return wd; } const f = 1 - Math.exp(-dt / 420); for (const k in z) wd[k] = typeof z[k] === "number" && k !== "wd" && k !== "off" && k !== "neb" && k !== "dunkel" ? wd[k] + (z[k] - wd[k]) * f : z[k]; return wd; };

/* ---------- Größe und Ausschnitt ---------- */
/* flacher Blick bis zum Horizont: Weitblick, oder das große Feuerwerk läuft (dann auch an der Wand) */
let fwan = false; const flach = () => weitb && art === "kopf" || fwan && art !== "gross";
const mass = () => {
  if (!O) return; const w = buehne.clientWidth, h = buehne.clientHeight; if (w < 40 || h < 40) return;
  const s = Math.min(w / 390, h / 480), dp = window.devicePixelRatio || 1; MS = s; BB = w / s; BH = h / s; BF = Math.max(620, Math.min(BB, BH * 2.1) * 0.84); CX = BB / 2; CY = BH * 0.56;
  if (art === "kopf") { const f = O.fen.getBoundingClientRect(), b = buehne.getBoundingClientRect(); if (f.height > 20) { CY = Math.max(BH * 0.42, Math.min(BH * 0.86, (f.top - b.top + f.height * 0.56) / s)); if (w > 760) CX = Math.min(BB * 0.68, BB / 2 + 170); O.box.style.setProperty("--uf", Math.round(f.top - b.top) + "px"); } }
  else if (art === "wand") { const r = O.wfrei ? O.wfrei() : null; if (r) { CX = (r[0] + r[2]) / 2 / s; CY = Math.max(BH * 0.4, Math.min(BH * 0.7, (r[1] + (r[3] - r[1]) * 0.52) / s)); } else { CX = BB * 0.62; CY = BH * 0.5; } }
  const d = Math.min(stufe ? 2 : 3, dp) * (stufe === 2 ? (still2() ? 0.85 : 0.5) : stufe ? qual : 1), set = (c, q) => { const x = Math.max(2, Math.round(w * q)), y = Math.max(2, Math.round(h * q)); if (c.width !== x || c.height !== y) { c.width = x; c.height = y; } };
  if (U) set(U.cv, d); set(cVor, stufe ? Math.min(0.75, d) : Math.min(1.5, d)); cVor.d = cVor.width / BB; rg = 0; stehNeu(0);
  /* flachster Blick, der vorkommt: so weit muss der Himmel hinunterreichen (im großen Bild lässt sich die Kamera noch heben) */
  const n0 = flach() ? 0.15 : Math.max(0.13, (U ? U.bl.n0 : 0.335) - (art === "gross" ? 0.3 : 0)), bu = Math.round(Math.max(90, Math.min(BH, CY - Math.tan(n0) * BF + 46))); if (!HI || HI.m !== [Math.round(BB), Math.round(BH), bu, s.toFixed(3), stufe === 1].join()) { if (HI) HI.frei(); BU = bu; HI = new Himmel(cHim, BB, BH, BU, s * Math.min(stufe === 1 ? 1 : 1.5, dp), stufe === 1); HI.m = [Math.round(BB), Math.round(BH), bu, s.toFixed(3), stufe === 1].join(); cHim.style.height = Math.min(BH, BU + 4) * s + "px"; K.ht = -1e9; }
};

/* ---------- Licht ---------- */
const grau = (c, q) => { const m = c[0] * 0.30 + c[1] * 0.50 + c[2] * 0.20; return c.map((v) => v + (m - v) * q); };
/* Silvester: Raketen je Sekunde zur gezeigten Uhrzeit am Ort */
const D0 = (z) => (U.D.H.length > 5 ? silvester((zeitv == null ? Date.now() : zeitv) + (z.off || 0) * 1000) : 0);
const licht = (z, S, tt, s) => {
  const al = S.al, P = pal(al), nc = 1 - sst(-7, 3, al), tr = z.trueb, dk = z.dunkel, wo = sst(0.55, 1, z.de), klar = (1 - tr) * (1 - z.ci * 0.5) * (1 - sst(0.55, 0.97, z.neb ? 0 : z.de)), P2 = dk ? P.map((x, k) => (k ? mix(x, [22, 28, 52], 0.42 * dk) : x)) : P;
  const dst = z.neb ? mix(mix(P[3], P[5], 0.35), P[4], 0.25) : mix(mix(P2[3], P2[5], Math.max(wo, tr) * 0.8), P2[2], 0.12), f = (v) => v.map((x) => x / 255), na = { niesel: 0.4, regen: 0.85, stark: 1, gewitter: 1 }[z.art] || 0, L = U.l;
  const R3 = ruhig3(), lg = R3 ? 1 : 1 - Math.exp(-s * 1.2); if (R3) s = 0; K.sn = (K.sn ?? z.sn) + (z.sn - (K.sn ?? z.sn)) * lg; K.na = (K.na ?? na) + (na - (K.na ?? na)) * lg; const hz = U.hz[Math.round(S.az) % 360] || 0, zu = (z.wd + 180) * GRAD, wv = 2 + z.wi * 0.22; K.zx = (K.zx || 0) + Math.sin(zu) * wv * s; K.zy = (K.zy || 0) + Math.cos(zu) * wv * s;
  return { sonne: strahl(S.az, Math.max(0.6, al)), sonL: strahl(S.az, Math.max(34, al)), p3: f(P2[3]), p10: f(P2[10]), licht: f(grau(mix([255, 255, 255], P[7], 0.85), 0.78 * tr)), dst: f(dst), himmel: f(mix(P2[2], P2[5], Math.max(wo, tr) * 0.6)), warm: [1, 0.72, 0.40], V: art !== "kopf" ? Math.exp(z.si) : Math.min(4200, Math.exp(z.si)),
    tag: 1 - nc, nacht: nc, schnee: K.sn, nass: K.na, t: K.t % 1000, an: L.strom * (tt >= 23 || tt < 5.3 ? (U.bl.hoch > 24 ? 0.66 : 0.36) : tt < 7 ? 0.8 : 1), la: L.strom, schatten: spar && !stufe ? 0 : klar * sst(-0.4, 4, al - hz * 0.8), wolk: z.de > 0.2 && z.de < 0.85 && !z.neb ? z.de : 0, nebT: z.neb ? Math.max(60, z.to - U.D.h) : 0, neb: z.neb, dunkel: dk, blitz: R3 ? 0 : Math.max(L.blitz || 0, HI.hell || 0, L.fwhell || 0), fw: R3 ? 0 : D0(z), std: tt, wt: new Date((zeitv == null ? Date.now() : zeitv) + (z.off || 0) * 1000).getUTCDay(), T: z.T, stark: z.art === "stark" || z.art === "gewitter" ? 1 : 0,
    sgr: z.sl - U.D.h, zug: [-K.zx, -K.zy], wind: z.wi, wolken: z.de, schneit: z.art === "schnee" ? 1 : 0, kalt: z.T < 12 ? 1 : 0, saum: art === "kopf" ? Math.min(120, BH * 0.2) * MS * (U.cv.height / Math.max(1, BH * MS)) : 0 };
};

/* ---------- Ein Bild ---------- */
const bild = (t, dt) => {
  const s = Math.min(0.12, dt / 1000), k = K, u = U, D = u.D, R3 = ruhig3(), steht = still2(), still = steht || R3 || ruhe.matches && art === "kopf", jetzt = zeitv == null ? Date.now() : zeitv; if (!R3) k.t += s;
  if (!u.S || jetzt - u.St > 4000 || jetzt < u.St) { u.S = gestirn(jetzt, D.la, D.lo); u.St = jetzt; } const S = u.S, z = gleite(soll || lage({ k: S.al > 0 ? "sun" : "moon" }, D), rg && !R3 ? dt : 1e9); rg = 1;
  z.al = S.al; const tt = (((jetzt / 36e5 + z.off / 3600) % 24) + 24) % 24;
  /* langsam weiterdrehen; wo Häuser oder ein Hang im Weg stehen, im freien Bereich hin und her */
  if (k.ruhe > 0) k.ruhe -= s; let zi = k.ruhe > 0 || still ? 0 : k.folge ? 0 : art === "gross" ? 0.022 : 0.026;
  if (zi && u.bl.zone) { const m = u.bl.zone[0] + u.bl.zone[1] / 2, o = winkel(k.az - m); if (Math.abs(o) > Math.max(0.05, u.bl.zone[1] / 2 - 0.12)) k.ri = o > 0 ? -1 : 1; zi *= k.ri * Math.min(1, 0.35 + Math.max(0, u.bl.zone[1] / 2 - Math.abs(o)) * 2.2); }
  const az0 = k.az; k.dr += (zi - k.dr) * Math.min(1, s * 1.4); if (R3) { k.dr = 0; if (Math.abs(k.sw) < 0.006) k.sw = 0; } k.az += (k.dr + k.sw) * s; k.sw *= Math.exp(-s * (R3 ? 4.5 : 3.2));
  /* von selbst zusehen, wenn etwas passiert */
  if (!k.folge && art !== "gross" && k.ruhe <= 0 || !k.folge && k.ruhe <= -9) { const m = u.l.meld; if (m && m !== k.mg && u.l.t - m.t < 4 && AMBODEN.includes(m.e.art)) { k.mg = m; folge(m.e, 1); } } else if (k.ruhe <= 0) k.ruhe -= s;
  /* Weitblick: flach über den Ort bis zum Horizont, mit viel Himmel; bei Ereignissen geht die Kamera wie sonst hin */
  if (U && fwan !== D0(z) > 0.5) { fwan = !fwan; mass(); } const wb = flach() && !k.folge, wo = k.wb || 0; if (flach() && !u.bw) u.bw = u.w.blick(0.15, 1.45); k.wb = wo + ((wb ? 1 : 0) - wo) * (1 - Math.exp(-s * 2.2)); if (Math.abs(k.wb - (wb ? 1 : 0)) < 0.002) k.wb = wb ? 1 : 0;
  let nz = k.wb && u.bw ? lin(u.bl.ne(k.az), u.bw.ne(k.az), k.wb) : u.bl.ne(k.az); if (k.folge) { const e = k.folge, b = AMBODEN.includes(e.art); if (e.aus && (k.fz = (k.fz || 0) + s) > 3 || k.fs && e.t > (GROSSE.includes(e.art) ? 66 : 42)) loslassen(); else if (b && e.x != null) { k.tx = e.x; k.ty = e.y; if (!k.hand) { if (k.t - k.zt > (STEHT3.includes(e.art) ? 6 : 1.6)) { k.zt = k.t; k.zi = u.w.hin(e.x, e.y, u.bl.d * k.tz, k.az, 0.42); } const o = winkel(k.zi.az + Math.sin(k.t * 0.16) * 0.07 - k.az); k.az += o * (1 - Math.exp(-s * 1.1)); } nz = k.zi ? k.zi.ne : nz; } }
  const g = 1 - Math.exp(-s * 1.7); k.x += (k.tx - k.x) * g; k.y += (k.ty - k.y) * g; k.zo += (k.tz - k.zo) * g; k.ne3 = k.ne3 == null ? nz : k.ne3 + (nz - k.ne3) * (1 - Math.exp(-s * (R3 ? 7 : 1.3))); if (R3 && Math.abs(nz - k.ne3) < 2e-4) k.ne3 = nz; if (R3 && Math.abs(k.tz - k.zo) < 1e-3) k.zo = k.tz;
  const cam = { az: k.az, ne: Math.max(0.13, Math.min(1.35, k.ne3 + k.nx + Math.sin(k.t * 0.09) * 0.012)), d: (k.wb && u.bw ? lin(u.bl.d, u.bw.d, k.wb) : u.bl.d) * k.zo, x: k.x, y: k.y, z: u.w.H(k.x, k.y) + 3 + u.bl.zh * Math.min(1, k.zo * 1.4 - 0.4), F: BF, cx: CX, cy: CY, W: BB, H: BH }, L = licht(z, S, tt, s);
  k.zw = (k.zw || 0) + ((k.folge && AMBODEN.includes(k.folge.art) && !k.hand ? 1 : 0) - (k.zw || 0)) * (1 - Math.exp(-s * 1.6)); L.ziel = [k.x, k.y, u.w.H(k.x, k.y) + 1.5, k.zw]; u.b.kamera(cam, BB, BH);
  z.s3 = u.b.richtung(strahl(S.az, S.al)); z.still = still; z.hor = CY - Math.tan(cam.ne) * BF; z.dst = L.dst.map((v) => v * 255); z.saum = art === "kopf" ? Math.min(120, BH * 0.2) : 0;
  if (S.mal > (u.hz[Math.round(S.maz) % 360] || 0) - 1) { const m = strahl(S.maz, S.mal), so = strahl(S.az, S.al), q = m[0] * so[0] + m[1] * so[1] + m[2] * so[2], e = so.map((v, i) => v - m[i] * q), r = u.b.re, o = u.b.ho; z.m3 = u.b.richtung(m); z.mf = S.mf; z.mw = Math.atan2(-(e[0] * o[0] + e[1] * o[1] + e[2] * o[2]), e[0] * r[0] + e[1] * r[1] + e[2] * r[2]); } else z.m3 = null;
  /* Wind quer zum Bild: treibt Wolken und Tropfen nach links oder rechts */
  const quer = Math.sin((z.wd + 180) * GRAD - k.az); k.wq = (k.wq ?? quer) + (quer - (k.wq ?? quer)) * (1 - Math.exp(-s * 1.5)); z.wq = k.wq; k.zu -= s * (0.35 + z.wi * 0.085) * (Math.sign(k.wq) * (0.25 + 0.75 * Math.abs(k.wq))) - winkel(k.az - az0) * 380; z.zugx = k.zu; u.l.windw = Math.atan2(Math.cos((z.wd + 180) * GRAD), Math.sin((z.wd + 180) * GRAD));
  if (t - k.ht > (stufe ? 420 : 62) || steht || R3 || HI.hell > 0.02 || k.ruhe > 0 || t < k.ht) { k.ht = t; HI.zeichne(t, z); }
  if (!still) for (let q = s, w = stufe ? 0.065 : 0.045; q > 0; q -= w) u.l.schritt(Math.min(w, q), L, cam); k.L = L; k.cam = cam; u.b.ruhig = R3; k.dy = R3 ? u.l.ruhig(L, cam) : u.l.bilder(L, cam); u.b.zeichne(cam, L, k.dy);
  if (z.art && (!still || steht || R3)) { HI.niederschlag(cVor, cVor.d, t, z); u.reg = 1; } else if (u.reg) { u.reg = 0; const c = cVor.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cVor.width, cVor.height); }
};

/* ---------- Taktgeber ---------- */
let raf = 0, vor = 0, zeitg = 0; const laeuft = () => !!U && !!O && !umbau && !document.hidden && nacht !== 1 && (art !== "kopf" || sichtbar) && !U.b.g.isContextLost();
const takt = () => (ruhe.matches && art === "kopf" ? 0.05 : nacht === 2 ? 8 : K.ruhe > 0 || art === "gross" || window.__stil ? (stufe ? 30 : 60) : spar || stufe ? 20 : 30);

/* ---------- Ruhiges Bild (Stufe 2) für Geräte, denen auch die leichte Fassung zu viel ist ----------
   Alle paar Sekunden entsteht ein neues Standbild aus etwas anderer Richtung und wird weich über das alte geblendet; dazwischen fahren nur
   die Autos unsichtbar weiter, und Regen oder Schnee fällt. Beim Drehen mit dem Finger und im großen Bild wird wie sonst gezeichnet. */
const cSt = [0, 1].map(() => { const c = document.createElement("canvas"); c.className = "umgs"; return c; }); let stehT = 0, stehB = 0, stehA = 0, stehD = 0, stehG = 0, stehL = 0, tropf = 0, rollT = 0;
const still2 = () => stufe === 2 && art !== "gross" && !(K.ruhe > 0);
/* bald ein neues Standbild: ms = Dauer der Überblendung (0: gleich) */
const stehNeu = (ms) => { if (stufe === 2) { stehT = 0; stehD = ms; } };
const stehbild = (t) => {
  const jetzt = performance.now(), k = K, ab = k.L && k.L.fw > 0.5 ? 3600 : art === "wand" ? 9000 : 12000, an = still2(); if (buehne.classList.contains("umgst") !== an) { buehne.classList.toggle("umgst", an); stehT = 0; stehD = 0; if (an) mass(); }
  if (!an) return false;
  /* höchstens alle 0,7 Sekunden (Zeitraffer), und nicht mitten im Weiterscrollen */
  const alt = !stehT, warte = alt ? 700 : ab * (nacht === 2 ? 4 : 1); if (jetzt - stehL > warte && (alt || jetzt - rollT > 1200) || !stehL) {
    const erst = !stehL, dauer = erst || !cSt[stehB].width ? 0 : alt ? stehD : 2600; if (!alt && !erst) { const z = U.bl.zone; if (z && Math.abs(winkel(k.az + 0.11 * k.ri - z[0] - z[1] / 2)) > z[1] / 2 - 0.06) k.ri = -k.ri; k.az += 0.11 * k.ri; }
    stehT = stehL = jetzt; k.folge = null; k.x = k.tx = k.y = k.ty = 0; k.zo = k.tz = 1; k.nx = k.sw = k.dr = 0; k.ne3 = null; k.zw = 0; rg = 0; k.wb = flach() ? 1 : 0; if (k.wb && !U.bw) U.bw = U.w.blick(0.15, 1.45);
    U.l.fwStand(k.L); bild(t, 40); const c = cSt[stehB ^= 1], a = cSt[stehB ^ 1], g = c.getContext("2d"), w = U.cv.width, h = U.cv.height; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } g.clearRect(0, 0, w, h); g.drawImage(cHim, 0, 0, w, Math.min(BH, BU + 4) * h / BH); g.drawImage(U.cv, 0, 0);
    c.style.transition = "none"; c.style.opacity = dauer ? 0 : 1; c.style.zIndex = 1; a.style.zIndex = 0; if (dauer) { void c.offsetWidth; c.style.transition = "opacity " + dauer + "ms ease-in-out"; c.style.opacity = 1; } clearTimeout(stehA); stehA = setTimeout(() => { a.style.opacity = 0; }, dauer + 80);
    /* dauert selbst ein Standbild ewig, bleibt der gezeichnete Himmel */
    requestAnimationFrame(() => { const d = performance.now() - jetzt; bz += (Math.min(d, 4000) - bz) * 0.3; bn++; if (!fest && d > 3500 && ++stehG > 2) aufgeben("langsam"); });
    return true;
  }
  /* dazwischen: Verkehr weiterrechnen und Niederschlag, der höchstens ein Fünftel der Zeit kosten darf */
  if (k.L) { const a = performance.now(); if (t - (k.st || 0) > 90) { k.st = t; U.l.schritt(0.065, k.L, k.cam); } const z = wd; if (z && z.art && tropf < 18) { K.t += 0.05; HI.niederschlag(cVor, cVor.d, t, z); } tropf += (performance.now() - a - tropf) * 0.1; }
  return true;
};
/* ---------- Ruhige Ansicht ohne Verkehr ----------
   Gezeichnet wird nur, solange sich etwas bewegt (Drehen, Zoomen, anderes Wetter). Steht das Bild, wird es in FEIN Durchgängen immer feiner und dann gar nicht mehr gezeichnet: das Gerät bleibt kühl. */
const FEIN = 64, R = { n: 0, k: "", g: 0, tm: 0, tr: 0 }; let wach = 1; const ruhig3 = () => !!window.__ruhig && !stufe;
const ruhigBild = (t) => {
  if (wach) { wach = 0; R.n = R.g = 0; R.k = ""; clearTimeout(R.tm); return false; }
  if (!R.n) { const c = K.cam, L = K.L; if (!c || !L) return false; const k = [c.az, c.ne, c.d, c.x, c.y, c.cx, c.cy, L.schatten, L.nacht, L.schnee, L.nass, L.wolk, ...U.w.hr.filter((h) => h.al < 0.995).map((h) => h.al)].map((v) => (+v).toFixed(4)).join() + U.cv.width; if (k !== R.k) { R.k = k; R.g = 0; return false; } if (++R.g < 3) return false; R.n = 1; }
  if (R.n <= FEIN) { if (U.b.fein(K.cam, K.L, K.dy, R.n - 1)) R.n++; else R.n = FEIN + 1; regen3(t); return true; }
  /* fertig: schlafen. Regen und Schnee fallen weiter (sehr sparsam), sonst reicht ein Blick alle 4 Minuten, ob die Sonne weitergewandert ist */
  cancelAnimationFrame(raf); raf = 0; clearTimeout(R.tm); const an = wd && wd.art; if (an) regen3(t); R.tm = setTimeout(() => { if (!an) wach = 1; if (!raf && laeuft()) { vor = 0; raf = requestAnimationFrame(lauf); } }, an ? 42 : 240000); return true;
};
const regen3 = (t) => { if (wd && wd.art && t - R.tr > 38) { R.tr = t; HI.niederschlag(cVor, cVor.d, t, wd); } };
addEventListener("scroll", () => { rollT = performance.now(); }, { passive: true });
const as = { n: 0, s: 0, gut: 0, auf: -1e9, warte: 2500 };
const lauf = (t) => {
  raf = 0; if (!laeuft()) return; const f = takt(); if (f < 1) { bild(t, 33); clearTimeout(zeitg); zeitg = setTimeout(weiter, 20000); return; }
  raf = requestAnimationFrame(lauf); if (vor && t - vor < 1000 / (still2() ? 12 : f) - 4) return; const dt = vor ? t - vor : 33; vor = t; try { if (ruhig3() && ruhigBild(t)) return; if (stufe === 2 && stehbild(t)) return; bild(t, Math.min(100, dt)); } catch (e) { console.error(e); if (++fehler > 3) return aufgeben("Fehler: " + (e && e.message)); }
  /* zu langsam (unter etwa 22 Bildern je Sekunde)? Erst gröber zeichnen, dann ohne Schatten und seltener, und wenn das nicht reicht, eine Fassung leichter (leichter). Läuft es wieder gut, einmal versuchsweise feiner.
     Die ersten Sekunden (die App lädt noch) und einzelne Aussetzer zählen nicht */
  /* Auflösung an das Gerät anpassen: bleibt es unter 60 Bildern, wird etwas gröber gezeichnet, läuft es länger gut, wieder feiner */
  if (!stufe && U && t - lz > 1500 && dt < 1500) { const b = U.b, m = as; m.n++; m.s += dt; if (m.n >= 40 || m.n > 5 && m.s > 1500) { const z = m.n, q = m.s / z; m.n = m.s = 0; b.sc = b.sc || 1; if (q > 1150 / f && b.sc > 0.5) { if (t - m.auf < 5000) m.warte = Math.min(120000, m.warte * 2); b.sc = Math.max(0.5, b.sc * Math.max(0.8, Math.min(0.94, Math.sqrt(1000 / f / q) + 0.04))); m.gut = 0; } else if (q < 1060 / f && b.sc < 1) { m.gut += q * z; if (m.gut > m.warte) { b.sc = Math.min(1, b.sc * 1.07); m.gut = 0; m.auf = t; } } } }
  bz += (Math.min(dt, 400) - bz) * 0.03; bn++; if (fest || t - lz < 4500) return; if (dt > 400) { if (stufe < 2 && ++hak > 5) leichter(); return; } hak = 0; qs += dt; qn++; if (qn < 45 && (qs < 2500 || qn < 8)) return; const m = qs / qn; qs = qn = 0; if (stufe === 2) return;
  /* deutlich zu langsam (unter 14 Bildern): gleich auf die leichte Fassung; ist die leichte Fassung am unteren Ende immer noch unter 10 Bildern: Standbilder */
  if (m > 72 && !stufe && ++sehr > 1) return leichter();
  if (m > Math.max(stufe ? 66 : 46, 1400 / f)) { gut = 0; if (hoch) hoch = 2; if (qual > (stufe ? 0.42 : 0.5)) { qual = Math.max(stufe ? 0.42 : 0.5, qual * Math.max(0.65, Math.min(0.84, Math.sqrt(36 / m)))); mass(); bild(t, 1); } else if (stufe) { if (m > 100 && ++lahm > 1) leichter(); } else if (!spar) spar = 1; else if (m > 60 && ++lahm > 1) leichter(); }
  else { lahm = 0; if (++gut > 16 && (qual < 1 || spar) && hoch < 2) { gut = 0; hoch = 1; if (spar) spar = 0; else { qual = Math.min(1, qual / 0.8); mass(); bild(t, 1); } } }
};
/* eine Stufe leichter; die App merkt sie sich (O.stufeNeu), damit das Gerät beim nächsten Öffnen gleich richtig anfängt.
   Leicht: die Welt wird neu gebaut, bis dahin bleibt das letzte Bild stehen. Ruhig: dieselbe leichte Welt, nur anders gezeigt */
const leichter = () => { stufe++; lahm = sehr = gut = hoch = 0; spar = hak = 0; lz = performance.now(); if (O && O.stufeNeu) O.stufeNeu(stufe); if (stufe === 1) { qual = 0.7; const u = U; umbau = true; cancelAnimationFrame(raf); raf = 0; auf(u.txt, ++nr).then(() => { umbau = false; }, (e) => { umbau = false; meldung(e); }); } else { stehL = 0; mass(); } };
let umbau = false, sehr = 0, hak = 0, lz = 0, fehler = 0, gut = 0, hoch = 0, bz = 33, bn = 0, bau = 0, neuT = 0; const weiter = () => { wach = 1; if (!raf && laeuft()) { vor = 0; raf = requestAnimationFrame(lauf); } };
const aufgeben = (grund) => { const o = O; ab(); if (o && o.aus) o.aus(grund); };

/* ---------- Aufbauen ---------- */
const ABBRUCH = "anderer Ort", inRuhe = async (G, n) => { for (;;) { const t = performance.now(); let r; do r = G.next(); while (!r.done && r.value !== "warte" && performance.now() - t < 7); if (n !== nr) throw new Error(ABBRUCH); if (r.done) return; await (r.value === "warte" ? pause(16) : luft()); if (n !== nr) throw new Error(ABBRUCH); } };
const wegmit = (u) => { if (!u) return; if (u.cv.parentNode) u.cv.remove(); u.weg = 1; if (u.b) u.b.frei(); u.cv.width = u.cv.height = 1; };
const baue = async (txt, n) => {
  const D = await ladeWelt(JSON.parse(txt)); if (n !== nr) throw new Error(ABBRUCH); await luft(); const kl = klimaVon(D, monat()), w = new Welt3(D, kl, stufe > 0); await inRuhe(w.bauen(), n); const bl = w.blick(); w.blick0 = bl.d / 232; await luft(); if (n !== nr) throw new Error(ABBRUCH);
  const u = { D, w, bl, hz: horizont(D), cv: document.createElement("canvas"), txt }; u.cv.className = "umgw0"; u.cv.width = u.cv.height = 2;
  try { u.b = new Bild3(u.cv, w); u.b.g.getExtension("WEBGL_lose_context"); await inRuhe(u.b.bauen(), n); u.l = new Leben3(w, u.b); { const d = new Date(Date.now() + (letzte && letzte.off || 0) * 1000); u.l.licht = { std: d.getUTCHours() + d.getUTCMinutes() / 60, wt: d.getUTCDay() }; } await inRuhe(u.l.bauen(), n); } catch (e) { wegmit(u); throw e; }
  return u;
};
const zeige = (u) => {
  const alt = U; umbau = false; U = u; wegmit(alt); stehL = 0; lz = performance.now(); hak = qs = qn = 0; buehne.insertBefore(u.cv, cVor); if (stufe && !cSt[0].parentNode) cSt.forEach((c) => buehne.insertBefore(c, cVor)); soll = letzte ? lage(letzte, u.D) : null; wd = null; K.sn = K.na = undefined; fehler = 0;
  Object.assign(K, { x: 0, y: 0, tx: 0, ty: 0, tz: 1, zo: 1, nx: 0, sw: 0, folge: null, mg: null, ne3: null, ri: 1, t: 0, zw: 0, zi: null, hand: 0 }); K.az = mitte((u.D.th || 0) * GRAD); u.l.pz = [22, 34]; u.l.naechst = 14 + Math.random() * 12;
  /* das Handy hat den Grafikspeicher geholt: neu aufbauen, sobald man wieder da ist */
  u.cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (u.weg) return; const neu = () => { if (u.weg || U !== u || !O) return; if (document.hidden) return document.addEventListener("visibilitychange", neu, { once: true }); if (++verl > 4) return aufgeben("Grafik"); auf(u.txt, ++nr).catch(meldung); }; setTimeout(neu, 400); });
  if (UI) knoepfe(); mass(); cancelAnimationFrame(raf); raf = 0; bild(performance.now(), 33); weiter(); bau = Math.round(performance.now() - neuT); if (O.da) O.da(true); text();
};
const auf = async (txt, n) => zeige(await baue(txt, n));
const meldung = (e) => { const m = String(e && e.message || e); if (m === ABBRUCH) return; console.warn("Umgebung:", m); if (/WebGL|Grafik/.test(m)) aufgeben("Grafik"); else if (O && O.fehlt) O.fehlt(m); };
let wo = null, wdh = 0, lade = null;
/* Ort anzeigen: gemerkt oder neu gerechnet. sparen: keinen neuen Ort laden (Datensparmodus). weich: das alte Bild bleibt, bis das neue fertig ist
   (gleiches Wetter, nur genauerer Standort) */
const ort = (la, lo, o = {}) => {
  la = +la; lo = +lo; if (!O || !isFinite(la) || !isFinite(lo) || Math.abs(la) > 84) { verstecke(); wo = null; if (O && O.fehlt) O.fehlt("Pol"); return Promise.resolve(false); }
  if (wo && abstand(la, lo, wo[0], wo[1]) < (U || lade ? NAHBEI : 1) && (U || lade) && !o.neu) return lade || Promise.resolve(true);
  if (!o.weich && wo && abstand(la, lo, wo[0], wo[1]) >= NAHBEI) { verstecke(); letzte = null; } wo = [la, lo]; const n = ++nr; clearTimeout(wdh); neuT = performance.now();
  const p = (async () => {
    let r = null; try { r = window.__welt ? { t: window.__welt, z: Date.now() } : await hole(la, lo); } catch (e) { console.warn("Umgebung, Speicher:", e && e.message); } if (n !== nr) return false; const alt = r && Date.now() - r.z > (r.vorl ? 6 * 36e5 : 150 * 864e5);
    if (r) { await auf(r.t, n); if (!alt || o.sparen) return true; await pause(8000); if (n !== nr) return true; } else if (o.sparen) return false;
    const t = await rechne(la, lo); let v = 0; try { v = JSON.parse(t).luecke; } catch (e) {} merke(la, lo, t, v).catch((e) => console.warn("Umgebung, Speicher:", e && e.message)); if (n !== nr) return false; if (!r) await auf(t, n); return true;
  })();
  lade = p; p.then(() => { if (lade === p) lade = null; }, (e) => { if (lade === p) lade = null; meldung(e); /* kein Netz: nach einer Minute noch einmal, höchstens dreimal */ if (n === nr && O && !U && /Netz|Karte|Zeit|fetch/i.test(String(e && e.message)) && (o.mal || 0) < 3) wdh = setTimeout(() => { wo = null; ort(la, lo, Object.assign({}, o, { mal: (o.mal || 0) + 1 })); }, 60000); });
  return p.catch(() => false);
};
const verstecke = () => { nr++; lade = null; if (WQ.size) wkAus(ABBRUCH); if (art === "gross") gross(false); if (U) { wegmit(U); U = null; } if (O && O.da) O.da(false); };

/* ---------- Drehen, Zoomen, Antippen ---------- */
const griff = (el) => {
  const P = new Map(); let weg = 0; const zoom = () => art !== "kopf";
  el.addEventListener("pointerdown", (e) => { if (!U || e.button > 0) return; P.set(e.pointerId, [e.clientX, e.clientY]); weg = 0; if (zoom()) try { el.setPointerCapture(e.pointerId); } catch (x) {} });
  el.addEventListener("pointermove", (e) => {
    const q = P.get(e.pointerId); if (!q || !U) return; const dx = (e.clientX - q[0]) / MS, dy = (e.clientY - q[1]) / MS;
    if (P.size === 2) { const [a, b] = [...P.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); P.set(e.pointerId, [e.clientX, e.clientY]); const [c, d] = [...P.values()], d1 = Math.hypot(c[0] - d[0], c[1] - d[1]); if (zoom()) K.tz = K.zo = Math.max(0.28, Math.min(2.6, K.zo * d0 / Math.max(20, d1))); weg = 99; K.ruhe = 4; weiter(); return; }
    weg += Math.abs(dx) + Math.abs(dy); if (weg < 7) return; if (!P.get(e.pointerId)[2]) { try { el.setPointerCapture(e.pointerId); } catch (x) {} } P.set(e.pointerId, [e.clientX, e.clientY, 1]); K.az -= dx * 0.0052; K.sw = -dx * 0.0052 * 24; K.ruhe = 3.5; K.hand = 1; if (zoom()) K.nx = Math.max(-0.30, Math.min(0.85, K.nx + dy * 0.0042)); weiter();
  });
  const los = (e) => { if (!P.delete(e.pointerId)) return; if (e.type === "pointerup" && weg < 7 && art === "kopf") gross(true); }; el.addEventListener("pointerup", los); el.addEventListener("pointercancel", los);
  el.addEventListener("wheel", (e) => { if (!zoom() || !U) return; e.preventDefault(); K.tz = K.zo = Math.max(0.28, Math.min(2.6, K.zo * Math.exp(e.deltaY * 0.0011))); K.ruhe = Math.max(K.ruhe, 1.5); weiter(); }, { passive: false });
};

/* ---------- Großes Bild mit Ereignissen ---------- */
let UI = null; const KREUZ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const NEU = (n, k, h) => { const e = document.createElement(n); if (k) e.className = k; if (h != null) e.innerHTML = h; return e; };
const oberflaeche = () => {
  if (UI) return UI; const v = NEU("div", "umgg"), b = NEU("div", "umggb"), o = NEU("div", "umggo"), n = NEU("div"), x = NEU("button", "iconbtn", KREUZ), u = NEU("div", "umggu"), t = NEU("p"), k = NEU("div", "umggk"), q = NEU("small", "", "Karte: © OpenStreetMap-Mitwirkende, © OpenMapTiles, OpenFreeMap. Höhen: © Mapterhorn. Verkehr und Ereignisse sind erfunden.");
  v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", "Umgebung groß"); v.hidden = true; x.type = "button"; x.setAttribute("aria-label", "Schließen"); t.setAttribute("aria-live", "polite"); o.append(n, x); u.append(t, k, q); v.append(b, o, u); document.body.append(v); UI = { v, b, n, x, t, k };
  x.onclick = () => gross(false); griff(b);
  k.addEventListener("click", (e) => { const q = e.target.closest("button"); if (!q || !U) return; const E = U.l.ereignis(q.dataset.e); k.querySelectorAll("button").forEach((y) => y.setAttribute("aria-pressed", y === q && !!E ? "true" : "false")); if (!E) { t.innerHTML = "<b>Geht hier nicht</b><br>In der Nähe ist kein passender Platz dafür."; return; } K.mg = U.l.meld; folge(E); U.l.naechst = Math.max(U.l.naechst, 25); });
  knoepfe(); return UI;
};
const knoepfe = () => { if (U) UI.k.innerHTML = Object.keys(EREIGNISSE).filter((e) => (e !== "zug" || U.l.kette()) && (e !== "schneemann" || (K.sn || 0) > 0.2)).map((e) => '<button type="button" aria-pressed="false" data-e="' + e + '">' + EREIGNISSE[e] + "</button>").join(""); };
const text = () => { if (!UI || art !== "gross") return; UI.t.innerHTML = K.folge ? "<b>" + EREIGNISSE[K.folge.art] + "</b>, nur gespielt" : "<b>Was soll passieren?</b><br>Nur gespielt. Mit den Fingern drehen und zoomen."; };
const kopfzeile = () => { if (!UI || !O || !O.titel) return; const [a, b] = O.titel(); UI.n.textContent = ""; const x = NEU("b"), y = NEU("span"); x.textContent = a; y.textContent = b; UI.n.append(x, y); };
const setz = (a, wohin) => { art = a; wohin.prepend(buehne); Object.assign(K, { nx: 0, tz: 1, tx: 0, ty: 0, folge: null }); mass(); if (U) { cancelAnimationFrame(raf); raf = 0; if (laeuft()) bild(performance.now(), 33); } weiter(); };
let vorher = null, amScroll = "";
const gross = (an) => {
  if (an && (!U || art !== "kopf") || !an && art !== "gross") return; oberflaeche(); UI.v.hidden = !an;
  if (an) { knoepfe(); vorher = document.activeElement; amScroll = document.documentElement.style.overflow; document.documentElement.style.overflow = "hidden"; kopfzeile(); U.l.pz = [13, 20]; setz("gross", UI.b); text(); UI.x.focus({ preventScroll: true }); }
  else { document.documentElement.style.overflow = amScroll; if (U) U.l.pz = [22, 34]; K.ruhe = 0; setz("kopf", O.box); loslassen(); if (vorher && vorher.focus) vorher.focus({ preventScroll: true }); }
  if (O.gross) O.gross(an);
};

/* ---------- Anschluss an die App ---------- */
let wetterK = "";
let RO = null, IO = null, rt = 0; const nachmessen = () => { clearTimeout(rt); rt = setTimeout(() => { if (!O) return; mass(); if (U && laeuft()) { cancelAnimationFrame(raf); raf = 0; bild(performance.now(), 16); } weiter(); }, 90); };
document.addEventListener("visibilitychange", weiter); document.addEventListener("keydown", (e) => { if (e.key === "Escape" && art === "gross") gross(false); }); ruhe.addEventListener && ruhe.addEventListener("change", weiter);
/* geht es auf diesem Gerät überhaupt? */
const kann = () => { try { if (!window.Worker || !window.indexedDB || typeof ResizeObserver === "undefined") return false; const c = document.createElement("canvas"), g = c.getContext("webgl2"); if (!g) return false; const e = g.getExtension("WEBGL_lose_context"), ok = g.getParameter(g.MAX_TEXTURE_SIZE) >= 2048; if (e) e.loseContext(); return ok; } catch (e) { return false; } };
const ab = () => { if (!O) return; if (art === "gross") gross(false); nr++; wkAus("aus"); clearTimeout(wdh); cancelAnimationFrame(raf); raf = 0; if (U) { wegmit(U); U = null; } buehne.remove(); if (RO) RO.disconnect(); if (IO) IO.disconnect(); if (HI) { HI.frei(); HI = null; } const o = O; O = null; wo = null; lade = null; art = "kopf"; if (o.da) o.da(false); };
return {
  v: 1, kann,
  /* o: box (Platz im Kopf), fen (freies Fenster darin), da(an), aus(grund), titel() -> [Ort, Zeile darunter], wfrei() -> freier Bereich der Wandanzeige [x0, y0, x1, y1] */
  start(o) { if (O) return; O = o; art = "kopf"; stufe = Math.max(0, Math.min(2, o.stufe | 0)); qual = stufe ? 0.7 : 1; spar = lahm = sehr = stehG = stehL = 0; umbau = false; buehne.classList.remove("umgst"); o.box.prepend(buehne); const gr = o.griff || o.fen; if (!gr.umg) { gr.umg = 1; griff(gr); } RO = new ResizeObserver(nachmessen); RO.observe(buehne); RO.observe(o.fen); if (window.IntersectionObserver) { IO = new IntersectionObserver((e) => { sichtbar = e[e.length - 1].isIntersecting; weiter(); }, { rootMargin: "-40px 0px 0px 0px" }); IO.observe(o.box); } mass(); },
  ort, ab, gross,
  wetter(d) { const k = JSON.stringify(d); letzte = d; if (U) { soll = lage(d, U.D); if (k !== wetterK) { stehNeu(1800); weiter(); } wetterK = k; if (ruhe.matches) { cancelAnimationFrame(raf); raf = 0; weiter(); } } if (art === "gross") kopfzeile(); },
  /* andere Uhrzeit zeigen (Stundenleiste, Zeitraffer): Zeitpunkt in ms, null: jetzt */
  zeit(t) { zeitv = t == null ? null : +t; stehNeu(500); if (ruhe.matches) { cancelAnimationFrame(raf); raf = 0; } weiter(); },
  /* Weitblick im Kopf der Startseite an oder aus */
  weit(an) { weitb = !!an; K.ruhe = 0; K.az = U ? mitte(K.az) : K.az; mass(); if (ruhe.matches && U) { K.wb = weitb ? 1 : 0; K.ne3 = null; cancelAnimationFrame(raf); raf = 0; } if (laeuft()) bild(performance.now(), 1); weiter(); return weitb; },
  /* das Bild, wie es gerade zu sehen ist, als eine Zeichenfläche (zum Teilen), dazu die Stelle des Orts darin */
  foto() { if (!U || !HI) return null; bild(performance.now(), 16); const q = U.cv, c = document.createElement("canvas"), k = q.height / BH; c.width = q.width; c.height = q.height; const g = c.getContext("2d"); g.drawImage(cHim, 0, 0, c.width, Math.min(BH, BU + 4) * k); g.drawImage(q, 0, 0); g.drawImage(cVor, 0, 0, c.width, c.height); return { c, x: CX / BB * c.width, y: CY / BH * c.height }; },
  /* Horizont rundum am Ort (Grad je Himmelsrichtung, 0 = Norden) oder null, solange kein Bild da ist */
  get horizont() { return U ? U.hz : null; }, berg,
  /* Wandanzeige: el = Hintergrund der Wandanzeige oder null */
  wand(el) { if (!O) return; if (art === "gross") gross(false); if (el) { if (!el.umg) { el.umg = 1; griff(el); } setz("wand", el); if (U) U.l.pz = [35, 60]; } else if (art === "wand") { setz("kopf", O.box); if (U) U.l.pz = [22, 34]; } },
  /* 1: Nachtanzeige (steht still), 2: gedimmt (langsam), 0: normal */
  nacht(n) { nacht = +n || 0; weiter(); }, neumessen: nachmessen,
  get da() { return !!U; }, get art() { return art; },
  /* wie flüssig läuft es: ms je Bild im Mittel, Zahl der Bilder, Feinheit, sparsam, Aufbau in ms, Dreiecke in Tausend */
  get stufe() { return stufe; },
  mess: () => ({ st: stufe, ms: Math.round(bz), n: bn, q: +qual.toFixed(2), sp: spar, bau, d: U ? Math.round((U.b.gez || U.b.dreiecke) / 1000) : 0, v: verl }),
  /* für Tests */
  fest(n) { fest = !!n; }, get fein() { return R.n; }, weiter: () => weiter(), leichter: () => leichter(), pruef: () => ({ U, K, HI, BB, BH, MS, CX, CY, BF, BU, qual, spar, wd, soll, takt: takt(), lauf: !!raf }), bild: (t, dt) => bild(t, dt), lage, gestirn
};
})();
