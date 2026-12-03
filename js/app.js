
"use strict";

/* =========================================================
   CONFIGURATION & STATE
========================================================= */

const DATA = {
  config: null,
  bookmarks: null
};

const STORAGE_KEY = "personal-startpage-bookmarks-v2";

const SEARCH_ENGINES = {
  ddg: q => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
  google: q => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  bing: q => `https://www.bing.com/search?q=${encodeURIComponent(q)}`,
  brave: q => `https://search.brave.com/search?q=${encodeURIComponent(q)}`,
  baidu: q => `https://www.baidu.com/s?wd=${encodeURIComponent(q)}`,

  reddit: q => `https://www.reddit.com/search/?q=${encodeURIComponent(q)}`,
  yt: q => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  github: q => `https://github.com/search?q=${encodeURIComponent(q)}`,
  gitlab: q => `https://gitlab.com/search?search=${encodeURIComponent(q)}`,
  x: q => `https://x.com/search?q=${encodeURIComponent(q)}`,
  twitter: q => `https://x.com/search?q=${encodeURIComponent(q)}`,
  spotify: q => `https://open.spotify.com/search/${encodeURIComponent(q)}`,
  gmaps: q => `https://www.google.com/maps/search/${encodeURIComponent(q)}`,

  "wiki en": q => `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`,
  "wiki id": q => `https://id.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`,

  "forum theotown": q =>
    `https://forum.theotown.com/search.php?keywords=${encodeURIComponent(q)}`,

  xda: q => `https://xdaforums.com/search/?q=${encodeURIComponent(q)}`,
  google: q => `https://www.google.com/search?q=${encodeURIComponent(q)}`
};

const CLOCKS = [
  { name: "LOCAL", zone: null },
  { name: "UTC", zone: "UTC" },
  { name: "TOKYO", zone: "Asia/Tokyo" },
  { name: "MOSCOW", zone: "Europe/Moscow" },
  { name: "AMSTERDAM", zone: "Europe/Amsterdam" },
  { name: "NEW YORK", zone: "America/New_York" },
  { name: "SAN FRANCISCO", zone: "America/Los_Angeles" }
];

let toastTimer = null;
let modalCallback = null;


/* =========================================================
   HELPERS
========================================================= */

const $ = selector => document.querySelector(selector);

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("visible");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    element.classList.remove("visible");
  }, 2300);
}

function formatTime(date, timezone) {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    ...(timezone ? { timeZone: timezone } : {})
  }).format(date);
}

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getAladhanDate(date = new Date()) {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();

  return `${day}-${month}-${year}`;
}

