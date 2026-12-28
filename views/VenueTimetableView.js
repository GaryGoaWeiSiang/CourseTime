import TimetableComponent from "../components/timetable-component.js";
        import VenueMonthlyCalendar from "../components/venue-monthly-calendar.js";

        const TTMS_URL = window.location.hostname === "localhost" ||
         window.location.hostname === "127.0.0.1"
    ? "http://web.fc.utm.my/ttms/web_man_webservice_json.cgi"
    : "/api/ttms";
        const FACULTY_CODE = "FSKSM";

        const TTMS_DAY_MAP = {
            1: "Sunday",
            2: "Monday",
            3: "Tuesday",
            4: "Wednesday",
            5: "Thursday",
            6: "Friday",
            7: "Saturday"
        };

        
const VenueTimetableView = {
            components: {

                "timetable-component": TimetableComponent,
                "venue-monthly-calendar": VenueMonthlyCalendar
            },

            data() {
                return {
                    venues: [],
                    selectedVenueCode: "",
                    venueSearch: "",
                    timetableData: [],
                    activeSession: null,
                    loadingVenues: false,
                    loadingSchedule: false,
                    errorMessage: "",
                    noticeMessage: "",
                    scheduleRequestId: 0,
                    venueView: "schedule",
                    monthlyTimetableData: [],
                    cacheDuration: 15 * 60 * 1000,
                };
            },

            computed: {
                filteredVenues() {
                    const keyword = this.venueSearch.toLowerCase();

                    if (!keyword) return this.venues;

                    return this.venues.filter(venue => {
                        const searchable = [
                            venue.nama_ruang,
                            venue.nama_ruang_singkatan,
                            venue.kod_ruang,
                            venue.jenis
                        ].filter(Boolean).join(" ").toLowerCase();

                        return searchable.includes(keyword);
                    });
                },

                selectedVenue() {
                    return this.venues.find(
                        venue => venue.kod_ruang === this.selectedVenueCode
                    ) || null;
                }
            },

            watch: {
                selectedVenueCode(newCode) {
                    if (newCode) {
                        this.fetchVenueSchedule(newCode);
                    } else {
                        this.timetableData = [];
                    }
                }
            },

            async mounted() {
                if (this.$refs.headerRef?.closeSidebar) {
                    this.$refs.headerRef.closeSidebar();
                }

                await this.initialisePage();
            },

            methods: {
                selectVenue(venue) {
                    if (!venue || venue.kod_ruang === this.selectedVenueCode) {
                        return;
                    }

                    this.selectedVenueCode = venue.kod_ruang;
                },

                async initialisePage() {
                    this.loadingVenues = true;
                    this.errorMessage = "";
                    this.noticeMessage = "";

                    try {
                        // Check existing cache first
                        const cachedData = this.getCachedVenueData();

                        if (
                            cachedData &&
                            Array.isArray(cachedData.venues) &&
                            cachedData.activeSession
                        ) {
                            this.venues = cachedData.venues;
                            this.activeSession = cachedData.activeSession;

                            // Restore the previously selected venue
                            const cachedVenueCode = cachedData.selectedVenueCode;

                            const venueExists = this.venues.some(
                                venue => venue.kod_ruang === cachedVenueCode
                            );

                            this.selectedVenueCode = venueExists
                                ? cachedVenueCode
                                : (this.venues[0]?.kod_ruang || "");

                            console.log("Venue information loaded from Session Storage.");

                            return;
                        }

                        // No valid cache: fetch from TTMS
                        const [venues, session] = await Promise.all([
                            this.fetchJSON({
                                entity: "ruang",
                                kod_fakulti: FACULTY_CODE
                            }),

                            this.fetchActiveSession()
                        ]);

                        this.venues = (Array.isArray(venues) ? venues : [])
                            .filter(venue => venue.kod_ruang)
                            .sort((a, b) =>
                                String(a.nama_ruang || "").localeCompare(
                                    String(b.nama_ruang || "")
                                )
                            );

                        this.activeSession = session;

                        if (!this.venues.length) {
                            this.noticeMessage =
                                "The TTMS service did not return any venues for FSKSM.";

                            return;
                        }

                        if (!session) {
                            this.errorMessage =
                                "The active TTMS session and semester could not be determined.";

                            return;
                        }

                        // Select the first venue by default
                        this.selectedVenueCode = this.venues[0].kod_ruang;

                        // Cache the venue information
                        this.saveVenueCache({
                            venues: this.venues,
                            activeSession: this.activeSession,
                            selectedVenueCode: this.selectedVenueCode,
                            schedules: {}
                        });

                    } catch (error) {
                        console.error("Venue page initialisation failed:", error);

                        this.errorMessage =
                            error.message || "Unable to load venue information from TTMS.";

                    } finally {
                        this.loadingVenues = false;
                    }
                },

                getVenueCacheKey() {
                    return "venueTimetableCache_FSKSM";
                },

                getCachedVenueData() {
                    const cacheKey = this.getVenueCacheKey();
                    const cachedData = sessionStorage.getItem(cacheKey);

                    if (!cachedData) return null;

                    try {
                        const parsedData = JSON.parse(cachedData);

                        const cacheAge = Date.now() - parsedData.timestamp;

                        if (cacheAge >= this.cacheDuration) {
                            sessionStorage.removeItem(cacheKey);
                            console.log("Venue timetable cache expired.");
                            return null;
                        }

                        console.log("Venue timetable data restored from cache.");

                        return parsedData.data;

                    } catch (error) {
                        console.error("Unable to read venue timetable cache:", error);

                        sessionStorage.removeItem(cacheKey);

                        return null;
                    }
                },

                saveVenueCache(data) {
                    const cacheKey = this.getVenueCacheKey();

                    const cacheData = {
                        timestamp: Date.now(),
                        data: data
                    };

                    try {
                        sessionStorage.setItem(cacheKey, JSON.stringify(cacheData));

                        console.log("Venue timetable cache updated.");

                    } catch (error) {
                        console.error("Unable to save venue timetable cache:", error);
                    }
                },

                async fetchActiveSession() {
                    const rows = await this.fetchJSON({ entity: "sesisemester" });

                    if (!Array.isArray(rows) || rows.length === 0) {
                        throw new Error("No session/semester records were returned by TTMS.");
                    }

                    const today = this.dateOnly(new Date());

                    const current = rows.find(row => {
                        if (!row.tarikh_mula || !row.tarikh_tamat) return false;
                        return row.tarikh_mula <= today && row.tarikh_tamat >= today;
                    });

                    const selected = current || [...rows].sort((a, b) =>
                        String(b.tarikh_mula || "").localeCompare(
                            String(a.tarikh_mula || "")
                        )
                    )[0];

                    if (!selected?.sesi ||
                        selected.semester === undefined ||
                        selected.semester === null) {
                        throw new Error(
                            "The sesisemester response is missing the sesi or semester field."
                        );
                    }

                    return {
                        sesi: selected.sesi,
                        semester: selected.semester,
                        tarikh_mula: selected.tarikh_mula || "",
                        tarikh_tamat: selected.tarikh_tamat || ""
                    };
                },

                async fetchVenueSchedule(venueCode) {
                    if (!this.activeSession || !venueCode) return;

                    const requestId = ++this.scheduleRequestId;

                    this.loadingSchedule = true;
                    this.errorMessage = "";

                    this.timetableData = [];
                    this.monthlyTimetableData = [];

                    try {
                        // Check the existing venue cache
                        const cachedData = this.getCachedVenueData();

                        const cachedSchedule =
                            cachedData?.schedules?.[venueCode];

                        if (cachedSchedule) {
                            console.log(
                                `Restoring cached timetable for venue: ${venueCode}`
                            );

                            this.timetableData = cachedSchedule.timetableData || [];
                            this.monthlyTimetableData =
                                cachedSchedule.monthlyTimetableData || [];

                            return;
                        }

                        // No cached schedule: fetch from TTMS
                        const rows = await this.fetchJSON({
                            entity: "jadual_ruang",
                            sesi: this.activeSession.sesi,
                            semester: this.activeSession.semester,
                            kod_ruang: venueCode
                        });

                        if (requestId !== this.scheduleRequestId) return;

                        if (!Array.isArray(rows)) {
                            throw new Error(
                                "The jadual_ruang response is not a JSON array."
                            );
                        }

                        // Convert schedule data
                        const weeklyData = this.convertVenueSchedule(rows, true);
                        const monthlyData = this.convertVenueSchedule(rows, false);

                        this.timetableData = weeklyData;
                        this.monthlyTimetableData = monthlyData;

                        // Update the cache
                        const updatedCache = cachedData || {
                            venues: this.venues,
                            activeSession: this.activeSession,
                            selectedVenueCode: venueCode,
                            schedules: {}
                        };

                        updatedCache.schedules = updatedCache.schedules || {};

                        updatedCache.schedules[venueCode] = {
                            timetableData: weeklyData,
                            monthlyTimetableData: monthlyData
                        };

                        updatedCache.selectedVenueCode = venueCode;

                        this.saveVenueCache(updatedCache);

                    } catch (error) {
                        if (requestId !== this.scheduleRequestId) return;

                        console.error("Venue timetable request failed:", error);

                        this.errorMessage =
                            error.message || "Unable to load this venue's timetable.";

                    } finally {
                        if (requestId === this.scheduleRequestId) {
                            this.loadingSchedule = false;
                        }
                    }
                },

                async fetchJSON(parameters) {
                    const query = new URLSearchParams(parameters);
                    const response = await fetch(`${TTMS_URL}?${query.toString()}`);

                    if (!response.ok) {
                        throw new Error(`TTMS request failed (HTTP ${response.status}).`);
                    }

                    const responseText = await response.text();

                    try {
                        return JSON.parse(responseText);
                    } catch {
                        throw new Error(
                            "TTMS returned a response that could not be parsed as JSON. " +
                            "Please check the service URL and query parameters."
                        );
                    }
                },

                convertVenueSchedule(rows, currentWeekOnly = true) {
                    // const weekStart = this.getSunday(new Date());
                    const converted = [];

                    rows.forEach((slot, index) => {
                        const day = TTMS_DAY_MAP[Number(slot.hari)];
                        const startHour = Number(slot.masa) + 6;

                        if (!day || !Number.isFinite(startHour) ||
                            startHour < 7 || startHour >= 23) {
                            return;
                        }

                        if (currentWeekOnly) {
                            const weekStart = this.getSunday(new Date());

                            const dayIndex = [
                                "Sunday", "Monday", "Tuesday", "Wednesday",
                                "Thursday", "Friday", "Saturday"
                            ].indexOf(day);

                            const occurrenceDate = new Date(weekStart);
                            occurrenceDate.setDate(weekStart.getDate() + dayIndex);

                            const occurrence = this.dateOnly(occurrenceDate);

                            if (slot.tarikh_mula && occurrence < slot.tarikh_mula) return;
                            if (slot.tarikh_tamat && occurrence > slot.tarikh_tamat) return;
                        }

                        const subject = slot.subjek || null;
                        const courseCode =
                            subject?.kod_subjek || slot.kod_perkara || "BOOKING";
                        const section = subject?.seksyen || "";

                        const eventName = subject
                            ? "Course booking"
                            : (slot.kod_perkara || "Reserved booking");

                        converted.push({
                            timetableId: slot.id_jws ||
                                `${slot.hari || "day"}-${slot.masa || index}-${index}`,

                            courseCode: String(courseCode),
                            courseName: eventName,
                            section: String(section),

                            // Venue information
                            venue: this.selectedVenue?.nama_ruang_singkatan ||
                                this.selectedVenue?.nama_ruang || "",

                            venueName: this.selectedVenue?.nama_ruang || "",
                            venueCode: this.selectedVenue?.kod_ruang || "",

                            // Schedule information
                            day,
                            start: this.formatTime(startHour),
                            end: this.formatTime(startHour + 1),

                            // Booking information
                            bookingType: subject ? "course" : "event",
                            eventCode: slot.kod_perkara || "",
                            dateStart: slot.tarikh_mula || "",
                            dateEnd: slot.tarikh_tamat || ""
                        });
                    });

                    return converted.sort((a, b) => {
                        const days = [
                            "Sunday", "Monday", "Tuesday", "Wednesday",
                            "Thursday", "Friday", "Saturday"
                        ];

                        const dayDifference =
                            days.indexOf(a.day) - days.indexOf(b.day);

                        return dayDifference ||
                            this.timeToMinutes(a.start) - this.timeToMinutes(b.start);
                    });
                },

                getSunday(date) {
                    const sunday = new Date(date);
                    sunday.setHours(0, 0, 0, 0);
                    sunday.setDate(sunday.getDate() - sunday.getDay());
                    return sunday;
                },

                dateOnly(date) {
                    const year = date.getFullYear();
                    const month = String(date.getMonth() + 1).padStart(2, "0");
                    const day = String(date.getDate()).padStart(2, "0");
                    return `${year}-${month}-${day}`;
                },

                formatTime(hour) {
                    return `${String(hour).padStart(2, "0")}:00`;
                },

                timeToMinutes(time) {
                    if (!time || !time.includes(":")) {
                        return 0;
                    }

                    const [hour, minute] = time.split(":").map(Number);
                    return (hour * 60) + minute;
                }
            }
        };
