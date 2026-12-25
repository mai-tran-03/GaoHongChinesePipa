import {
    CSV_URL,
    MONTH_INDEX,
    getTagClass,
    escapeHtml,
    parseCSV,
} from "./events.js";
const MAX_FEATURED_EVENTS = 4;

function resolveEventDate(event) {
    const monthIdx = MONTH_INDEX[String(event.month || "").toLowerCase().trim()];
    if (monthIdx === undefined) return null;

    const headerYear = String(event.monthHeader || "").match(/\b(19|20)\d{2}\b/);
    let year = headerYear ? parseInt(headerYear[0], 10) : null;

    if (!year) {
        const seasonMatch = String(event.year || "").match(/(\d{4})/);
        if (!seasonMatch) return null;
        const startYear = parseInt(seasonMatch[1], 10);
        year = monthIdx >= 7 ? startYear : startYear + 1;
    }

    const dayMatch = String(event.day || "").match(/\d+/);
    const day = dayMatch ? parseInt(dayMatch[0], 10) : 1;
    return new Date(year, monthIdx, day, 23, 59, 59, 999);
}

async function loadFeaturedEvents() {
    const slider = document.getElementById("featured-events-slider");
    if (!slider) return;

    try {
        const response = await fetch(CSV_URL);
        if (!response.ok) {
            throw new Error(`Spreadsheet request failed: ${response.status}`);
        }

        const rows = parseCSV(await response.text());
        if (rows.length === 0) return;

        const headers = rows[0].map(h => h.trim().toLowerCase());
        const colIndex = Object.fromEntries(headers.map((h, i) => [h, i]));
        const getCell = (row, name) => {
            const idx = colIndex[name];
            return idx === undefined ? "" : (row[idx] || "").trim();
        };

        const events = rows
            .slice(1)
            .map(row => ({
                year: getCell(row, "year"),
                monthHeader: getCell(row, "month-header"),
                day: getCell(row, "day"),
                month: getCell(row, "month"),
                tag: getCell(row, "event-tag") || getCell(row, "tag"),
                time: getCell(row, "event-time") || getCell(row, "time"),
                title: getCell(row, "event-name") || getCell(row, "title"),
                description: getCell(row, "event-desc") || getCell(row, "description"),
                location: getCell(row, "event-location") || getCell(row, "location"),
            }))
            .filter(event => event.title);

        const now = new Date();
        now.setHours(0, 0, 0, 0);

        const upcoming = events
            .map(event => ({ event, date: resolveEventDate(event) }))
            .filter(({ date }) => date !== null && date >= now)
            .sort((a, b) => a.date - b.date)
            .slice(0, MAX_FEATURED_EVENTS);

        if (upcoming.length === 0) {
            slider.innerHTML = `
                <div class="event-card">
                    <div class="event-content">
                        <h3 class="event-title">No upcoming events</h3>
                        <p class="event-desc">See the full calendar for recent performances.</p>
                    </div>
                </div>
            `;
            return;
        }

        slider.innerHTML = upcoming.map(({ event, date }) => {
            const formattedDate = date.toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
            });
            const dateLabel = event.time ? `${formattedDate}, ${event.time}` : formattedDate;

            return `
                <div class="event-card">
                    <div class="event-badge ${escapeHtml(getTagClass(event.tag))}">${escapeHtml(event.tag || "Event")}</div>
                    <div class="event-content">
                        <span class="event-date">${escapeHtml(dateLabel)}</span>
                        <h3 class="event-title">${escapeHtml(event.title)}</h3>
                        ${event.description ? `<p class="event-desc">${escapeHtml(event.description)}</p>` : ""}
                    </div>
                </div>
            `;
        }).join("");
    } catch (error) {
        console.error("Failed to load featured events:", error);
        slider.innerHTML = `
            <div class="event-card">
                <div class="event-content">
                    <h3 class="event-title">Unable to load events</h3>
                    <p class="event-desc">${escapeHtml(error.message)}</p>
                </div>
            </div>
        `;
    }
}

document.addEventListener("DOMContentLoaded", loadFeaturedEvents);
