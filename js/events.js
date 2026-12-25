export const CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vT2hlcKXwBpTq8s_I0tUPdOeF-BFSnXEWEvb1H05A83_8_voW3zQFjY3XozE5H35WeszxCe658UBD9T/pub?gid=1253251118&single=true&output=csv";

export const KNOWN_TAGS = [
    "concert",
    "lecture",
    "premiere",
    "virtual",
    "collab",
    "award",
    "international",
    "tour",
    "flagship",
];

export const MONTH_INDEX = {
    jan: 0, january: 0,
    feb: 1, february: 1,
    mar: 2, march: 2,
    apr: 3, april: 3,
    may: 4,
    jun: 5, june: 5,
    jul: 6, july: 6,
    aug: 7, august: 7,
    sep: 8, sept: 8, september: 8,
    oct: 9, october: 9,
    nov: 10, november: 10,
    dec: 11, december: 11,
};

export function getTagClass(tagText = "") {
    const tag = tagText.toLowerCase().trim();
    const match = KNOWN_TAGS.find(t => tag.includes(t));
    return `${match || "concert"}-tag`;
}

export function escapeHtml(value = "") {
    return String(value)
        .replace(/&/g, "&")
        .replace(/</g, "<")
        .replace(/>/g, ">")
        .replace(/"/g, '"')
        .replace(/'/g, "'")
}

export function parseCSV(csvText) {
    const rows = [];
    let row = [];
    let field = "";
    let insideQuotes = false;

    for (let index = 0; index < csvText.length; index += 1) {
        const character = csvText[index];
        const nextCharacter = csvText[index + 1];

        if (character === '"') {
            if (insideQuotes && nextCharacter === '"') {
                field += '"';
                index += 1;
            } else {
                insideQuotes = !insideQuotes;
            }
        } else if (character === "," && !insideQuotes) {
            row.push(field);
            field = "";
        } else if ((character === "\n" || character === "\r") && !insideQuotes) {
            if (character === "\r" && nextCharacter === "\n") index += 1;
            row.push(field);
            rows.push(row);
            row = [];
            field = "";
        } else {
            field += character;
        }
    }

    if (field || row.length > 0) {
        row.push(field);
        rows.push(row);
    }

    return rows;
}

function normalizeEvent(raw) {
    return {
        year: raw.year || raw.date?.year || "",
        monthHeader: raw["month-header"] || raw.monthHeader || "",
        day: raw.day || raw.date?.day || "",
        month: raw.month || raw.date?.month || "",
        tag: raw["event-tag"] || raw.tagText || raw.tag || "",
        time: raw["event-time"] || raw.timeText || raw.time || "",
        title: raw["event-name"] || raw.title || "",
        description: raw["event-desc"] || raw.description || "",
        location: raw["event-location"] || raw.location || "",
    };
}

async function fetchEventData() {
    const response = await fetch(CSV_URL);
    if (!response.ok) throw new Error(`Spreadsheet request failed: ${response.status}`);

    const rows = parseCSV(await response.text());
    if (rows.length === 0) return [];

    const headers = rows[0].map(h => h.trim().toLowerCase());
    const colIndex = Object.fromEntries(headers.map((h, i) => [h, i]));

    const requiredHeaders = ["month-header", "day", "month", "event-tag", "event-name"];
    const missing = requiredHeaders.filter(h => !(h in colIndex));
    if (missing.length > 0) {
        throw new Error(`Spreadsheet missing headers: ${missing.join(", ")}`);
    }

    return rows
        .slice(1)
        .map(row => {
            const raw = {};
            headers.forEach(header => {
                raw[header] = (row[colIndex[header]] || "").trim();
            });
            return normalizeEvent(raw);
        })
        // Skip empty rows
        .filter(e => e.title);
}

function renderCard(event) {
    const day = escapeHtml(event.day);
    const monthShort = escapeHtml(event.month.slice(0, 3).toUpperCase());
    const tag = escapeHtml(event.tag);
    const tagCSS = getTagClass(event.tag);
    const time = escapeHtml(event.time);
    const title = escapeHtml(event.title);
    const description = escapeHtml(event.description);
    const location = escapeHtml(event.location);

    return `
        <div class="calendar-card">
            <div class="card-date-badge">
                <span class="day">${day}</span>
                <span class="month">${monthShort}</span>
            </div>
            <div class="card-details">
                <div class="event-meta">
                    ${tag ? `<span class="event-tag ${tagCSS}">${tag}</span>` : ""}
                    ${time ? `<span class="event-time">${time}</span>` : ""}
                </div>
                <h4 class="event-name">${title}</h4>
                ${description ? `<p class="event-desc">${description}</p>` : ""}
                ${location ? `<span class="event-location"> ${location}</span>` : ""}
            </div>
        </div>
    `;
}

function parseSeasonStartYear(yearStr = "") {
    const match = String(yearStr).match(/(\d{4})/);
    return match ? parseInt(match[1], 10) : 0;
}

function getSortableDateValue(event) {
    const monthKey = String(event.month || "").toLowerCase().trim();
    const monthIdx = MONTH_INDEX[monthKey];
    if (monthIdx === undefined) return -Infinity;

    const dayMatch = String(event.day || "").match(/\d+/);
    const day = dayMatch ? parseInt(dayMatch[0], 10) : 1;

    const headerYearMatch = String(event.monthHeader || "").match(/\b(19|20)\d{2}\b/);
    let year = headerYearMatch ? parseInt(headerYearMatch[0], 10) : 0;

    if (!year) {
        const startYear = parseSeasonStartYear(event.year);
        year = monthIdx >= 7 ? startYear : startYear + 1;
    }

    return new Date(year, monthIdx, day).getTime();
}

function renderSeasonLinks(seasons) {
    const nav = document.getElementById("season-links");
    if (!nav) return;

    nav.innerHTML = seasons
        .map(season => `<a href="#${encodeURIComponent(season)}">${escapeHtml(season)}</a>`)
        .join(" | ");
}

async function loadCalendar() {
    const target = document.getElementById("dynamic-calendar-target");
    if (!target) return;

    try {
        const events = await fetchEventData();

        const bySeason = new Map();
        for (const event of events) {
            const season = event.year || "Other";
            if (!bySeason.has(season)) bySeason.set(season, []);
            bySeason.get(season).push(event);
        }

        const sortedSeasons = Array.from(bySeason.keys()).sort(
            (a, b) => parseSeasonStartYear(b) - parseSeasonStartYear(a)
        );

        renderSeasonLinks(sortedSeasons);

        target.innerHTML = sortedSeasons
            .map(season => {
                const seasonEvents = bySeason
                    .get(season)
                    .slice()
                    .sort((a, b) => getSortableDateValue(b) - getSortableDateValue(a));

                const monthGroups = new Map();
                for (const event of seasonEvents) {
                    const header = event.monthHeader || `${event.month} ${event.year}`.trim();
                    if (!monthGroups.has(header)) monthGroups.set(header, []);
                    monthGroups.get(header).push(event);
                }

                const monthsHtml = Array.from(monthGroups.entries())
                    .map(([header, items]) => `
                        <div class="month-group">
                            <h3 class="month-header">${escapeHtml(header)}</h3>
                            ${items.map(renderCard).join("")}
                        </div>
                    `)
                    .join("");

                return `
                    <div id="${escapeHtml(season)}" class="year-section">
                        <div class="calendar-main-title">${escapeHtml(season)} Season Schedule</div>
                        ${monthsHtml}
                    </div>
                `;
            })
            .join("");
    } catch (error) {
        console.error("Error loading calendar events:", error);
        target.innerHTML = "<p>Error loading current calendar items.</p>";
    }
}

// Run the script automatically when the page finishes loading
document.addEventListener("DOMContentLoaded", () => {
    if (document.getElementById("dynamic-calendar-target")) {
        loadCalendar();
    }
});