VenueTimetableView.template = `<main class="ct-venue-page">
<header class="ct-venue-heading">
<h1><i aria-hidden="true" class="fa fa-building-o"></i> Venue Timetable</h1>
<p>Check room bookings and scheduled activities across FSKSM venues.</p>
</header>
<!-- Venue search and selection -->
<section aria-label="Venue search" class="ct-venue-filter-card">
<div class="ct-field">
<label for="venueSearch">Find a venue</label>
<div class="ct-venue-search-box">
<i aria-hidden="true" class="fa fa-search"></i>
<input :disabled="loadingVenues" autocomplete="off" id="venueSearch" placeholder="Search by venue name, code or room type..." type="search" v-model.trim="venueSearch"/>
<button @click="venueSearch = ''" aria-label="Clear search" class="ct-search-clear" type="button" v-if="venueSearch">
<i aria-hidden="true" class="fa fa-times"></i>
</button>
</div>
</div>
<div class="ct-venue-results-heading">
<span>Available venues</span>
<span class="ct-venue-count">
                        {{ filteredVenues.length }} {{ filteredVenues.length === 1 ? 'venue' : 'venues' }}
                    </span>
</div>
<div class="ct-venue-results-loading" v-if="loadingVenues">
<i aria-hidden="true" class="fa fa-circle-o-notch fa-spin"></i>
                    Loading venues...
                </div>
<div aria-label="Matching venues" class="ct-venue-results" v-else-if="filteredVenues.length &gt; 0">
<button :aria-pressed="selectedVenueCode === venue.kod_ruang" :class="{ 'selected': selectedVenueCode === venue.kod_ruang }" :key="venue.kod_ruang" @click="selectVenue(venue)" class="ct-venue-result" type="button" v-for="venue in filteredVenues">
<span class="ct-venue-result-icon">
<i aria-hidden="true" class="fa fa-building-o"></i>
</span>
<span class="ct-venue-result-info">
<strong>{{ venue.nama_ruang }}</strong>
<span>
                                {{ venue.nama_ruang_singkatan || venue.kod_ruang }}
                                · {{ venue.jenis || 'Type not specified' }}
                            </span>
<span class="ct-venue-result-capacity">
<i aria-hidden="true" class="fa fa-users"></i>
                                Capacity: {{ venue.kapasiti ?? 'Not specified' }}
                            </span>
</span>
<span class="ct-venue-selected-label" v-if="selectedVenueCode === venue.kod_ruang">
<i aria-hidden="true" class="fa fa-check-circle"></i>
                            Selected
                        </span>
<i aria-hidden="true" class="fa fa-chevron-right ct-venue-result-arrow" v-else=""></i>
</button>
</div>
<div class="ct-venue-no-results" v-else-if="!loadingVenues">
<i aria-hidden="true" class="fa fa-search"></i>
<strong>No matching venues found.</strong>
<span>Try searching with another name, code or room type.</span>
</div>
</section>
<div class="ct-venue-loading" v-if="loadingSchedule">
<i aria-hidden="true" class="fa fa-circle-o-notch fa-spin"></i>
<span>Loading venue timetable...</span>
</div>
<div class="ct-venue-notice error" role="alert" v-if="errorMessage">
<i aria-hidden="true" class="fa fa-exclamation-circle"></i>
                {{ errorMessage }}
            </div>
<div class="ct-venue-notice info" v-if="!errorMessage &amp;&amp; noticeMessage">
<i aria-hidden="true" class="fa fa-info-circle"></i>
                {{ noticeMessage }}
            </div>
<!-- Selected venue information -->
<template v-if="selectedVenue &amp;&amp; !loadingVenues">
<section class="ct-venue-meta">
<div class="ct-venue-meta-main">
<span class="ct-venue-current-label">CURRENTLY VIEWING</span>
<strong>{{ selectedVenue.nama_ruang }}</strong>
<span>
                            {{ selectedVenue.nama_ruang_singkatan || 'No abbreviation' }}
                            · {{ selectedVenue.kod_ruang }}
                        </span>
</div>
<div class="ct-venue-meta-item">
<i aria-hidden="true" class="fa fa-tag"></i>
                        {{ selectedVenue.jenis || 'Type not specified' }}
                    </div>
<div class="ct-venue-meta-item">
<i aria-hidden="true" class="fa fa-users"></i>
                        Capacity: {{ selectedVenue.kapasiti ?? 'Not specified' }}
                    </div>
</section>
<div class="ct-venue-legend">
<span><i class="fa fa-calendar-check-o"></i> Scheduled TTMS booking</span>
<span><i class="fa fa-info-circle"></i> Select a timetable entry for details</span>
</div>
<div class="ct-venue-empty" v-if="!loadingSchedule &amp;&amp; timetableData.length === 0 &amp;&amp; !errorMessage">
<i aria-hidden="true" class="fa fa-calendar-o"></i>
<strong>No TTMS bookings found for this venue this week.</strong>
<div>Try another venue or check the active session and semester.</div>
</div>
<!-- Venue timetable view selector -->
<div class="ct-venue-view-switch" v-if="!loadingSchedule &amp;&amp; !errorMessage">
<button :class="{ active: venueView === 'schedule' }" @click="venueView = 'schedule'" type="button">
<i class="fa fa-calendar"></i>
                        Daily / Weekly
                    </button>
<button :class="{ active: venueView === 'monthly' }" @click="venueView = 'monthly'" type="button">
<i class="fa fa-calendar-o"></i>
                        Monthly
                    </button>
</div>
<!-- Existing daily and weekly timetable -->
<timetable-component :timetable-data="timetableData" timetable-type="venue" v-if="!loadingSchedule &amp;&amp; !errorMessage &amp;&amp; venueView === 'schedule'"></timetable-component>
<!-- New monthly calendar -->
<venue-monthly-calendar :booking-data="monthlyTimetableData" v-else-if="!loadingSchedule &amp;&amp; !errorMessage &amp;&amp; venueView === 'monthly'"></venue-monthly-calendar>
</template>
<div class="ct-venue-notice warning">
<i aria-hidden="true" class="fa fa-exclamation-triangle"></i>
                An empty timetable slot means that no booking was returned by TTMS for that time.
                It does not guarantee that the venue is available, because other reservations or
                maintenance may not be represented in this timetable.
            </div>
</main>`;
export default VenueTimetableView;