async function fetchJSON(url) {
  const response = await fetch(url, {
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.json();
}


/* =========================================================
   INITIALIZATION
========================================================= */

async function initialize() {
  try {
    const [config, bookmarks] = await Promise.all([
      fetchJSON("webdata/config.json"),
      fetchJSON("webdata/bookmarks.json")
    ]);

    DATA.config = config;
    DATA.bookmarks = bookmarks;

    initializeBanner();
    initializeSearch();
    initializeBookmarkSystem();

    updateLocalDate();
    updateLocalDeviceTime();
    updateWorldClocks();
    updateEpoch();

    loadHijriAndPrayer();
    loadWeather();

    setInterval(updateLocalDeviceTime, 1000);
    setInterval(updateWorldClocks, 1000);
    setInterval(updateEpoch, 1000);

    // Refresh date-dependent widgets after local midnight.
    setInterval(checkDateChange, 30000);

  } catch (error) {
    console.error("Initialization failed:", error);
    toast("Could not load website data. Check webdata files.");
  }
}


/* =========================================================
   BANNER
========================================================= */

function initializeBanner() {
  const image = $("#banner");
  image.src = DATA.config.banner;

  image.onerror = () => {
    image.style.display = "none";
    image.parentElement.style.background =
      "linear-gradient(110deg, #292342, #171625)";
  };
}


/* =========================================================
   LOCAL GREGORIAN DATE & TIME
========================================================= */

function updateLocalDate() {
  const now = new Date();

  $("#gregorian-date").textContent =
    new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(now);

  $("#calendar-meta").textContent =
    `Local device · ${Intl.DateTimeFormat().resolvedOptions().timeZone}`;
}

function updateLocalDeviceTime() {
  const now = new Date();

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(now).map(part => [part.type, part.value])
  );

  $("#local-device-time").textContent =
    `${parts.weekday}, ${parts.month} ${parts.day} | ${parts.hour}:${parts.minute}`;
}

let lastLocalDate = getLocalDateString();

function checkDateChange() {
  const currentDate = getLocalDateString();

  if (currentDate !== lastLocalDate) {
    lastLocalDate = currentDate;

    updateLocalDate();
    loadHijriAndPrayer();
  }
}


/* =========================================================
   WORLD CLOCKS & UNIX EPOCH
========================================================= */

function updateWorldClocks() {
  const now = new Date();

  $("#clock-list").innerHTML = CLOCKS.map(clock => `
    <div class="clock-item">
      <span class="clock-city">${escapeHTML(clock.name)}</span>
      <strong class="clock-time">
        ${formatTime(now, clock.zone)}
      </strong>
    </div>
  `).join("");
}

function updateEpoch() {
  $("#unix-time").textContent =
    Math.floor(Date.now() / 1000);
}

$("#copy-epoch").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("#unix-time").textContent);
    toast("Unix timestamp copied");
  } catch {
    toast("Clipboard access unavailable");
  }
});


/* =========================================================
   ALADHAN: HIJRI DATE & PRAYER TIMES
========================================================= */

function estimateDhuha(sunrise, offsetMinutes = 15) {
  if (!sunrise || !/^\d{2}:\d{2}$/.test(sunrise)) {
    return "--:--";
  }

  const [hours, minutes] = sunrise.split(":").map(Number);
  const total = hours * 60 + minutes + offsetMinutes;

  const resultHours = Math.floor(total / 60) % 24;
  const resultMinutes = total % 60;

  return [
    String(resultHours).padStart(2, "0"),
    String(resultMinutes).padStart(2, "0")
  ].join(":");
}

function renderPrayerData(response) {
  if (response.code !== 200 || !response.data) {
    throw new Error("Invalid Aladhan response");
  }

  const { timings } = response.data;
  const { hijri } = response.data.date;

  // Gregorian date is intentionally NOT taken from Aladhan.
  // It is rendered using the visitor's local device clock.
  $("#hijri-date").textContent =
    `${hijri.day} ${hijri.month.en} ${hijri.year} AH`;

  $("#prayer-date").textContent =
    `${hijri.day} ${hijri.month.en} ${hijri.year} AH`;

  const offset = DATA.config.prayer.dhuhaOffsetMinutes ?? 15;

  const prayers = [
    ["Subuh", timings.Fajr],
    ["Dhuha", estimateDhuha(timings.Sunrise, offset)],
    ["Dzuhur", timings.Dhuhr],
    ["Asr", timings.Asr],
    ["Maghrib", timings.Maghrib],
    ["Isya", timings.Isha]
  ];

  $("#prayer-list").innerHTML = prayers.map(([name, time]) => `
    <div class="prayer-row">
      <span>${escapeHTML(name)}</span>
      <strong>${escapeHTML(time)}</strong>
    </div>
  `).join("");
}

async function loadHijriAndPrayer() {
  const settings = DATA.config.prayer;

  const params = new URLSearchParams({
    latitude: settings.latitude,
    longitude: settings.longitude,
    method: settings.method,
    school: settings.school,
    timezonestring: settings.timezone
  });

  const date = getAladhanDate();

  const url =
    `https://api.aladhan.com/v1/timings/${date}?${params.toString()}`;

  try {
    const response = await fetchJSON(url);
    renderPrayerData(response);
  } catch (error) {
    console.error("Aladhan error:", error);
    $("#hijri-date").textContent = "Hijri date unavailable";
    $("#prayer-date").textContent = "API unavailable";
    $("#prayer-list").innerHTML =
      '<div class="loading-text">Could not retrieve prayer times.</div>';
  }
}


