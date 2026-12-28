google.charts.load("current", {
            packages: ["corechart", "bar"]
        });

        let googleChartsReady = false;
        google.charts.setOnLoadCallback(() => {
            googleChartsReady = true;
        });

        const BASE_URL = window.location.hostname === "localhost" ||
         window.location.hostname === "127.0.0.1"
    ? "http://web.fc.utm.my/ttms/web_man_webservice_json.cgi"
    : "/api/ttms";

        
const AnalyticsView = {
            data() {
                return {
                    loginId: "",
                    fullname: "",
                    noPekerja: "",
                    sessionId: "",
                    userGroup: "",
                    userRole: "",
                    semesters: [],
                    selectedSemesterKey: "",
                    registrations: [],
                    timetableData: [],
                    loading: true,
                    errorMessage: "",
                    resizeTimer: null
                };
            },

            components: {},

            computed: {
                isLecturer() {
                    return this.userRole === "lecturer";
                },

                selectedSemester() {
                    return this.semesters.find(s => s.key === this.selectedSemesterKey) || null;
                },

                classSessions() {
                    const dayOrder = {
                        Sunday: 0,
                        Monday: 1,
                        Tuesday: 2,
                        Wednesday: 3,
                        Thursday: 4,
                        Friday: 5,
                        Saturday: 6
                    };

                    const uniqueMap = new Map();
                    this.timetableData.forEach(slot => {
                        const key = [
                            slot.day,
                            slot.courseCode,
                            slot.section,
                            slot.venue,
                            slot.start,
                            slot.end
                        ].join("|");
                        if (!uniqueMap.has(key)) {
                            uniqueMap.set(key, { ...slot });
                        }
                    });

                    const sortedSlots = Array.from(uniqueMap.values()).sort((a, b) => {
                        if (dayOrder[a.day] !== dayOrder[b.day]) {
                            return dayOrder[a.day] - dayOrder[b.day];
                        }
                        return a.start.localeCompare(b.start);
                    });

                    const sessions = [];

                    sortedSlots.forEach(slot => {
                        const previous = sessions[sessions.length - 1];

                        if (
                            previous &&
                            previous.day === slot.day &&
                            previous.courseCode === slot.courseCode &&
                            previous.courseName === slot.courseName &&
                            previous.section === slot.section &&
                            previous.venue === slot.venue &&
                            previous.end === slot.start
                        ) {
                            previous.end = slot.end;
                        } else {
                            sessions.push({ ...slot });
                        }
                    });

                    return sessions;
                },

                totalWeeklyHours() {
                    const totalMins = this.classSessions.reduce((sum, session) => {
                        return sum + Math.max(
                            0,
                            this.timeToMinutes(session.end) - this.timeToMinutes(session.start)
                        );
                    }, 0);
                    return Number((totalMins / 60).toFixed(1));
                },

                busiestDayInfo() {
                    if (!this.classSessions.length) {
                        return { day: "N/A", hours: 0, sessions: 0 };
                    }

                    const best = [...this.classHoursByDay].sort((a, b) => b.hours - a.hours)[0];
                    if (!best || best.hours === 0) {
                        return { day: "N/A", hours: 0, sessions: 0 };
                    }

                    const sessionCount = this.classesByDay.find(d => d.day === best.day)?.count || 0;
                    return {
                        day: best.day,
                        hours: best.hours,
                        sessions: sessionCount
                    };
                },

                topWorkloadCourse() {
                    if (!this.courseHoursDistribution.length) {
                        return { courseCode: "N/A", hours: 0 };
                    }
                    return this.courseHoursDistribution[0];
                },

                classesByDay() {
                    const days = [
                        "Monday", "Tuesday", "Wednesday",
                        "Thursday", "Friday", "Saturday", "Sunday"
                    ];

                    return days.map(day => ({
                        day,
                        count: this.classSessions.filter(session => session.day === day).length
                    }));
                },

                classHoursByDay() {
                    const days = [
                        "Monday", "Tuesday", "Wednesday",
                        "Thursday", "Friday", "Saturday", "Sunday"
                    ];

                    return days.map(day => {
                        const dailySessions = this.classSessions.filter(
                            session => session.day === day
                        );

                        const totalMinutes = dailySessions.reduce((total, session) => {
                            const start = this.timeToMinutes(session.start);
                            const end = this.timeToMinutes(session.end);
                            return total + Math.max(0, end - start);
                        }, 0);

                        return {
                            day,
                            hours: Number((totalMinutes / 60).toFixed(2))
                        };
                    });
                },

                classTimeDistribution() {
                    const distribution = {
                        Morning: 0,
                        Afternoon: 0,
                        Evening: 0
                    };

                    this.classSessions.forEach(session => {
                        const startMinutes = this.timeToMinutes(session.start);
                        const startHour = Math.floor(startMinutes / 60);

                        if (startHour >= 7 && startHour < 12) {
                            distribution.Morning++;
                        } else if (startHour >= 12 && startHour < 18) {
                            distribution.Afternoon++;
                        } else if (startHour >= 18) {
                            distribution.Evening++;
                        }
                    });

                    return Object.entries(distribution).map(([period, count]) => ({
                        period,
                        count
                    }));
                },

                courseHoursDistribution() {
                    const hoursMap = {};

                    this.classSessions.forEach(session => {
                        const code = session.courseCode || "Unknown Course";
                        const durationHours = Math.max(
                            0,
                            (this.timeToMinutes(session.end) - this.timeToMinutes(session.start)) / 60
                        );
                        hoursMap[code] = Number(((hoursMap[code] || 0) + durationHours).toFixed(2));
                    });

                    return Object.entries(hoursMap)
                        .map(([courseCode, hours]) => ({ courseCode, hours }))
                        .sort((a, b) => b.hours - a.hours);
                },

                venueDistribution() {
                    const distribution = {};

                    this.classSessions.forEach(session => {
                        const venue = session.venue || "Unknown Venue";
                        distribution[venue] = (distribution[venue] || 0) + 1;
                    });

                    return Object.entries(distribution).map(([venue, count]) => ({
                        venue,
                        count
                    }));
                },

                courseDistribution() {
                    const distribution = {};

                    this.classSessions.forEach(session => {
                        const course = session.courseCode || "Unknown Course";
                        distribution[course] = (distribution[course] || 0) + 1;
                    });

                    return Object.entries(distribution).map(([courseCode, count]) => ({
                        courseCode,
                        count
                    }));
                },

                venueRanking() {
                    const map = new Map();

                    this.classSessions.forEach(session => {
                        const venueName = (session.venue || "").trim() || "Venue not available";
                        const durationHours = Math.max(
                            0,
                            (this.timeToMinutes(session.end) - this.timeToMinutes(session.start)) / 60
                        );

                        const current = map.get(venueName) || {
                            venue: venueName,
                            sessions: 0,
                            hours: 0
                        };

                        current.sessions += 1;
                        current.hours = Number((current.hours + durationHours).toFixed(2));
                        map.set(venueName, current);
                    });

                    return Array.from(map.values()).sort((a, b) =>
                        b.sessions - a.sessions || b.hours - a.hours
                    );
                },

                maxVenueSessions() {
                    if (!this.venueRanking.length) return 1;
                    return Math.max(...this.venueRanking.map(v => v.sessions), 1);
                },

                timetableConflicts() {
                    const conflicts = [];
                    const byDay = new Map();

                    this.classSessions.forEach(session => {
                        const list = byDay.get(session.day) || [];
                        list.push(session);
                        byDay.set(session.day, list);
                    });

                    byDay.forEach((daySessions, day) => {
                        for (let i = 0; i < daySessions.length; i++) {
                            for (let j = i + 1; j < daySessions.length; j++) {
                                const a = daySessions[i];
                                const b = daySessions[j];

                                const sameCourseAndSection =
                                    (a.courseCode || "") === (b.courseCode || "") &&
                                    (a.section || "") === (b.section || "");

                                if (sameCourseAndSection) continue;

                                const startA = this.timeToMinutes(a.start);
                                const endA = this.timeToMinutes(a.end);
                                const startB = this.timeToMinutes(b.start);
                                const endB = this.timeToMinutes(b.end);

                                const overlapStart = Math.max(startA, startB);
                                const overlapEnd = Math.min(endA, endB);

                                if (overlapStart < overlapEnd) {
                                    const fmt = mins => {
                                        const h = Math.floor(mins / 60);
                                        const m = mins % 60;
                                        return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
                                    };

                                    conflicts.push({
                                        id: `${day}-${a.courseCode}-${b.courseCode}-${overlapStart}-${overlapEnd}`,
                                        day,
                                        overlapWindow: `${fmt(overlapStart)} - ${fmt(overlapEnd)}`,
                                        first: `${a.courseCode} (${a.start}-${a.end})`,
                                        second: `${b.courseCode} (${b.start}-${b.end})`
                                    });
                                }
                            }
                        }
                    });

                    return conflicts;
                }
            },

            methods: {
                initialisePage() {
                    this.$refs.headerRef?.closeSidebar?.();
                },

                handleResize() {
                    clearTimeout(this.resizeTimer);
                    this.resizeTimer = setTimeout(() => {
                        if (!this.loading && !this.errorMessage) {
                            this.renderCharts();
                        }
                    }, 200);
                },

                async initAnalytics() {
                    this.loading = true;
                    this.errorMessage = "";

                    try {
                        let registrationParams;
                        if (this.userRole === "student") {
                            registrationParams = new URLSearchParams({
                                entity: "pelajar_subjek",
                                no_matrik: this.loginId
                            });
                        } else if (this.userRole === "lecturer") {
                            if (!this.noPekerja) {
                                throw new Error("Lecturer staff number is missing. Please log in again.");
                            }
                            registrationParams = new URLSearchParams({
                                entity: "pensyarah_subjek",
                                no_pekerja: String(this.noPekerja)
                            });
                        } else {
                            throw new Error("Unsupported user account type.");
                        }

                        const [regRes, semRes] = await Promise.all([
                            fetch(`${BASE_URL}?${registrationParams.toString()}`),
                            fetch(`${BASE_URL}?entity=sesisemester`)
                        ]);

                        if (!regRes.ok || !semRes.ok) {
                            throw new Error("Unable to retrieve subjects or academic semesters from TTMS.");
                        }

                        const regData = await regRes.json();
                        const semData = await semRes.json();

                        this.registrations = Array.isArray(regData) ? regData : [];
                        const rawSems = Array.isArray(semData) ? semData : [semData];

                        this.semesters = rawSems
                            .filter(s => s && s.sesi && s.semester !== undefined && s.semester !== null)
                            .slice(0, 10)
                            .map(s => ({
                                ...s,
                                key: `${s.sesi}__${s.semester}`
                            }));

                        if (!this.semesters.length) {
                            this.timetableData = [];
                            return;
                        }

                        const now = new Date();
                        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

                        const activeSem = this.semesters.find(s =>
                            s.tarikh_mula && s.tarikh_tamat &&
                            s.tarikh_mula <= today && s.tarikh_tamat >= today
                        ) || this.semesters[0];

                        this.selectedSemesterKey = activeSem.key;
                        await this.loadSemesterTimetable(activeSem.sesi, activeSem.semester);
                    } catch (error) {
                        console.error(error);
                        this.errorMessage = error.message || "Unable to retrieve timetable.";
                    } finally {
                        this.loading = false;
                        if (!this.errorMessage) {
                            await this.$nextTick();
                            this.renderCharts();
                        }
                    }
                },

                async onSemesterChange() {
                    if (!this.selectedSemester) return;
                    this.loading = true;
                    this.errorMessage = "";

                    try {
                        await this.loadSemesterTimetable(
                            this.selectedSemester.sesi,
                            this.selectedSemester.semester
                        );
                    } catch (error) {
                        console.error(error);
                        this.errorMessage = error.message || "Failed to load selected semester.";
                    } finally {
                        this.loading = false;
                        if (!this.errorMessage) {
                            await this.$nextTick();
                            this.renderCharts();
                        }
                    }
                },

                async loadSemesterTimetable(sesi, semester) {
                    const filteredRegs = this.registrations.filter(subject => {
                        const subSesi = subject.sesi ?? subject.ses;
                        const subSem = subject.semester;
                        const sesiMatch = !subSesi || subSesi === sesi;
                        const semMatch = subSem === undefined || subSem === null || Number(subSem) === Number(semester);
                        return sesiMatch && semMatch;
                    });

                    if (!filteredRegs.length) {
                        this.timetableData = [];
                        return;
                    }

                    const timetableRequests = filteredRegs.map(async subject => {
                        if (!subject.kod_subjek || !subject.seksyen) return [];

                        const params = new URLSearchParams({
                            entity: "jadual_subjek",
                            sesi: subject.sesi ?? subject.ses ?? sesi,
                            semester: String(subject.semester ?? semester),
                            kod_subjek: subject.kod_subjek,
                            seksyen: String(subject.seksyen)
                        });

                        const response = await fetch(`${BASE_URL}?${params.toString()}`);
                        if (!response.ok) {
                            throw new Error(`Failed to fetch ${subject.kod_subjek}`);
                        }

                        const timetableSlots = await response.json();
                        return (Array.isArray(timetableSlots) ? timetableSlots : []).map(slot => ({
                            ...slot,
                            courseName: subject.nama_subjek || subject.nama_kursus || subject.kod_subjek,
                            courseCode: subject.kod_subjek,
                            section: subject.seksyen
                        }));
                    });

                    const results = await Promise.allSettled(timetableRequests);
                    const allSlots = [];
                    let failedRequests = 0;

                    results.forEach(result => {
                        if (result.status === "fulfilled") {
                            allSlots.push(...result.value);
                        } else {
                            failedRequests++;
                            console.error("A subject timetable could not be loaded:", result.reason);
                        }
                    });

                    if (failedRequests === results.length && results.length > 0) {
                        throw new Error("Unable to retrieve any subject timetables.");
                    }

                    this.timetableData = this.convertTimetableData(allSlots);
                },

                convertTimetableData(slots) {
                    const days = [
                        "Sunday", "Monday", "Tuesday",
                        "Wednesday", "Thursday", "Friday", "Saturday"
                    ];

                    return slots.map(slot => {
                        const dayIndex = Number(slot.hari) - 1;
                        const startHour = Number(slot.masa) + 6;
                        const endHour = startHour + 1;
                        const formatTime = hour => `${String(hour).padStart(2, "0")}:00`;

                        return {
                            timetableId: slot.id_jws,
                            day: days[dayIndex],
                            start: formatTime(startHour),
                            end: formatTime(endHour),
                            courseCode: slot.courseCode,
                            courseName: slot.courseName,
                            venue: slot.ruang?.nama_ruang_singkatan || slot.nama_ruang_singkatan || "Venue not available",
                            venueCode: slot.ruang?.kod_ruang || slot.kod_ruang || "",
                            section: slot.seksyen
                        };
                    }).filter(course => course.day && course.start && course.end);
                },

                timeToMinutes(time) {
                    if (!time || !time.includes(":")) return 0;
                    const [hours, minutes] = time.split(":").map(Number);
                    return (hours * 60) + minutes;
                },

                drawAllCharts() {
                    const dayEl = document.getElementById("classesByDayChart");
                    const hoursEl = document.getElementById("classHoursChart");
                    const timeEl = document.getElementById("classTimeChart");
                    const courseHoursEl = document.getElementById("courseHoursChart");
                    const venueEl = document.getElementById("venueChart");
                    const courseEl = document.getElementById("courseChart");

                    if (!dayEl || !hoursEl || !timeEl || !courseHoursEl || !venueEl || !courseEl) {
                        return;
                    }

                    const dayData = new google.visualization.DataTable();
                    dayData.addColumn("string", "Day");
                    dayData.addColumn("number", "Sessions");
                    dayData.addRows(this.classesByDay.map(item => [item.day, item.count]));
                    new google.visualization.ColumnChart(dayEl).draw(dayData, {
                        legend: { position: "none" },
                        vAxis: { minValue: 0 },
                        colors: ["#985b5b"],
                        height: 280
                    });

                    const hoursData = new google.visualization.DataTable();
                    hoursData.addColumn("string", "Day");
                    hoursData.addColumn("number", "Hours");
                    hoursData.addRows(this.classHoursByDay.map(item => [item.day, item.hours]));
                    new google.visualization.ColumnChart(hoursEl).draw(hoursData, {
                        legend: { position: "none" },
                        vAxis: { minValue: 0, title: "Hours" },
                        colors: ["#ff9f35"],
                        height: 280
                    });

                    const timeData = new google.visualization.DataTable();
                    timeData.addColumn("string", "Period");
                    timeData.addColumn("number", "Sessions");
                    timeData.addRows(this.classTimeDistribution.map(item => [item.period, item.count]));
                    new google.visualization.PieChart(timeEl).draw(timeData, {
                        pieHole: 0.4,
                        height: 280
                    });

                    const courseHoursData = new google.visualization.DataTable();
                    courseHoursData.addColumn("string", "Course");
                    courseHoursData.addColumn("number", "Weekly Hours");
                    courseHoursData.addRows(
                        this.courseHoursDistribution.map(item => [item.courseCode, item.hours])
                    );
                    new google.visualization.BarChart(courseHoursEl).draw(courseHoursData, {
                        legend: { position: "none" },
                        hAxis: { minValue: 0, title: "Hours / Week" },
                        colors: ["#7d4848"],
                        height: 280
                    });

                    const venueData = new google.visualization.DataTable();
                    venueData.addColumn("string", "Venue");
                    venueData.addColumn("number", "Sessions");
                    venueData.addRows(this.venueDistribution.map(item => [item.venue, item.count]));
                    new google.visualization.PieChart(venueEl).draw(venueData, {
                        pieHole: 0.4,
                        height: 280
                    });

                    const courseData = new google.visualization.DataTable();
                    courseData.addColumn("string", "Course");
                    courseData.addColumn("number", "Sessions");
                    courseData.addRows(this.courseDistribution.map(item => [item.courseCode, item.count]));
                    new google.visualization.BarChart(courseEl).draw(courseData, {
                        legend: { position: "none" },
                        hAxis: { minValue: 0 },
                        colors: ["#985b5b"],
                        height: 280
                    });
                },

                renderCharts() {
                    if (googleChartsReady) {
                        this.drawAllCharts();
                    } else {
                        google.charts.setOnLoadCallback(() => {
                            googleChartsReady = true;
                            this.drawAllCharts();
                        });
                    }
                }
            },

            async mounted() {
                this.initialisePage();
                window.addEventListener("resize", this.handleResize);

                const authentication = sessionStorage.getItem("authentication");
                if (!authentication) {
                    this.loading = false;
                    this.errorMessage = "Please login to view your analytics.";
                    return;
                }

                try {
                    const userData = JSON.parse(authentication);
                    this.loginId = userData.loginId;
                    this.sessionId = userData.sessionId;
                    this.fullname = userData.fullname;
                    this.noPekerja = userData.noPekerja;
                    this.userGroup = userData.userGroup;
                    this.userRole = userData.userRole ||
                        (this.userGroup === "Pelajar FSKSM"
                            ? "student"
                            : this.userGroup === "Pensyarah"
                                ? "lecturer"
                                : "unknown");

                    await this.initAnalytics();
                } catch (error) {
                    console.error(error);
                    this.loading = false;
                    this.errorMessage = "Unable to read login information. Please login again.";
                }
            },

            beforeUnmount() {
                window.removeEventListener("resize", this.handleResize);
                clearTimeout(this.resizeTimer);
            }
        };
