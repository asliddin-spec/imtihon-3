"use strict";

/* ====== SOZLAMALAR ====== */
const API_BASE = "https://countries-api-steel-theta.vercel.app/api/countries";
const REGIONS = [
  { label: "Africa", value: "africa" },
  { label: "Americas", value: "americas" },
  { label: "Asia", value: "asia" },
  { label: "Europe", value: "europe" },
  { label: "Oceania", value: "oceania" },
];

/* ====== YORDAMCHI FUNKSIYALAR ====== */
const app = document.getElementById("app");
const nf = new Intl.NumberFormat("en-US");

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function pickText(v) {
  if (v == null) return "";
  if (Array.isArray(v)) return v.map(pickText).filter(Boolean).join(", ");
  if (typeof v === "object") return pickText(v.name ?? v.common ?? Object.values(v).map(pickText));
  return String(v);
}

/* API javobi qaysi ko'rinishda kelmasin (v2 / v3 uslubi), bir xil shaklga keltiramiz */
function normalize(c) {
  const flags = c.flags;
  const flag =
    (flags && (flags.svg || flags.png)) ||
    (typeof flags === "string" ? flags : "") ||
    (typeof c.flag === "string" && c.flag.startsWith("http") ? c.flag : "") ||
    "";

  let native = c.nativeName;
  if (!native && c.name && typeof c.name === "object" && c.name.nativeName) {
    const first = Object.values(c.name.nativeName)[0];
    native = first && (first.common || first.official);
  }

  const name = typeof c.name === "object" ? c.name.common || c.name.official : c.name;

  return {
    code: c.alpha3Code || c.cca3 || c.alpha2Code || c.cca2 || c.code || "",
    name: name || "",
    nativeName: native || name || "",
    population: Number(c.population) || 0,
    region: c.region || "",
    subregion: c.subregion || "",
    capital: pickText(c.capital),
    tld: pickText(c.topLevelDomain || c.tld),
    currencies: pickText(c.currencies),
    languages: pickText(c.languages),
    borders: Array.isArray(c.borders) ? c.borders : [],
    flag,
  };
}

function toList(json) {
  if (Array.isArray(json)) return json;
  if (json && typeof json === "object") {
    const inner = json.data ?? json.countries ?? json.results;
    if (Array.isArray(inner)) return inner;
    if (inner && typeof inner === "object") return [inner];
    if (json.name || json.alpha3Code || json.cca3) return [json];
  }
  return [];
}

async function request(url) {
  const res = await fetch(url);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error("HTTP " + res.status);
  return toList(await res.json());
}

/* ====== TEMA (localStorage) ====== */
const root = document.documentElement;
document.getElementById("themeToggle").addEventListener("click", () => {
  const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
  root.setAttribute("data-theme", next);
  try { localStorage.setItem("theme", next); } catch (e) {}
});

/* ====== BOSH SAHIFA ====== */
const state = { name: "", region: "" };
let reqId = 0;