/* =========================================================
   OPEN-METEO WEATHER
========================================================= */

function weatherDescription(code) {
  const descriptions = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Slight snowfall",
    73: "Moderate snowfall",
    75: "Heavy snowfall",
    80: "Rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm with hail",
    99: "Heavy thunderstorm"
  };

  return descriptions[code] || "Unknown conditions";
}

function weatherSymbol(code) {
  if (code === 0) return "☀";
  if ([1, 2].includes(code)) return "◐";
  if ([3, 45, 48].includes(code)) return "☁";
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return "☂";
  if ([95, 96, 99].includes(code)) return "ϟ";
  if ([71, 73, 75].includes(code)) return "❄";
  return "◌";
}

async function loadWeather() {
  const settings = DATA.config.weather;

  const params = new URLSearchParams({
    latitude: settings.latitude,
    longitude: settings.longitude,
    current: [
      "temperature_2m",
      "relative_humidity_2m",
      "apparent_temperature",
      "is_day",
      "precipitation",
      "weather_code",
      "wind_speed_10m"
    ].join(","),
    timezone: "Asia/Jakarta"
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params}`;

  try {
    const response = await fetchJSON(url);
    const current = response.current;

    $("#weather-temp").textContent =
      `${Math.round(current.temperature_2m)}°`;

    $("#weather-feels").textContent =
      `${Math.round(current.apparent_temperature)}°`;

    $("#weather-humidity").textContent =
      `${current.relative_humidity_2m}%`;

    $("#weather-wind").textContent =
      `${Math.round(current.wind_speed_10m)} km/h`;

    $("#weather-icon").textContent =
      weatherSymbol(current.weather_code);

    $("#weather-description").textContent =
      weatherDescription(current.weather_code);

  } catch (error) {
    console.error("Weather error:", error);
    $("#weather-description").textContent = "Weather unavailable";
  }
}


/* =========================================================
   SEARCH SHORTCUTS
========================================================= */

function openSearchURL(url) {
  if (DATA.config.search.openInNewTab) {
    window.open(url, "_blank", "noopener,noreferrer");
  } else {
    window.location.href = url;
  }
}

function performSearch(rawQuery) {
  const input = rawQuery.trim();
  if (!input) return;

  // Utility commands
  if (input.startsWith("/")) {
    const [command, ...args] = input.slice(1).split(/\s+/);
    const query = args.join(" ");

    if (command === "calc") {
      showCalculator(query);
      return;
    }

    if (command === "unit") {
      showUnitConverter(query);
      return;
    }

    if (command === "help") {
      showSearchHelp();
      return;
    }

    if (command === "saved") {
      $("#bookmark-filter").focus();
      $("#bookmark-filter").scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (command === "add") {
      showBookmarkForm();
      return;
    }

    toast(`Unknown command: /${command}`);
    return;
  }

  // Search shortcuts
  if (input.startsWith("@")) {
    const withoutPrefix = input.slice(1);
    const firstSpace = withoutPrefix.indexOf(" ");

    const shortcut = firstSpace === -1
      ? withoutPrefix.toLowerCase()
      : withoutPrefix.slice(0, firstSpace).toLowerCase();

    const query = firstSpace === -1
      ? ""
      : withoutPrefix.slice(firstSpace + 1).trim();

    if (!query) {
      toast("Enter a search query after the shortcut");
      return;
    }

    // Reddit subreddit syntax: @reddit r/linuxmint keywords
    if (shortcut === "reddit" && /^r\/[^\s]+/i.test(query)) {
      const match = query.match(/^(r\/[^\s]+)\s*(.*)$/i);
      const subreddit = match[1];
      const keywords = match[2];

      const url = keywords
        ? `https://www.reddit.com/${subreddit}/search/?q=${encodeURIComponent(keywords)}`
        : `https://www.reddit.com/${subreddit}/`;

      openSearchURL(url);
      return;
    }

    // Aliases
    const aliases = {
      "youtube": "yt",
      "twitter": "x",
      "duckduckgo": "ddg",
      "wiki-en": "wiki en",
      "wiki-id": "wiki id",
      "theotown": "forum theotown"
    };

    const resolved = aliases[shortcut] || shortcut;

    // Multiword shortcuts
    const multiword = [
      "forum theotown",
      "wiki en",
      "wiki id"
    ];

    let engine = resolved;
    let finalQuery = query;

    if (multiword.includes(`${shortcut} ${query.split(" ")[0]}`)) {
      const parts = query.split(" ");
      engine = `${shortcut} ${parts.shift()}`;
      finalQuery = parts.join(" ");
    }

    if (engine === "forum theotown") {
      engine = "forum theotown";
    }

    const builder = SEARCH_ENGINES[engine];

    if (!builder) {
      toast(`Unknown search shortcut: @${shortcut}`);
      return;
    }

    if (!finalQuery) {
      toast("Enter a search query");
      return;
    }

    openSearchURL(builder(finalQuery));
    return;
  }

  // Plain search defaults to DuckDuckGo.
  openSearchURL(SEARCH_ENGINES[DATA.config.search.default](input));
}