AnalyticsView.template = `Shared Navigation Header 

<main class="analytics-page">
<!-- Page Heading & Semester Filter -->
<div class="analytics-header">
<h1>
                {{ isLecturer ? "Teaching Workload &amp; Timetable Analytics" : "Timetable &amp; Workload Analytics" }}
            </h1>
<p>
                {{ isLecturer
                    ? "Analyse your teaching schedule, course workload hours, and venue distribution."
                    : "Analyse your class schedule, course workload hours, and timetable distribution." }}
            </p>
<div class="semester-selector-bar" v-if="semesters.length &gt; 0">
<label for="semesterSelect">
<i class="fa fa-calendar"></i> Session / Semester:
                </label>
<select :disabled="loading" @change="onSemesterChange" class="semester-select" id="semesterSelect" v-model="selectedSemesterKey">
<option :key="sem.key" :value="sem.key" v-for="sem in semesters">
                        {{ sem.sesi }} - Sem {{ sem.semester }}
                    </option>
</select>
</div>
</div>
<!-- Loading -->
<div class="w3-panel w3-padding" v-if="loading">
<i class="fa fa-spinner fa-spin"></i> Loading analytics data...
        </div>
<!-- Error -->
<div class="w3-panel w3-pale-red w3-border w3-round" v-else-if="errorMessage">
<p>{{ errorMessage }}</p>
</div>
<!-- Main Content -->
<div v-else="">
<!-- Workload Highlights (US0013 / US0014 Summary) -->
<section class="workload-summary-grid">
<div class="workload-stat-card">
<p class="workload-stat-label">
                        {{ isLecturer ? "Weekly Teaching Hours" : "Weekly Study Hours" }}
                    </p>
<p class="workload-stat-value">{{ totalWeeklyHours }} hrs</p>
<p class="workload-stat-sub">
                        Across {{ classSessions.length }} merged session(s)
                    </p>
</div>
<div class="workload-stat-card">
<p class="workload-stat-label">Busiest Day</p>
<p class="workload-stat-value">{{ busiestDayInfo.day }}</p>
<p class="workload-stat-sub">
                        {{ busiestDayInfo.hours }} hrs ({{ busiestDayInfo.sessions }} session(s))
                    </p>
</div>
<div class="workload-stat-card">
<p class="workload-stat-label">Heaviest Course Load</p>
<p class="workload-stat-value">{{ topWorkloadCourse.courseCode }}</p>
<p class="workload-stat-sub">
                        {{ topWorkloadCourse.hours }} hrs / week
                    </p>
</div>
</section>
<!-- Row 1: Classes by Day and Class Hours -->
<div class="analytics-section">
<h2>Schedule Overview</h2>
<div class="analytics-grid">
<div class="analytics-card">
<h3>{{ isLecturer ? "Teaching Sessions by Day" : "Classes by Day" }}</h3>
<p class="card-description">
                            Number of scheduled sessions each day.
                        </p>
<div class="chart-container">
<div id="classesByDayChart" style="width: 100%; height: 100%;"></div>
</div>
</div>
<div class="analytics-card">
<h3>{{ isLecturer ? "Daily Teaching Hours" : "Class Hours Distribution" }}</h3>
<p class="card-description">
                            Total hours scheduled each day.
                        </p>
<div class="chart-container">
<div id="classHoursChart" style="width: 100%; height: 100%;"></div>
</div>
</div>
</div>
</div>
<!-- Row 2: Class Time & Course Workload -->
<div class="analytics-section">
<h2>Time &amp; Workload Analysis</h2>
<div class="analytics-grid">
<div class="analytics-card">
<h3>Class Time Distribution</h3>
<p class="card-description">
                            Distribution of sessions by starting period (Morning / Afternoon / Evening).
                        </p>
<div class="chart-container">
<div id="classTimeChart" style="width: 100%; height: 100%;"></div>
</div>
</div>
<div class="analytics-card">
<h3>{{ isLecturer ? "Course Teaching Workload" : "Course Workload Breakdown" }}</h3>
<p class="card-description">
                            Total weekly hours allocated per course.
                        </p>
<div class="chart-container">
<div id="courseHoursChart" style="width: 100%; height: 100%;"></div>
</div>
</div>
</div>
</div>
<!-- Row 3: Venue and Course Session Distribution -->
<div class="analytics-section">
<h2>Venue &amp; Course Distribution</h2>
<div class="analytics-grid">
<div class="analytics-card">
<h3>Venue Distribution</h3>
<p class="card-description">
                            Number of sessions conducted at each venue.
                        </p>
<div class="chart-container">
<div id="venueChart" style="width: 100%; height: 100%;"></div>
</div>
</div>
<div class="analytics-card">
<h3>Course Session Frequency</h3>
<p class="card-description">
                            Number of weekly sessions per course.
                        </p>
<div class="chart-container">
<div id="courseChart" style="width: 100%; height: 100%;"></div>
</div>
</div>
</div>
</div>
<!-- Row 4: Venue Usage Ranking -->
<div class="analytics-section">
<h2>Venue Usage Ranking</h2>
<div class="analytics-card full-width">
<h3>Most Used Venues (Selected Semester)</h3>
<p class="card-description">
                        Ranked by number of merged sessions and total weekly hours in your schedule.
                    </p>
<p class="card-description" v-if="venueRanking.length === 0">
                        No venue usage data available for this semester.
                    </p>
<div class="venue-ranking-list" v-else="">
<div :key="item.venue" class="venue-ranking-item" v-for="(item, index) in venueRanking">
<div class="venue-ranking-top">
<span class="venue-ranking-name">
<span class="venue-ranking-rank">#{{ index + 1 }}</span>
                                    {{ item.venue }}
                                </span>
<span class="venue-ranking-meta">
<strong>{{ item.sessions }}</strong> session(s) ·
                                    <strong>{{ item.hours }}</strong> hrs
                                </span>
</div>
<div class="venue-ranking-bar-bg">
<div :style="{ width: Math.min(100, (item.sessions / maxVenueSessions) * 100) + '%' }" class="venue-ranking-bar-fill"></div>
</div>
</div>
</div>
</div>
</div>
<!-- Row 5: Overlapping Time Check -->
<div class="analytics-section">
<h2>Schedule Overlap Check</h2>
<div class="analytics-card full-width">
<h3>Time Slot Overlap Detection (Selected Semester)</h3>
<p class="card-description">
                        Checks merged sessions on the same day for overlapping time windows across different courses or sections.
                    </p>
<div class="conflict-status-ok" v-if="timetableConflicts.length === 0">
<i class="fa fa-check-circle"></i>
                        No overlapping class time slots detected in this selected semester.
                    </div>
<div class="conflict-list" v-else="">
<div :key="item.id" class="conflict-item" v-for="item in timetableConflicts">
<div class="conflict-item-day">
                                {{ item.day }} · Overlap {{ item.overlapWindow }}
                            </div>
<div>
                                {{ item.first }} overlaps with {{ item.second }}
                            </div>
</div>
</div>
</div>
</div>
</div>
</main>
`;
export default AnalyticsView;
