(() => {
  const MONTHS = [
    "Novnus",
    "Ultcicero",
    "Concis",
    "Rifis",
    "Inder",
    "Gradum",
    "Tristis",
    "Mutare",
    "Harolds",
    "Umbra",
    "Galious",
    "Nocturum",
  ];
  const WEEKDAYS = ["Pythda", "Minda", "Voida", "Ethearda", "Nyda", "Thalsda", "Luda", "Tanzda", "Hestda", "Bethda"];
  const DAYS_PER_MONTH = 30;
  const DAYS_PER_YEAR = 360;
  const PMA_OFFSET = 3673;
  const STORAGE_KEY = "hiraethCalendarPrefsV3";
  const WORLD_TODAY = { year: 76, month: 3, day: 21 };

  const FALLBACK_EVENTS = [
    {
      id: "founding",
      date: "0001-01-01",
      title: "Founding of the Beccin Empire",
      description: "The Beccin Empire is officially established.",
      group: "Historical",
      link: "https://www.hiraeth.wiki/",
    },
    {
      id: "midsummer",
      date: "0076-06-15",
      title: "Midsummer Festival",
      description: "A yearly celebration of the longest day.",
      group: "Holiday",
      link: "https://www.hiraeth.wiki/holidays/midsummer",
    },
  ];

  const LORON_PERIOD = 29.5;
  const PHASES = [
    "New", "Waxing Crescent", "First Quarter", "Waxing Gibbous",
    "Full", "Waning Gibbous", "Last Quarter", "Waning Crescent",
  ];

  const PHASE_DETAILS = {
    New: "Loron is dark. Quiet operations and secrecy are favored.",
    "Waxing Crescent": "A thin crescent rises. Auspicious for beginnings and travel.",
    "First Quarter": "Half-lit Loron favors oaths and declarations.",
    "Waxing Gibbous": "Power gathers. Study and ritual work are favorable.",
    Full: "Loron at peak brightness. Ceremonies and omens are strongest.",
    "Waning Gibbous": "Reflection and repair dominate this phase.",
    "Last Quarter": "Resolve old debts and unfinished vows.",
    "Waning Crescent": "The moon thins. Best for stealth and endings.",
  };

  const PALETTE = ["#8f3f3f", "#3f6f8f", "#567d3a", "#8453a3", "#b6782b", "#25737a"];

  const state = {
    system: "bec",
    theme: "light",
    year: WORLD_TODAY.year,
    monthIndex: WORLD_TODAY.month - 1,
    day: WORLD_TODAY.day,
    selectedDay: WORLD_TODAY.day,
    calendarSlug: "",
    calendarName: "The Chronicles of Hiraeth",
    calendarTheme: null,
    manifest: [],
    events: [],
    categoryColors: new Map(),
    visibleCategories: new Set(),
    searchTerm: "",
    searchMenuOpen: false,
    embedMode: "",
    routeCats: null,
  };

  const els = {};

  document.addEventListener("DOMContentLoaded", () => {
    init().catch((error) => console.error("Calendar init failed", error));
  });

  async function init() {
    cacheElements();
    const prefs = loadPrefs();
    const route = readRouteParams();

    state.theme = route.theme || prefs.theme || "light";
    state.system = route.system || prefs.system || "bec";
    state.year = Number.isFinite(route.year) ? route.year : Number.isFinite(prefs.year) ? prefs.year : WORLD_TODAY.year;
    state.monthIndex = Number.isFinite(route.monthIndex)
      ? route.monthIndex
      : Number.isFinite(prefs.monthIndex)
        ? prefs.monthIndex
        : WORLD_TODAY.month - 1;
    state.day = Number.isFinite(route.day) ? route.day : Number.isFinite(prefs.day) ? prefs.day : WORLD_TODAY.day;
    state.selectedDay = state.day;
    state.searchTerm = route.search || prefs.searchTerm || "";
    state.embedMode = route.embed || "";
    state.routeCats = route.categories;

    applyTheme();
    applyEmbedMode();
    setupStaticUi();
    setupPlanner();

    await loadManifest();

    const slug = route.calendarSlug || prefs.calendarSlug || (state.manifest[0] && state.manifest[0].slug);
    await loadCalendar(slug);

    if (state.routeCats && state.routeCats.size > 0) {
      const valid = new Set([...state.routeCats].filter((cat) => state.categoryColors.has(cat)));
      state.visibleCategories = valid.size ? valid : new Set(state.categoryColors.keys());
    } else if (prefs.categoriesByCalendar && prefs.categoriesByCalendar[state.calendarSlug]) {
      const prefSet = new Set(
        prefs.categoriesByCalendar[state.calendarSlug].filter((cat) => state.categoryColors.has(cat))
      );
      state.visibleCategories = prefSet.size ? prefSet : new Set(state.categoryColors.keys());
    } else {
      state.visibleCategories = new Set(state.categoryColors.keys());
    }

    clampDateState();
    renderAll();
  }

  function cacheElements() {
    els.title = document.getElementById("title");
    els.calendarSelect = document.getElementById("calendar-select");
    els.systemSelect = document.getElementById("calendar-system-select");
    els.themeToggle = document.getElementById("theme-toggle");
    els.aboutButton = document.getElementById("about-button");
    els.aboutModal = document.getElementById("about-modal");
    els.closeAbout = document.getElementById("close-about");

    els.prevMonth = document.getElementById("prev-month");
    els.nextMonth = document.getElementById("next-month");
    els.monthLabel = document.getElementById("month-label");
    els.searchToggle = document.getElementById("search-toggle");
    els.searchDropdown = document.getElementById("search-dropdown");
    els.jumpWorldToday = document.getElementById("jump-world-today");
    els.eventJumpSelect = document.getElementById("event-jump-select");

    els.searchInput = document.getElementById("event-search");
    els.categoryFilters = document.getElementById("category-filters");

    els.dayNames = document.getElementById("day-names");
    els.calendarDays = document.getElementById("calendar-days");
    els.upcomingList = document.getElementById("upcoming-list");

    els.dayDetailsTitle = document.getElementById("day-details-title");
    els.dayDetailsMeta = document.getElementById("day-details-meta");
    els.dayDetailsEvents = document.getElementById("day-details-events");

    els.moonTooltip = document.getElementById("moon-tooltip");
    els.moonWhen = document.getElementById("moon-when");
    els.moonText = document.getElementById("moon-text");
    els.dayEmbed = document.getElementById("day-embed");
  }

  function setupStaticUi() {
    els.systemSelect.value = state.system;
    els.searchInput.value = state.searchTerm;
    syncSearchMenuA11y();

    els.dayNames.innerHTML = "";
    WEEKDAYS.forEach((dayName) => {
      const item = document.createElement("div");
      item.className = "day-name";
      item.title = dayName;
      item.dataset.short = dayName.slice(0, 2);
      item.textContent = dayName;
      els.dayNames.appendChild(item);
    });

    els.prevMonth.addEventListener("click", () => {
      state.monthIndex -= 1;
      if (state.monthIndex < 0) {
        state.monthIndex = 11;
        state.year -= 1;
      }
      selectDay(1);
    });

    els.nextMonth.addEventListener("click", () => {
      state.monthIndex += 1;
      if (state.monthIndex > 11) {
        state.monthIndex = 0;
        state.year += 1;
      }
      selectDay(1);
    });

    els.systemSelect.addEventListener("change", () => {
      state.system = els.systemSelect.value;
      renderAll();
    });

    els.themeToggle.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      applyTheme();
      renderAll();
    });

    els.searchInput.addEventListener("input", () => {
      state.searchTerm = els.searchInput.value.trim();
      renderAll();
    });

    els.searchToggle.addEventListener("click", () => {
      toggleSearchMenu();
    });

    document.addEventListener("click", (event) => {
      if (!state.searchMenuOpen) return;
      if (els.searchDropdown.contains(event.target) || els.searchToggle.contains(event.target)) return;
      closeSearchMenu();
    });

    els.jumpWorldToday.addEventListener("click", () => {
      state.year = WORLD_TODAY.year;
      state.monthIndex = WORLD_TODAY.month - 1;
      state.day = WORLD_TODAY.day;
      state.selectedDay = WORLD_TODAY.day;
      renderAll();
    });

    els.eventJumpSelect.addEventListener("change", () => {
      const eventId = els.eventJumpSelect.value;
      if (!eventId) return;
      const eventItem = state.events.find((item) => item.id === eventId);
      if (!eventItem) return;
      state.year = eventItem.year;
      state.monthIndex = eventItem.monthIndex;
      state.day = eventItem.day;
      state.selectedDay = eventItem.day;
      renderAll();
    });

    els.aboutButton.addEventListener("click", openAbout);
    els.closeAbout.addEventListener("click", closeAbout);
    els.aboutModal.addEventListener("click", (event) => {
      if (event.target === els.aboutModal) closeAbout();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (state.searchMenuOpen) closeSearchMenu({ returnFocus: true });
        closeAbout();
        hideMoonTooltip();
      }
    });
  }

  function syncSearchMenuA11y() {
    const expanded = state.searchMenuOpen;
    els.searchToggle.setAttribute("aria-expanded", String(expanded));
    els.searchDropdown.hidden = !expanded;
    els.searchDropdown.classList.toggle("open", expanded);
  }

  function openSearchMenu() {
    state.searchMenuOpen = true;
    syncSearchMenuA11y();
    els.searchInput.focus();
  }

  function closeSearchMenu({ returnFocus = false } = {}) {
    state.searchMenuOpen = false;
    syncSearchMenuA11y();
    if (returnFocus) els.searchToggle.focus();
  }

  function toggleSearchMenu() {
    if (state.searchMenuOpen) {
      closeSearchMenu();
      return;
    }
    openSearchMenu();
  }

  async function loadManifest() {
    let manifest;
    try {
      const response = await fetch("./calendars/index.json", { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      manifest = await response.json();
      if (!Array.isArray(manifest)) throw new Error("Manifest must be an array");
    } catch (error) {
      console.warn("Failed to load calendars/index.json, using fallback manifest", error);
      manifest = [
        { slug: "default", name: "Hiraeth Core", file: "./calendars/default-hiraeth.json" },
        { slug: "sample", name: "Sample Hiraeth", file: "./calendars/sample_hiraeth_events.json" },
        { slug: "bloodwrite", name: "Curse of the Bloodwrite", file: "./calendars/Curse-of-the-Bloodwrite.json" },
      ];
    }

    state.manifest = manifest.filter((item) => item && item.slug && item.name && item.file);

    els.calendarSelect.innerHTML = "";
    state.manifest.forEach((entry) => {
      const option = document.createElement("option");
      option.value = entry.slug;
      option.textContent = entry.name;
      els.calendarSelect.appendChild(option);
    });

    els.calendarSelect.addEventListener("change", async () => {
      await loadCalendar(els.calendarSelect.value);
      selectDay(1);
    });
  }

  async function loadCalendar(slugCandidate) {
    const entry = state.manifest.find((item) => item.slug === slugCandidate) || state.manifest[0];
    if (!entry) return;

    let raw;
    try {
      const response = await fetch(entry.file, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      raw = await response.json();
    } catch (error) {
      console.warn(`Failed to load ${entry.file}; using fallback events`, error);
      raw = { calendarDisplayName: "Hiraeth Core", events: FALLBACK_EVENTS };
    }

    const normalized = normalizeCalendar(raw, entry.name);
    state.calendarSlug = entry.slug;
    state.calendarName = normalized.calendarDisplayName;
    state.calendarTheme = normalized.colorTheme;
    state.events = normalized.events.sort((a, b) => a.absDay - b.absDay || a.title.localeCompare(b.title));

    els.title.textContent = state.calendarName;
    els.calendarSelect.value = state.calendarSlug;

    rebuildCategoryColors();
    applyCalendarTheme();
  }

  function normalizeCalendar(raw, fallbackName) {
    let calendarDisplayName = fallbackName;
    let colorTheme = null;
    let eventList = [];

    if (Array.isArray(raw)) {
      eventList = raw;
    } else if (raw && typeof raw === "object" && Array.isArray(raw.events)) {
      eventList = raw.events;
      calendarDisplayName = typeof raw.calendarDisplayName === "string" ? raw.calendarDisplayName : fallbackName;
      colorTheme = raw.colorTheme || null;
    } else {
      eventList = FALLBACK_EVENTS;
    }

    const events = [];
    eventList.forEach((item, index) => {
      const normalized = normalizeEvent(item, index);
      if (normalized) events.push(normalized);
    });

    if (!events.length) {
      FALLBACK_EVENTS.forEach((item, index) => {
        const normalized = normalizeEvent(item, index);
        if (normalized) events.push(normalized);
      });
    }

    return {
      calendarDisplayName,
      colorTheme,
      events,
    };
  }

  function normalizeEvent(item, index) {
    if (!item || typeof item !== "object") return null;

    const parsed = parseDate(item.date);
    const title = typeof item.title === "string" ? item.title.trim() : "";
    if (!parsed || !title) return null;

    const category = String(item.category || item.group || "General").trim() || "General";
    const id = item.id ? String(item.id) : `evt-${index}-${formatDate(parsed.year, parsed.month, parsed.day)}`;
    const description = typeof item.description === "string" ? item.description.trim() : "";
    const link = typeof item.link === "string" ? item.link.trim() : "";
    const dateKey = formatDate(parsed.year, parsed.month, parsed.day);
    const monthIndex = parsed.month - 1;

    return {
      id,
      title,
      description,
      link,
      category,
      year: parsed.year,
      monthIndex,
      day: parsed.day,
      dateKey,
      absDay: absDay(parsed.year, monthIndex, parsed.day),
    };
  }

  function parseDate(rawDate) {
    const match = /^(-?\d{1,6})-(\d{1,2})-(\d{1,2})$/.exec(String(rawDate || "").trim());
    if (!match) return null;

    const year = Number.parseInt(match[1], 10);
    const month = Number.parseInt(match[2], 10);
    const day = Number.parseInt(match[3], 10);

    if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 30) return null;
    return { year, month, day };
  }

  function formatDate(year, month, day) {
    const sign = year < 0 ? "-" : "";
    const absYear = String(Math.abs(year)).padStart(4, "0");
    return `${sign}${absYear}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  function rebuildCategoryColors() {
    state.categoryColors.clear();
    const categories = [...new Set(state.events.map((item) => item.category))].sort();

    const themeDot =
      state.theme === "dark"
        ? state.calendarTheme && state.calendarTheme.dark && state.calendarTheme.dark.dot
        : state.calendarTheme && state.calendarTheme.light && state.calendarTheme.light.dot;

    categories.forEach((category, index) => {
      state.categoryColors.set(category, themeDot || PALETTE[index % PALETTE.length]);
    });

    state.visibleCategories = new Set(categories);
  }

  function applyCalendarTheme() {
    // Calendar JSON theme should only influence event coloring, not global UI surfaces.
    // Global UX colors now come only from the site light/dark theme tokens in CSS.
  }

  const travel = document.getElementById("travel");
  let startDate = null;

  function dateAt(index) {
    const withinYear = positiveMod(index, DAYS_PER_YEAR);
    return {
      year: Math.floor(index / DAYS_PER_YEAR),
      monthIndex: Math.floor(withinYear / DAYS_PER_MONTH),
      day: withinYear % DAYS_PER_MONTH + 1,
    };
  }

  function selectedIndex() {
    return absDay(state.year, state.monthIndex, state.selectedDay);
  }

  function setupPlanner() {
    MONTHS.forEach((name, i) => travel.elements.month.add(new Option(name, i)));
    travel.onsubmit = (event) => {
      event.preventDefault();
      selectDate({
        year: travel.elements.year.valueAsNumber - (state.system === "pma" ? PMA_OFFSET : 0),
        monthIndex: Number(travel.elements.month.value),
        day: travel.elements.day.valueAsNumber,
      });
    };
    document.querySelectorAll("[data-step]").forEach((button) => {
      button.onclick = () => selectDate(dateAt(selectedIndex() + Number(button.dataset.step)));
    });
    document.getElementById("anchor-date").onclick = () => {
      startDate = startDate === null ? selectedIndex() : null;
      renderPlanner();
    };
  }

  function renderPlanner() {
    const today = selectedIndex();
    travel.elements.month.value = state.monthIndex;
    travel.elements.day.value = state.selectedDay;
    travel.elements.year.value = state.year + (state.system === "pma" ? PMA_OFFSET : 0);
    document.getElementById("year-era").textContent = state.system.toUpperCase();
    document.getElementById("anchor-date").textContent = startDate === null ? "Mark start date" : "Clear start date";
    const elapsed = document.getElementById("elapsed");
    elapsed.textContent = "";
    if (startDate !== null) {
      const start = dateAt(startDate);
      const days = Math.abs(today - startDate);
      const label = displayDate(start.year, start.monthIndex, start.day);
      elapsed.textContent = days === 0 ? "Start · " + label :
        `${days} day${days === 1 ? "" : "s"} ${today < startDate ? "before" : "after"} ${label}`;
    }

    // Start at tomorrow's midnight so a jump always advances the date.
    const tomorrow = today + 1;
    const age = tomorrow - absDay(80, 0, 1);
    const moons = document.getElementById("moon-dates");
    moons.replaceChildren();
    const events = [0, 0.5].map(fraction => ({
      name: fraction ? "Full" : "New",
      time: tomorrow + positiveMod(fraction * LORON_PERIOD - age, LORON_PERIOD),
    }));
    for (const { name, time } of events.sort((a, b) => a.time - b.time)) {
      const date = dateAt(Math.floor(time));
      const hour = String((time - Math.floor(time)) * 24).padStart(2, "0");
      const button = document.createElement("button");
      button.className = "btn";
      button.textContent = `${name} · ${displayDate(date.year, date.monthIndex, date.day)} · ${hour}:00`;
      button.onclick = () => selectDate(date);
      moons.appendChild(button);
    }
  }

  function renderAll() {
    clampDateState();
    applyCalendarTheme();
    renderMonthLabel();
    renderCategoryFilters();
    renderJumpSelect();
    renderCalendar();
    renderUpcoming();
    renderDayDetails();
    renderPlanner();

    if (state.embedMode === "day") {
      renderDayEmbed();
    }

    updateUrl();
    persistPrefs();
  }

  function clampDateState() {
    state.monthIndex = clamp(state.monthIndex, 0, 11);
    state.day = clamp(state.day, 1, 30);
    state.selectedDay = clamp(state.selectedDay, 1, 30);
  }

  function renderMonthLabel() {
    const monthNumber = state.monthIndex + 1;
    const displayYear = state.system === "pma" ? state.year + PMA_OFFSET : state.year;
    els.monthLabel.textContent = `${MONTHS[state.monthIndex]} (${monthNumber}/12) ${displayYear} ${state.system.toUpperCase()}`;
    els.systemSelect.value = state.system;
  }

  function renderCategoryFilters() {
    const categories = [...state.categoryColors.keys()].sort();
    els.categoryFilters.innerHTML = "";

    categories.forEach((category) => {
      const label = document.createElement("label");
      label.className = "category-chip";

      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = state.visibleCategories.has(category);
      input.addEventListener("change", () => {
        if (input.checked) state.visibleCategories.add(category);
        else state.visibleCategories.delete(category);
        renderAll();
      });

      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.style.backgroundColor = state.categoryColors.get(category);

      label.appendChild(input);
      label.appendChild(swatch);
      label.appendChild(document.createTextNode(category));
      els.categoryFilters.appendChild(label);
    });
  }

  function getVisibleEvents() {
    const needle = state.searchTerm.toLowerCase();
    return state.events.filter((eventItem) => {
      if (!state.visibleCategories.has(eventItem.category)) return false;
      if (!needle) return true;
      return `${eventItem.title} ${eventItem.description} ${eventItem.category} ${eventItem.dateKey}`
        .toLowerCase()
        .includes(needle);
    });
  }

  function renderJumpSelect() {
    const previous = els.eventJumpSelect.value;
    const events = getVisibleEvents();

    els.eventJumpSelect.innerHTML = '<option value="">Jump to event</option>';
    events.forEach((eventItem) => {
      const option = document.createElement("option");
      option.value = eventItem.id;
      option.textContent = `${eventItem.title} (${eventItem.dateKey})`;
      els.eventJumpSelect.appendChild(option);
    });

    if (previous && events.some((eventItem) => eventItem.id === previous)) {
      els.eventJumpSelect.value = previous;
    }
  }

  function renderCalendar() {
    const visibleEvents = getVisibleEvents();
    els.calendarDays.innerHTML = "";

    for (let day = 1; day <= DAYS_PER_MONTH; day += 1) {
      const cell = document.createElement("div");
      cell.className = "day-cell";
      cell.tabIndex = 0;

      if (state.year === WORLD_TODAY.year && state.monthIndex === WORLD_TODAY.month - 1 && day === WORLD_TODAY.day) {
        cell.classList.add("today");
      }
      if (day === state.selectedDay) {
        cell.classList.add("selected");
      }

      const number = document.createElement("div");
      number.className = "day-number";
      number.textContent = day;
      cell.appendChild(number);

      const phase = moonPhase(state.year, state.monthIndex, day);
      const moon = document.createElement("button");
      moon.type = "button";
      moon.className = phase.waxing ? "moon-badge waxing" : "moon-badge waning";
      moon.style.setProperty("--curve", Math.abs(2 * phase.lit - 1));
      moon.style.setProperty("--center", phase.lit > 0.5 ? "#ececec" : "#171717");
      moon.title = `Loron: ${phase.name} (${Math.round(phase.lit * 100)}% lit)`;
      moon.addEventListener("mouseenter", (event) => showMoonTooltip(event, state.year, state.monthIndex, day, phase));
      moon.addEventListener("mousemove", (event) => positionMoonTooltip(event.clientX, event.clientY));
      moon.addEventListener("mouseleave", hideMoonTooltip);
      moon.addEventListener("click", (event) => {
        event.stopPropagation();
        showMoonTooltip(event, state.year, state.monthIndex, day, phase, true);
      });
      cell.appendChild(moon);

      const dayEvents = visibleEvents.filter(
        (eventItem) => eventItem.year === state.year && eventItem.monthIndex === state.monthIndex && eventItem.day === day
      );

      if (dayEvents.length) {
        cell.classList.add("has-events");
        const list = document.createElement("div");
        list.className = "event-list";

        dayEvents.slice(0, 4).forEach((eventItem) => {
          const pill = document.createElement("button");
          pill.type = "button";
          pill.className = "event-pill";
          const swatch = document.createElement("span");
          swatch.className = "swatch";
          swatch.style.backgroundColor = state.categoryColors.get(eventItem.category);
          const text = document.createElement("span");
          text.textContent = eventItem.title;
          pill.appendChild(swatch);
          pill.appendChild(text);
          pill.addEventListener("click", (event) => {
            event.stopPropagation();
            selectDay(day);
          });
          list.appendChild(pill);
        });

        cell.appendChild(list);
      }

      cell.addEventListener("click", () => selectDay(day));
      cell.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectDay(day);
        }
      });

      els.calendarDays.appendChild(cell);
    }
  }

  function renderUpcoming() {
    const events = getVisibleEvents()
      .filter((eventItem) => eventItem.year === state.year && eventItem.monthIndex === state.monthIndex)
      .sort((a, b) => a.day - b.day || a.title.localeCompare(b.title));

    els.upcomingList.innerHTML = "";
    if (!events.length) {
      const item = document.createElement("li");
      item.className = "empty-state";
      item.textContent = "No matching events in this month.";
      els.upcomingList.appendChild(item);
      return;
    }

    events.forEach((eventItem) => {
      const row = document.createElement("li");
      row.className = "upcoming-item";
      const button = document.createElement("button");
      button.type = "button";
      button.innerHTML = `<strong>${escapeHtml(eventItem.title)}</strong><div class="upcoming-date">${escapeHtml(
        `${MONTHS[eventItem.monthIndex]} ${eventItem.day} · ${eventItem.category}`
      )}</div>`;
      button.addEventListener("click", () => selectDate(eventItem));
      row.appendChild(button);
      els.upcomingList.appendChild(row);
    });
  }

  function renderDayDetails() {
    const day = state.selectedDay;
    const phase = moonPhase(state.year, state.monthIndex, day);
    const events = getVisibleEvents()
      .filter((eventItem) => eventItem.year === state.year && eventItem.monthIndex === state.monthIndex && eventItem.day === day)
      .sort((a, b) => a.title.localeCompare(b.title));

    els.dayDetailsTitle.textContent = `${MONTHS[state.monthIndex]} ${day}`;
    els.dayDetailsMeta.textContent = `${weekdayName(state.year, state.monthIndex, day)} · Loron at noon: ${phase.name} (${Math.round(phase.lit * 100)}% lit)`;

    els.dayDetailsEvents.innerHTML = "";
    if (!events.length) {
      els.dayDetailsEvents.innerHTML = '<p class="empty-state">No matching events on this day.</p>';
      return;
    }

    events.forEach((eventItem) => {
      const entry = document.createElement("article");
      entry.className = "day-details-event";
      entry.innerHTML = `<strong>${escapeHtml(eventItem.title)}</strong><p>${escapeHtml(
        eventItem.description || "No additional details."
      )}</p>`;
      if (eventItem.link) {
        const link = document.createElement("a");
        link.href = eventItem.link;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Open reference";
        entry.appendChild(link);
      }
      els.dayDetailsEvents.appendChild(entry);
    });
  }

  function renderDayEmbed() {
    const phase = moonPhase(state.year, state.monthIndex, state.day);
    const events = getVisibleEvents().filter(
      (eventItem) => eventItem.year === state.year && eventItem.monthIndex === state.monthIndex && eventItem.day === state.day
    );

    els.dayEmbed.innerHTML = `
      <h2>${escapeHtml(displayDate(state.year, state.monthIndex, state.day))}</h2>
      <p><strong>${escapeHtml(weekdayName(state.year, state.monthIndex, state.day))}</strong></p>
      <p><strong>Loron:</strong> ${escapeHtml(phase.name)}</p>
      <p>${escapeHtml(PHASE_DETAILS[phase.name] || "")}</p>
      <h3>Events</h3>
      ${
        events.length
          ? events
              .map(
                (eventItem) =>
                  `<p><strong>${escapeHtml(eventItem.title)}</strong> <span class="upcoming-date">(${escapeHtml(
                    eventItem.category
                  )})</span></p>`
              )
              .join("")
          : '<p class="empty-state">No matching events for this day.</p>'
      }
    `;
  }

  function selectDay(day) {
    state.selectedDay = day;
    state.day = day;
    renderAll();
  }

  function selectDate(eventItem) {
    state.year = eventItem.year;
    state.monthIndex = eventItem.monthIndex;
    state.day = eventItem.day;
    state.selectedDay = eventItem.day;
    renderAll();
  }

  let moonPinned = false;
  let moonHideTimer = null;

  function showMoonTooltip(event, year, monthIndex, day, phase, pin = false) {
    els.moonWhen.textContent = displayDate(year, monthIndex, day) + " · " + phase.name + " · " + Math.round(phase.lit * 100) + "% lit";
    els.moonText.textContent = PHASE_DETAILS[phase.name] || "Loron follows a 29.5-day cycle.";
    positionMoonTooltip(event.clientX, event.clientY);
    els.moonTooltip.style.display = "block";
    els.moonTooltip.setAttribute("aria-hidden", "false");

    if (pin) {
      moonPinned = true;
      if (moonHideTimer) clearTimeout(moonHideTimer);
      moonHideTimer = setTimeout(() => {
        moonPinned = false;
        hideMoonTooltip();
      }, 2500);
    }
  }

  function positionMoonTooltip(clientX, clientY) {
    if (els.moonTooltip.style.display !== "block") return;

    const rect = els.moonTooltip.getBoundingClientRect();
    const pad = 12;
    let left = clientX + pad;
    let top = clientY + pad;

    if (left + rect.width > window.innerWidth - 8) left = clientX - rect.width - pad;
    if (top + rect.height > window.innerHeight - 8) top = clientY - rect.height - pad;

    els.moonTooltip.style.left = `${left}px`;
    els.moonTooltip.style.top = `${top}px`;
  }

  function hideMoonTooltip() {
    if (moonPinned) return;
    els.moonTooltip.style.display = "none";
    els.moonTooltip.setAttribute("aria-hidden", "true");
  }

  function moonPhase(year, monthIndex, day) {
    // Planet Pythia samples Delphi noon, with new moon at midnight 1 Novnus 80 BEC.
    const elapsed = absDay(year, monthIndex, day) - absDay(80, 0, 1) + 0.5;
    const cycle = positiveMod(elapsed, LORON_PERIOD) / LORON_PERIOD;
    const quarter = Math.round(cycle * 4);
    const nearQuarter = Math.abs(cycle - quarter / 4) * LORON_PERIOD < 0.5;
    const index = nearQuarter ? (quarter * 2) % 8 : 2 * Math.floor(cycle * 4) + 1;
    const lit = (1 - Math.cos(2 * Math.PI * cycle)) / 2;
    return { name: PHASES[index], lit, waxing: cycle < 0.5 };
  }

  function weekdayName(year, monthIndex, day) {
    const index = positiveMod(absDay(year, monthIndex, day), WEEKDAYS.length);
    return WEEKDAYS[index];
  }

  function absDay(year, monthIndex, day) {
    return year * DAYS_PER_YEAR + monthIndex * DAYS_PER_MONTH + (day - 1);
  }

  function positiveMod(value, mod) {
    return ((value % mod) + mod) % mod;
  }

  function displayDate(year, monthIndex, day) {
    const displayYear = state.system === "pma" ? year + PMA_OFFSET : year;
    return `${MONTHS[monthIndex]} ${day}, ${displayYear} ${state.system.toUpperCase()}`;
  }

  function applyTheme() {
    document.body.setAttribute("data-theme", state.theme);
    els.themeToggle.textContent = state.theme === "dark" ? "Light" : "Dark";
  }

  function applyEmbedMode() {
    document.body.classList.remove("embed", "embed-month", "embed-day");
    if (state.embedMode === "month") document.body.classList.add("embed", "embed-month");
    if (state.embedMode === "day") document.body.classList.add("embed", "embed-day");
  }

  function readRouteParams() {
    const query = new URLSearchParams(window.location.search);
    const hash = window.location.hash.startsWith("#")
      ? new URLSearchParams(window.location.hash.slice(1))
      : new URLSearchParams();

    const pick = (key) => {
      if (query.has(key)) return query.get(key);
      if (hash.has(key)) return hash.get(key);
      return null;
    };

    const system = pick("system");
    const theme = pick("theme");
    const embed = pick("embed");
    const calendarSlug = pick("calendar");
    const search = pick("q") || "";

    const rawYear = pick("year");
    const rawMonth = pick("month");
    const rawDay = pick("day");
    const rawCats = pick("cats");

    let year = Number.NaN;
    if (rawYear !== null) {
      const parsed = Number.parseInt(rawYear, 10);
      if (Number.isFinite(parsed)) year = system === "pma" ? parsed - PMA_OFFSET : parsed;
    }

    let monthIndex = Number.NaN;
    if (rawMonth !== null) {
      const parsed = Number.parseInt(rawMonth, 10);
      if (Number.isFinite(parsed)) monthIndex = clamp(parsed, 1, 12) - 1;
    }

    let day = Number.NaN;
    if (rawDay !== null) {
      const parsed = Number.parseInt(rawDay, 10);
      if (Number.isFinite(parsed)) day = clamp(parsed, 1, 30);
    }

    let categories = null;
    if (rawCats) {
      categories = new Set(
        rawCats
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      );
    }

    return {
      system: system === "pma" ? "pma" : system === "bec" ? "bec" : "",
      theme: theme === "dark" || theme === "light" ? theme : "",
      embed: embed === "month" || embed === "day" ? embed : "",
      calendarSlug: calendarSlug || "",
      search,
      year,
      monthIndex,
      day,
      categories,
    };
  }

  function updateUrl() {
    const params = new URLSearchParams();
    params.set("calendar", state.calendarSlug);
    params.set("system", state.system);
    params.set("year", String(state.system === "pma" ? state.year + PMA_OFFSET : state.year));
    params.set("month", String(state.monthIndex + 1));
    params.set("day", String(state.day));

    const selected = [...state.visibleCategories];
    const all = [...state.categoryColors.keys()];
    if (selected.length && selected.length < all.length) {
      params.set("cats", selected.sort().join(","));
    }

    if (state.searchTerm) params.set("q", state.searchTerm);
    if (state.embedMode) params.set("embed", state.embedMode);

    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (error) {
      console.warn("Failed to load prefs", error);
      return {};
    }
  }

  function persistPrefs() {
    try {
      const existing = loadPrefs();
      const categoriesByCalendar = existing.categoriesByCalendar || {};
      categoriesByCalendar[state.calendarSlug] = [...state.visibleCategories];

      const payload = {
        ...existing,
        theme: state.theme,
        system: state.system,
        year: state.year,
        monthIndex: state.monthIndex,
        day: state.day,
        searchTerm: state.searchTerm,
        calendarSlug: state.calendarSlug,
        categoriesByCalendar,
      };

      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (error) {
      console.warn("Failed to persist prefs", error);
    }
  }

  function openAbout() {
    els.aboutModal.classList.add("open");
    els.aboutModal.setAttribute("aria-hidden", "false");
  }

  function closeAbout() {
    els.aboutModal.classList.remove("open");
    els.aboutModal.setAttribute("aria-hidden", "true");
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function escapeHtml(raw) {
    return String(raw)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }
})();