const ICON_SEARCH = `<svg width="18" height="18" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>`;
const ICON_CHEVRON = `<svg width="12" height="12" viewBox="0 0 24 24" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
const ICON_ARROW = `<svg width="18" height="18" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>`;

function buildUrl() {
  const p = new URLSearchParams();
  if (state.name.trim()) p.set("name", state.name.trim());
  if (state.region) p.set("region", state.region);
  const q = p.toString();
  return q ? `${API_BASE}?${q}` : API_BASE;
}

function renderHome() {
  document.title = "Where in the world?";
  const regionLabel = REGIONS.find((r) => r.value === state.region)?.label || "Filter by Region";

  app.innerHTML = `
    <section class="controls">
      <label class="search">
        ${ICON_SEARCH}
        <input id="searchInput" type="search" placeholder="Search for a country..." value="${esc(state.name)}" autocomplete="off" aria-label="Search for a country" />
      </label>
      <div class="select" id="select">
        <button class="select__button" id="selectBtn" type="button" aria-haspopup="listbox" aria-expanded="false">
          <span id="selectLabel">${esc(regionLabel)}</span>${ICON_CHEVRON}
        </button>
        <ul class="select__list" id="selectList" role="listbox">
          <li><button class="select__option" type="button" role="option" data-value="" aria-selected="${state.region === ""}">All regions</button></li>
          ${REGIONS.map(
            (r) => `<li><button class="select__option" type="button" role="option" data-value="${r.value}" aria-selected="${state.region === r.value}">${r.label}</button></li>`
          ).join("")}
        </ul>
      </div>
    </section>
    <section id="results" aria-live="polite"></section>`;

  const input = document.getElementById("searchInput");
  let timer;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.name = input.value;
      loadCountries();
    }, 350);
  });

  const select = document.getElementById("select");
  const btn = document.getElementById("selectBtn");
  const setOpen = (open) => {
    select.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", String(open));
  };
  btn.addEventListener("click", (e) => { e.stopPropagation(); setOpen(!select.classList.contains("open")); });
  document.getElementById("selectList").addEventListener("click", (e) => {
    const opt = e.target.closest(".select__option");
    if (!opt) return;
    state.region = opt.dataset.value;
    document.getElementById("selectLabel").textContent = state.region ? opt.textContent : "Filter by Region";
    select.querySelectorAll(".select__option").forEach((o) => o.setAttribute("aria-selected", String(o === opt)));
    setOpen(false);
    loadCountries();
  });
  document.addEventListener("click", function close(e) {
    if (!document.body.contains(select)) return document.removeEventListener("click", close);
    if (!select.contains(e.target)) setOpen(false);
  });
  select.addEventListener("keydown", (e) => { if (e.key === "Escape") { setOpen(false); btn.focus(); } });

  loadCountries();
}

async function loadCountries() {
  const results = document.getElementById("results");
  if (!results) return;
  const id = ++reqId;
  results.innerHTML = `<div class="spinner" role="status" aria-label="Loading"></div>`;

  try {
    const list = (await request(buildUrl())).map(normalize);
    if (id !== reqId) return; // eskirgan so'rov
    if (!list.length) {
      results.innerHTML = `<p class="state">No countries found.</p>`;
      return;
    }
    results.innerHTML = `<div class="grid">${list.map(cardHTML).join("")}</div>`;
  } catch (err) {
    if (id !== reqId) return;
    results.innerHTML = `<div class="state"><p>Could not load countries. Check your connection and try again.</p><button type="button" id="retry">Try again</button></div>`;
    document.getElementById("retry").addEventListener("click", loadCountries);
  }
}

function cardHTML(c) {
  return `
    <a class="card" href="#/country/${encodeURIComponent(c.code || c.name)}">
      <img class="card__flag" src="${esc(c.flag)}" alt="Flag of ${esc(c.name)}" loading="lazy" />
      <div class="card__body">
        <h2 class="card__name">${esc(c.name)}</h2>
        <p class="card__row"><b>Population:</b> ${nf.format(c.population)}</p>
        <p class="card__row"><b>Region:</b> ${esc(c.region)}</p>
        <p class="card__row"><b>Capital:</b> ${esc(c.capital || "—")}</p>
      </div>
    </a>`;
}

/* ====== DAVLAT SAHIFASI ====== */
async function renderDetail(code) {
  app.innerHTML = `
    <a class="back" href="#/">${ICON_ARROW}<span>Back</span></a>
    <div class="spinner" role="status" aria-label="Loading"></div>`;
  const id = ++reqId;

  try {
    let list = await request(`${API_BASE}/${encodeURIComponent(code)}`);
    if (!list.length) list = await request(`${API_BASE}/name/${encodeURIComponent(code)}`);
    if (id !== reqId) return;
    if (!list.length) {
      app.innerHTML = `<a class="back" href="#/">${ICON_ARROW}<span>Back</span></a><p class="state">Country not found.</p>`;
      return;
    }
    const c = normalize(list[0]);
    document.title = `${c.name} | Where in the world?`;

    // Chegaradosh davlatlar nomlarini olish
    const borderNames = await Promise.all(
      c.borders.map(async (b) => {
        try {
          const r = await request(`${API_BASE}/${encodeURIComponent(b)}`);
          const n = r[0] ? normalize(r[0]) : null;
          return { code: b, name: n ? n.name : b };
        } catch (e) {
          return { code: b, name: b };
        }
      })
    );
    if (id !== reqId) return;

    app.innerHTML = `
      <a class="back" href="#/">${ICON_ARROW}<span>Back</span></a>
      <article class="detail">
        <img class="detail__flag" src="${esc(c.flag)}" alt="Flag of ${esc(c.name)}" />
        <div>
          <h1 class="detail__name">${esc(c.name)}</h1>
          <div class="detail__cols">
            <div class="detail__col">
              <p><b>Native Name:</b> ${esc(c.nativeName)}</p>
              <p><b>Population:</b> ${nf.format(c.population)}</p>
              <p><b>Region:</b> ${esc(c.region)}</p>
              <p><b>Sub Region:</b> ${esc(c.subregion || "—")}</p>
              <p><b>Capital:</b> ${esc(c.capital || "—")}</p>
            </div>
            <div class="detail__col">
              <p><b>Top Level Domain:</b> ${esc(c.tld || "—")}</p>
              <p><b>Currencies:</b> ${esc(c.currencies || "—")}</p>
              <p><b>Languages:</b> ${esc(c.languages || "—")}</p>
            </div>
          </div>
          <div class="borders">
            <span class="borders__title">Border Countries:</span>
            ${
              borderNames.length
                ? `<div class="borders__list">${borderNames
                    .map((b) => `<a class="borders__item" href="#/country/${encodeURIComponent(b.code)}">${esc(b.name)}</a>`)
                    .join("")}</div>`
                : `<span class="borders__none">None</span>`
            }
          </div>
        </div>
      </article>`;
  } catch (err) {
    if (id !== reqId) return;
    app.innerHTML = `<a class="back" href="#/">${ICON_ARROW}<span>Back</span></a>
      <div class="state"><p>Could not load this country.</p><button type="button" id="retry">Try again</button></div>`;
    document.getElementById("retry").addEventListener("click", () => renderDetail(code));
  }
}

/* ====== ROUTER (hash) — sahifa yangilansa ham ishlaydi ====== */
function route() {
  const m = location.hash.match(/^#\/country\/(.+)$/);
  if (m) {
    renderDetail(decodeURIComponent(m[1]));
  } else {
    renderHome();
  }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
route();