$("#search-form").addEventListener("submit", event => {
  event.preventDefault();
  performSearch($("#search-input").value);
});

$("#search-help").addEventListener("click", showSearchHelp);


/* =========================================================
   MODAL SYSTEM
========================================================= */

function openModal(title, content, callback = null) {
  $("#modal-title").textContent = title;
  $("#modal-content").innerHTML = content;
  $("#modal-backdrop").hidden = false;
  modalCallback = callback;
}

function closeModal() {
  $("#modal-backdrop").hidden = true;
  $("#modal-content").innerHTML = "";
  modalCallback = null;
}

$("#modal-close").addEventListener("click", closeModal);

$("#modal-backdrop").addEventListener("click", event => {
  if (event.target === $("#modal-backdrop")) {
    closeModal();
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeModal();
});


/* =========================================================
   SEARCH HELP
========================================================= */

function showSearchHelp() {
  openModal("SEARCH COMMANDS", `
    <div class="modal-help">
      <strong>Search shortcuts</strong><br>
      <code>@reddit linux mint</code><br>
      <code>@reddit r/linuxmint customization</code><br>
      <code>@yt theotown tutorial</code><br>
      <code>@forum theotown plugin help</code><br>
      <code>@xda android custom rom</code><br>
      <code>@github javascript parser</code><br>
      <code>@wiki en information system</code><br>
      <code>@wiki id sistem informasi</code><br>
      <code>@google search terms</code><br>
      <code>@ddg search terms</code><br><br>

      <strong>Utilities</strong><br>
      <code>/calc 4^4</code> — calculator<br>
      <code>/unit 100 km to miles</code> — converter<br>
      <code>/saved</code> — focus bookmark filter<br>
      <code>/add</code> — add bookmark<br>
      <code>/help</code> — show this help
    </div>
  `);
}


/* =========================================================
   CALCULATOR
   Safe recursive-descent parser; no eval().
========================================================= */

function calculateExpression(expression) {
  const tokens = expression.match(
    /(?:\d+(?:\.\d*)?|\.\d+)|(?:[()+\-*/%^])/g
  );

  if (!tokens || tokens.join("") !== expression.replace(/\s+/g, "")) {
    throw new Error("Invalid expression");
  }

  let position = 0;

  function peek() {
    return tokens[position];
  }

  function consume() {
    return tokens[position++];
  }

  function parsePrimary() {
    const token = consume();

    if (token === "(") {
      const value = parseAdditive();

      if (consume() !== ")") {
        throw new Error("Missing closing parenthesis");
      }

      return value;
    }

    if (token === "+") return parsePrimary();
    if (token === "-") return -parsePrimary();

    const number = Number(token);

    if (!Number.isFinite(number)) {
      throw new Error("Invalid number");
    }

    return number;
  }

  function parsePower() {
    const left = parsePrimary();

    if (peek() === "^") {
      consume();
      return Math.pow(left, parseUnary());
    }

    return left;
  }

  function parseUnary() {
    if (peek() === "+") {
      consume();
      return parseUnary();
    }

    if (peek() === "-") {
      consume();
      return -parseUnary();
    }

    return parsePower();
  }

  function parseMultiplicative() {
    let value = parseUnary();

    while (["*", "/", "%"].includes(peek())) {
      const operator = consume();
      const right = parseUnary();

      if (operator === "*") value *= right;
      if (operator === "/") value /= right;
      if (operator === "%") value %= right;
    }

    return value;
  }

  function parseAdditive() {
    let value = parseMultiplicative();

    while (peek() === "+" || peek() === "-") {
      const operator = consume();
      const right = parseMultiplicative();

      value = operator === "+"
        ? value + right
        : value - right;
    }

    return value;
  }

  const result = parseAdditive();

  if (position !== tokens.length || !Number.isFinite(result)) {
    throw new Error("Invalid or undefined result");
  }

  return result;
}

function showCalculator(initial = "") {
  openModal("CALCULATOR", `
    <div class="modal-form">
      <label>
        Expression
        <input id="calc-input" value="${escapeHTML(initial)}"
          placeholder="e.g. 4^4 + 10 / 2">
      </label>

      <button id="calc-run" type="button">CALCULATE</button>
      <div id="calc-result" class="modal-result">Result will appear here.</div>

      <div class="modal-help">
        Supports +, -, *, /, %, ^, parentheses and decimals.
      </div>
    </div>
  `);

  const run = () => {
    try {
      const result = calculateExpression($("#calc-input").value);
      $("#calc-result").textContent =
        Number(result.toPrecision(12)).toString();
    } catch (error) {
      $("#calc-result").textContent = error.message;
    }
  };

  $("#calc-run").addEventListener("click", run);
  $("#calc-input").addEventListener("keydown", event => {
    if (event.key === "Enter") run();
  });

  if (initial) run();
}


/* =========================================================
   UNIT CONVERTER
========================================================= */

const UNIT_GROUPS = {
  length: {
    m: 1,
    km: 1000,
    cm: 0.01,
    mm: 0.001,
    mile: 1609.344,
    miles: 1609.344,
    ft: 0.3048,
    feet: 0.3048,
    inch: 0.0254,
    inches: 0.0254
  },

  mass: {
    kg: 1,
    g: 0.001,
    mg: 0.000001,
    lb: 0.45359237,
    lbs: 0.45359237,
    oz: 0.028349523125
  },

  time: {
    s: 1,
    sec: 1,
    second: 1,
    seconds: 1,
    min: 60,
    minute: 60,
    minutes: 60,
    h: 3600,
    hr: 3600,
    hour: 3600,
    hours: 3600,
    day: 86400,
    days: 86400
  },

  data: {
    b: 1,
    byte: 1,
    bytes: 1,
    kb: 1000,
    mb: 1000000,
    gb: 1000000000,
    tb: 1000000000000,
    kib: 1024,
    mib: 1048576,
    gib: 1073741824,
    tib: 1099511627776
  }
};

function convertUnit(value, from, to) {
  from = from.toLowerCase();
  to = to.toLowerCase();

  // Temperature conversion.
  const temperatureUnits = ["c", "celsius", "f", "fahrenheit", "k", "kelvin"];

  if (temperatureUnits.includes(from) && temperatureUnits.includes(to)) {
    let celsius;

    if (["c", "celsius"].includes(from)) celsius = value;
    if (["f", "fahrenheit"].includes(from)) celsius = (value - 32) * 5 / 9;
    if (["k", "kelvin"].includes(from)) celsius = value - 273.15;

    if (["c", "celsius"].includes(to)) return celsius;
    if (["f", "fahrenheit"].includes(to)) return celsius * 9 / 5 + 32;
    if (["k", "kelvin"].includes(to)) return celsius + 273.15;
  }

  for (const group of Object.values(UNIT_GROUPS)) {
    if (group[from] !== undefined && group[to] !== undefined) {
      return value * group[from] / group[to];
    }
  }

  throw new Error("Unsupported or incompatible units");
}

function showUnitConverter(initial = "") {
  openModal("UNIT CONVERTER", `
    <div class="modal-form">
      <label>
        Conversion
        <input id="unit-input"
          value="${escapeHTML(initial)}"
          placeholder="e.g. 100 km to miles">
      </label>

      <button id="unit-run" type="button">CONVERT</button>
      <div id="unit-result" class="modal-result">Result will appear here.</div>

      <div class="modal-help">
        Examples: 100 km to miles, 25 c to f, 2 gb to mb,
        5 kg to lb.
      </div>
    </div>
  `);

  const run = () => {
    const match = $("#unit-input").value.trim().match(
      /^(-?(?:\d+\.?\d*|\.\d+))\s+([a-z]+)\s+(?:to|in)\s+([a-z]+)$/i
    );

    if (!match) {
      $("#unit-result").textContent =
        "Use the format: 100 km to miles";
      return;
    }

    try {
      const result = convertUnit(
        Number(match[1]),
        match[2],
        match[3]
      );

      $("#unit-result").textContent =
        `${Number(match[1])} ${match[2]} = ${Number(result.toPrecision(10))} ${match[3]}`;
    } catch (error) {
      $("#unit-result").textContent = error.message;
    }
  };

  $("#unit-run").addEventListener("click", run);
  $("#unit-input").addEventListener("keydown", event => {
    if (event.key === "Enter") run();
  });

  if (initial) run();
}


/* =========================================================
   BOOKMARK STORAGE
========================================================= */

function getBookmarks() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);

    if (stored) {
      const parsed = JSON.parse(stored);

      if (parsed && Array.isArray(parsed.categories)) {
        return parsed;
      }
    }
  } catch (error) {
    console.error("Bookmark storage error:", error);
  }

  return structuredClone(DATA.bookmarks);
}

function saveBookmarks(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function initializeBookmarkSystem() {
  renderBookmarks();

  $("#bookmark-filter").addEventListener("input", renderBookmarks);
  $("#add-bookmark").addEventListener("click", showBookmarkForm);
  $("#export-bookmarks").addEventListener("click", exportBookmarks);

  $("#import-bookmarks").addEventListener("click", () => {
    $("#import-file").click();
  });

  $("#import-file").addEventListener("change", importBookmarks);
}

function renderBookmarks() {
  const data = getBookmarks();
  const query = $("#bookmark-filter").value.trim().toLowerCase();

  let total = 0;
  let visible = 0;

  const html = data.categories.map((category, categoryIndex) => {
    const links = category.links.filter(link => {
      total++;

      const matches =
        link.name.toLowerCase().includes(query) ||
        link.url.toLowerCase().includes(query) ||
        category.name.toLowerCase().includes(query);

      if (matches) visible++;
      return matches;
    });

    if (links.length === 0) return "";

    return `
      <section class="bookmark-category">
        <div class="category-heading">
          <h3>${escapeHTML(category.name)}</h3>
          <span class="category-count">${links.length}</span>
        </div>

        <div class="bookmark-list">
          ${links.map(link => {
            const domain = getDomain(link.url);

            return `
              <a class="bookmark-link"
                href="${escapeHTML(link.url)}"
                target="_blank"
                rel="noopener noreferrer"
                title="${escapeHTML(link.url)}">

                <span class="bookmark-name">${escapeHTML(link.name)}</span>
                <span class="bookmark-domain">${escapeHTML(domain)}</span>
              </a>
            `;
          }).join("")}
        </div>
      </section>
    `;
  }).join("");

  $("#bookmark-grid").innerHTML =
    html || '<div class="loading-text">No matching bookmarks.</div>';

  $("#bookmark-count").textContent =
    `${visible} / ${total} LINKS`;
}

function getDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}


/* =========================================================
   ADD BOOKMARK
========================================================= */

function showBookmarkForm() {
  const categories = getBookmarks().categories;

  const options = categories.map(category => `
    <option value="${escapeHTML(category.name)}">
      ${escapeHTML(category.name)}
    </option>
  `).join("");

  openModal("ADD BOOKMARK", `
    <form class="modal-form" id="bookmark-form">
      <label>
        Website name
        <input name="name" required placeholder="e.g. GitHub">
      </label>

      <label>
        URL
        <input name="url" type="url" required placeholder="https://example.com">
      </label>

      <label>
        Category
        <select name="category">
          ${options}
          <option value="__new__">+ Create new category</option>
        </select>
      </label>

      <label id="new-category-wrap" hidden>
        New category name
        <input name="newCategory" placeholder="e.g. UTILITIES">
      </label>

      <button type="submit">SAVE BOOKMARK</button>
    </form>
  `);

  const form = $("#bookmark-form");
  const select = form.elements.category;
  const newCategory = $("#new-category-wrap");

  select.addEventListener("change", () => {
    newCategory.hidden = select.value !== "__new__";
  });

  form.addEventListener("submit", event => {
    event.preventDefault();

    const name = form.elements.name.value.trim();
    let url = form.elements.url.value.trim();
    const selected = select.value;

    if (!/^https?:\/\//i.test(url)) {
      toast("Only HTTP and HTTPS links are supported");
      return;
    }

    const data = getBookmarks();

    let categoryName = selected;

    if (selected === "__new__") {
      categoryName = form.elements.newCategory.value.trim();

      if (!categoryName) {
        toast("Enter a category name");
        return;
      }

      if (data.categories.some(
        category => category.name.toLowerCase() === categoryName.toLowerCase()
      )) {
        toast("That category already exists");
        return;
      }

      data.categories.push({
        name: categoryName,
        links: []
      });
    }

    const category = data.categories.find(
      item => item.name === categoryName
    );

    if (!category) {
      toast("Category not found");
      return;
    }

    category.links.push({ name, url });

    saveBookmarks(data);
    renderBookmarks();
    closeModal();
    toast("Bookmark added");
  });
}


/* =========================================================
   IMPORT / EXPORT
========================================================= */

function exportBookmarks() {
  const data = getBookmarks();

  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = "bookmarks.json";
  anchor.click();

  URL.revokeObjectURL(url);
  toast("Bookmarks exported");
}

function importBookmarks(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);

      if (!data || !Array.isArray(data.categories)) {
        throw new Error("Invalid bookmark structure");
      }

      for (const category of data.categories) {
        if (
          typeof category.name !== "string" ||
          !Array.isArray(category.links)
        ) {
          throw new Error("Invalid category");
        }

        for (const link of category.links) {
          if (
            typeof link.name !== "string" ||
            typeof link.url !== "string" ||
            !/^https?:\/\//i.test(link.url)
          ) {
            throw new Error("Invalid bookmark");
          }
        }
      }

      saveBookmarks(data);
      renderBookmarks();
      toast("Bookmarks imported");
    } catch (error) {
      toast(`Import failed: ${error.message}`);
    }

    event.target.value = "";
  };

  reader.readAsText(file);
}


/* =========================================================
   START
========================================================= */

initialize();
