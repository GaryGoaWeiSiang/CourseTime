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
                    resizeTimer: null,
                    adminSessionId: "",
                    adminCourses: [],
                    adminVenues: [],
                    adminVenueSampleLimit: 8,
                    adminSampledVenueCount: 0,
                    adminVenueSlots: [],
                    loadingAdminSample: false,
                    hideLikelyMassLecture: true,
                    conflictVenueFilter: "ALL",
                    conflictDayFilter: "ALL",
                    showAllPhysicalConflicts: false
                };
            },

            components: {},

            computed: {
                isLecturer() {
                    return this.userRole === "lecturer";
                },

                isAdmin() {
                    return this.userRole === "admin";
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
                },

                adminSummaryStats() {
                    const uniqueCourses = new Set(
                        this.adminCourses.map(c => c.kod_subjek).filter(Boolean)
                    );
                    const totalSections = this.adminCourses.reduce(
                        (sum, c) => sum + (Number(c.bil_seksyen) || 0), 0
                    );
                    const totalStudents = this.adminCourses.reduce(
                        (sum, c) => sum + (Number(c.bil_pelajar) || 0), 0
                    );
                    const totalLecturers = this.adminCourses.reduce(
                        (sum, c) => sum + (Number(c.bil_pensyarah) || 0), 0
                    );
                    return {
                        courseCount: uniqueCourses.size,
                        totalSections,
                        totalStudents,
                        totalLecturers,
                        venueCount: this.adminVenues.length
                    };
                },

                adminTopLoadCourses() {
                    return [...this.adminCourses]
                        .map(c => ({
                            courseCode: c.kod_subjek || "Unknown",
                            courseName: c.nama_subjek || c.nama_kursus || c.kod_subjek || "Unknown",
                            students: Number(c.bil_pelajar) || 0,
                            sections: Number(c.bil_seksyen) || 0,
                            lecturers: Number(c.bil_pensyarah) || 0
                        }))
                        .sort((a, b) => b.students - a.students || b.sections - a.sections)
                        .slice(0, 8);
                },

                adminVenueTypeDistribution() {
                    const map = {};
                    this.adminVenues.forEach(v => {
                        const raw = (v.jenis || "").trim();
                        const type = (!raw || raw === "-" || raw === "—") ? "Unspecified" : raw;
                        map[type] = (map[type] || 0) + 1;
                    });
                    return Object.entries(map)
                        .map(([type, count]) => ({ type, count }))
                        .sort((a, b) => b.count - a.count);
                },

                adminVenueRanking() {
                    const map = new Map();
                    this.adminVenueSlots.forEach(slot => {
                        const code = slot.venueCode || slot.kod_ruang || "UNKNOWN";
                        const current = map.get(code) || {
                            venueCode: code,
                            venue: slot.venueName || code,
                            sessions: 0,
                            hours: 0,
                            capacity: Number(slot.capacity) || 0
                        };
                        current.sessions += 1;
                        current.hours = Number((current.hours + 1).toFixed(1));
                        map.set(code, current);
                    });
                    return Array.from(map.values()).sort((a, b) =>
                        b.sessions - a.sessions || b.hours - a.hours
                    );
                },

                adminMaxVenueSessions() {
                    if (!this.adminVenueRanking.length) return 1;
                    return Math.max(...this.adminVenueRanking.map(v => v.sessions), 1);
                },

                adminSplitVenueConflicts() {
                    const days = [
                        "Sunday", "Monday", "Tuesday",
                        "Wednesday", "Thursday", "Friday", "Saturday"
                    ];
                    const physicalRaw = [];
                    const examRaw = [];
                    const groups = new Map();

                    this.adminVenueSlots.forEach(slot => {
                        const code = String(slot.venueCode || slot.kod_ruang || "UNKNOWN").toUpperCase();
                        const day = days[Number(slot.hari) - 1];
                        const hour = Number(slot.masa) + 6;
                        if (!day || !Number.isFinite(hour)) return;

                        const key = `${code}__${day}`;
                        const list = groups.get(key) || [];
                        list.push({
                            venueCode: code,
                            venue: slot.venueName || code,
                            day,
                            startMins: hour * 60,
                            endMins: (hour + 1) * 60,
                            courseCode: slot.subjek?.kod_subjek || slot.kod_perkara || "BOOKING",
                            section: String(slot.subjek?.seksyen || "")
                        });
                        groups.set(key, list);
                    });

                    const fmt = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

                    groups.forEach((list, key) => {
                        const pairMap = new Map();

                        for (let i = 0; i < list.length; i++) {
                            for (let j = i + 1; j < list.length; j++) {
                                const a = list[i];
                                const b = list[j];
                                if (a.courseCode === b.courseCode && a.section === b.section) continue;

                                const overlapStart = Math.max(a.startMins, b.startMins);
                                const overlapEnd = Math.min(a.endMins, b.endMins);
                                if (overlapStart >= overlapEnd) continue;

                                const pair = [
                                    `${a.courseCode}${a.section ? ` (${a.section})` : ""}`,
                                    `${b.courseCode}${b.section ? ` (${b.section})` : ""}`
                                ].sort();

                                const isSameCourse = a.courseCode !== "BOOKING" && a.courseCode === b.courseCode;
                                const pairKey = `${key}__${pair[0]}__${pair[1]}`;
                                const intervals = pairMap.get(pairKey) || [];
                                intervals.push({
                                    startMins: overlapStart,
                                    endMins: overlapEnd,
                                    venueCode: a.venueCode,
                                    venue: a.venue,
                                    day: a.day,
                                    first: pair[0],
                                    second: pair[1],
                                    possibleMassLecture: isSameCourse
                                });
                                pairMap.set(pairKey, intervals);
                            }
                        }

                        pairMap.forEach((intervals, pairKey) => {
                            intervals.sort((x, y) => x.startMins - y.startMins || x.endMins - y.endMins);
                            const merged = [];
                            intervals.forEach(cur => {
                                const prev = merged[merged.length - 1];
                                if (prev && cur.startMins <= prev.endMins) {
                                    prev.endMins = Math.max(prev.endMins, cur.endMins);
                                } else {
                                    merged.push({ ...cur });
                                }
                            });

                            merged.forEach(m => {
                                const item = {
                                    id: `${pairKey}-${m.startMins}-${m.endMins}`,
                                    venueCode: m.venueCode,
                                    venue: m.venue,
                                    day: m.day,
                                    startMins: m.startMins,
                                    endMins: m.endMins,
                                    overlapWindow: `${fmt(m.startMins)} - ${fmt(m.endMins)}`,
                                    first: m.first,
                                    second: m.second,
                                    possibleMassLecture: m.possibleMassLecture
                                };
                                if (m.venueCode.includes("MIDTERM") || m.venueCode.includes("EXAM")) {
                                    examRaw.push(item);
                                } else {
                                    physicalRaw.push(item);
                                }
                            });
                        });
                    });

                    return { physical: physicalRaw, exam: examRaw };
                },

                adminPhysicalConflicts() {
                    return this.adminSplitVenueConflicts.physical;
                },

                adminExamConflicts() {
                    return this.adminSplitVenueConflicts.exam;
                },

                adminMassLectureConflictCount() {
                    return this.adminPhysicalConflicts.filter(c => c.possibleMassLecture).length;
                },

                adminConflictVenueOptions() {
                    return [...new Set(this.adminPhysicalConflicts.map(c => c.venue))].sort();
                },

                filteredPhysicalConflicts() {
                    return this.adminPhysicalConflicts.filter(item => {
                        if (this.hideLikelyMassLecture && item.possibleMassLecture) return false;
                        if (this.conflictVenueFilter !== "ALL" && item.venue !== this.conflictVenueFilter) return false;
                        if (this.conflictDayFilter !== "ALL" && item.day !== this.conflictDayFilter) return false;
                        return true;
                    });
                },

                visiblePhysicalConflicts() {
                    if (this.showAllPhysicalConflicts) return this.filteredPhysicalConflicts;
                    return this.filteredPhysicalConflicts.slice(0, 8);
                },

                analysisCatalog() {
                    if (this.isAdmin) {
                        return [
                            { key: "US0010", title: "Course & Enrolment Overview", scope: "Faculty-wide (subjek)" },
                            { key: "US0011", title: "Venue Type Distribution", scope: "FSKSM rooms (ruang)" },
                            { key: "US0012", title: "Sampled Venue Utilisation", scope: "Sampled slots (jadual_ruang)" },
                            { key: "US0013-14", title: "Top Student Load Ranking", scope: "Registration scale" },
                            { key: "US0015", title: "Venue & Exam Overlap Check", scope: "Sampled room-day windows" }
                        ];
                    }

                    return [
                        { key: "US0010", title: "Daily Session & Time Distribution", scope: "Day / Morning-Afternoon-Evening" },
                        { key: "US0011", title: "Course & Venue Frequency", scope: "Sessions per course & room" },
                        { key: "US0012", title: "Venue Usage Ranking", scope: "Merged sessions & hours" },
                        { key: "US0013-14", title: "Weekly Workload Summary", scope: "Total hrs, busiest day, heaviest course" },
                        { key: "US0015", title: "Personal Schedule Overlap Check", scope: "Same-day time conflicts" }
                    ];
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
                        const semRes = await fetch(`${BASE_URL}?entity=sesisemester`);
                        if (!semRes.ok) {
                            throw new Error("Unable to retrieve academic semesters from TTMS.");
                        }

                        const semData = await semRes.json();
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
                            this.adminCourses = [];
                            this.adminVenues = [];
                            this.adminVenueSlots = [];
                            return;
                        }

                        const now = new Date();
                        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

                        const activeSem = this.semesters.find(s =>
                            s.tarikh_mula && s.tarikh_tamat &&
                            s.tarikh_mula <= today && s.tarikh_tamat >= today
                        ) || this.semesters[0];

                        this.selectedSemesterKey = activeSem.key;

                        if (this.userRole === "admin") {
                            await this.loadAdminAnalytics(activeSem.sesi, activeSem.semester);
                        } else if (this.userRole === "student" || this.userRole === "lecturer") {
                            let registrationParams;
                            if (this.userRole === "student") {
                                registrationParams = new URLSearchParams({
                                    entity: "pelajar_subjek",
                                    no_matrik: this.loginId
                                });
                            } else {
                                if (!this.noPekerja) {
                                    throw new Error("Lecturer staff number is missing. Please log in again.");
                                }
                                registrationParams = new URLSearchParams({
                                    entity: "pensyarah_subjek",
                                    no_pekerja: String(this.noPekerja)
                                });
                            }

                            const regRes = await fetch(`${BASE_URL}?${registrationParams.toString()}`);
                            if (!regRes.ok) {
                                throw new Error("Unable to retrieve subjects from TTMS.");
                            }

                            const regData = await regRes.json();
                            this.registrations = Array.isArray(regData) ? regData : [];
                            await this.loadSemesterTimetable(activeSem.sesi, activeSem.semester);
                        } else {
                            throw new Error("Unsupported user account type.");
                        }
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
                        if (this.isAdmin) {
                            await this.loadAdminAnalytics(
                                this.selectedSemester.sesi,
                                this.selectedSemester.semester
                            );
                        } else {
                            await this.loadSemesterTimetable(
                                this.selectedSemester.sesi,
                                this.selectedSemester.semester
                            );
                        }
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

                async loadAdminAnalytics(sesi, semester, sampleLimit = this.adminVenueSampleLimit) {
                    const courseParams = new URLSearchParams({
                        entity: "subjek",
                        sesi,
                        semester: String(semester)
                    });
                    const venueParams = new URLSearchParams({
                        entity: "ruang",
                        kod_fakulti: "FSKSM"
                    });

                    const [courseRes, venueRes] = await Promise.all([
                        fetch(`${BASE_URL}?${courseParams.toString()}`),
                        fetch(`${BASE_URL}?${venueParams.toString()}`)
                    ]);

                    if (!courseRes.ok || !venueRes.ok) {
                        throw new Error("Unable to retrieve faculty courses or venues from TTMS.");
                    }

                    const [courseData, venueData] = await Promise.all([
                        courseRes.json(),
                        venueRes.json()
                    ]);

                    this.adminCourses = Array.isArray(courseData) ? courseData : [];
                    this.adminVenues = (Array.isArray(venueData) ? venueData : []).filter(v => v && v.kod_ruang);

                    await this.sampleAdminVenueSchedules(sesi, semester, sampleLimit);
                },

                async sampleAdminVenueSchedules(sesi, semester, sampleLimit = this.adminVenueSampleLimit) {
                    const targetVenues = this.adminVenues.slice(0, sampleLimit);
                    this.adminSampledVenueCount = targetVenues.length;

                    if (!targetVenues.length) {
                        this.adminVenueSlots = [];
                        return;
                    }

                    this.loadingAdminSample = true;
                    try {
                        const requests = targetVenues.map(async venue => {
                            const params = new URLSearchParams({
                                entity: "jadual_ruang",
                                sesi,
                                semester: String(semester),
                                kod_ruang: venue.kod_ruang
                            });
                            const res = await fetch(`${BASE_URL}?${params.toString()}`);
                            if (!res.ok) {
                                throw new Error(`Failed venue schedule for ${venue.kod_ruang}`);
                            }
                            const rows = await res.json();
                            const list = Array.isArray(rows) ? rows : [];
                            return list.map(slot => ({
                                ...slot,
                                venueCode: venue.kod_ruang,
                                venueName: venue.nama_ruang_singkatan || venue.nama_ruang || venue.kod_ruang,
                                capacity: Number(venue.kapasiti) || 0
                            }));
                        });

                        const results = await Promise.allSettled(requests);
                        const merged = [];
                        results.forEach(r => {
                            if (r.status === "fulfilled") merged.push(...r.value);
                        });
                        this.adminVenueSlots = merged;
                    } finally {
                        this.loadingAdminSample = false;
                    }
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
                    if (this.isAdmin) {
                        this.drawAdminCharts();
                        return;
                    }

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

                drawAdminCharts() {
                    const loadEl = document.getElementById("adminCourseLoadChart");
                    const typeEl = document.getElementById("adminVenueTypeChart");
                    const hoursEl = document.getElementById("adminVenueHoursChart");

                    if (!loadEl || !typeEl || !hoursEl) return;

                    const loadData = new google.visualization.DataTable();
                    loadData.addColumn("string", "Course");
                    loadData.addColumn("number", "Students");
                    loadData.addRows(this.adminTopLoadCourses.map(item => [item.courseCode, item.students]));
                    new google.visualization.BarChart(loadEl).draw(loadData, {
                        legend: { position: "none" },
                        hAxis: { minValue: 0, title: "Enrolled Students" },
                        colors: ["#7d4848"],
                        height: 280
                    });

                    const typeData = new google.visualization.DataTable();
                    typeData.addColumn("string", "Type");
                    typeData.addColumn("number", "Venues");
                    typeData.addRows(this.adminVenueTypeDistribution.map(item => [item.type, item.count]));
                    new google.visualization.PieChart(typeEl).draw(typeData, {
                        pieHole: 0.45,
                        height: 280,
                        chartArea: { left: 12, top: 16, width: "62%", height: "80%" },
                        legend: { position: "right", alignment: "center" },
                        pieSliceText: "percentage"
                    });

                    const hoursData = new google.visualization.DataTable();
                    hoursData.addColumn("string", "Venue");
                    hoursData.addColumn("number", "Sampled Hours");
                    hoursData.addRows(
                        this.adminVenueRanking.slice(0, 8).map(item => [item.venue, item.hours])
                    );
                    new google.visualization.ColumnChart(hoursEl).draw(hoursData, {
                        legend: { position: "none" },
                        vAxis: { minValue: 0, title: "Hours" },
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
                    this.adminSessionId = userData.adminSessionId || "";
                    this.fullname = userData.fullname;
                    this.noPekerja = userData.noPekerja;
                    this.userGroup = userData.userGroup;
                    this.userRole = userData.userRole ||
                        (this.userGroup === "Pelajar FSKSM"
                            ? "student"
                            : this.userGroup === "Pensyarah"
                                ? "lecturer"
                                : this.userGroup === "Administrator"
                                    ? "admin"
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
AnalyticsView.template = `
<main class="analytics-page">
<!-- Page Heading & Semester Filter -->
<div class="analytics-header">
<h1>
                {{ isAdmin
                    ? "Faculty Timetable & Venue Analytics"
                    : (isLecturer ? "Teaching Workload & Timetable Analytics" : "Timetable & Workload Analytics") }}
            </h1>
<p>
                {{ isAdmin
                    ? "Overview of faculty course enrolment, venue types, sampled utilisation, and overlap checks."
                    : (isLecturer
                        ? "Analyse your teaching schedule, course workload hours, and venue distribution."
                        : "Analyse your class schedule, course workload hours, and timetable distribution.") }}
            </p>
<div class="semester-selector-bar" v-if="semesters.length > 0">
<label for="semesterSelect">
<i class="fa fa-calendar"></i> Session / Semester:
                </label>
<select :disabled="loading" @change="onSemesterChange" class="semester-select" id="semesterSelect" v-model="selectedSemesterKey">
<option :key="sem.key" :value="sem.key" v-for="sem in semesters">
                        {{ sem.sesi }} - Sem {{ sem.semester }}
                    </option>
</select>
</div>
<div class="analysis-types-bar" style="margin-top: 10px; display: flex; flex-wrap: wrap; gap: 6px;">
<span class="w3-tag w3-small w3-round w3-light-grey w3-border" :key="item.key" :title="item.scope" v-for="item in analysisCatalog">
<strong>{{ item.title }}</strong> · {{ item.scope }}
                </span>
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
<template v-if="!isAdmin">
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
<h2>Time & Workload Analysis</h2>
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
<h2>Venue & Course Distribution</h2>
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
</template>

<!-- Admin Analytics -->
<template v-else="">
<section class="workload-summary-grid">
<div class="workload-stat-card">
<p class="workload-stat-label">Faculty Courses</p>
<p class="workload-stat-value">{{ adminSummaryStats.courseCount }}</p>
<p class="workload-stat-sub">Across {{ adminSummaryStats.totalSections }} section(s)</p>
</div>
<div class="workload-stat-card">
<p class="workload-stat-label">Total Student Load</p>
<p class="workload-stat-value">{{ adminSummaryStats.totalStudents }}</p>
<p class="workload-stat-sub">Sum of course enrolment figures</p>
</div>
<div class="workload-stat-card">
<p class="workload-stat-label">FSKSM Venues</p>
<p class="workload-stat-value">{{ adminSummaryStats.venueCount }}</p>
<p class="workload-stat-sub">Sampled {{ adminSampledVenueCount }} venue(s) for slots</p>
</div>
</section>

<div class="analytics-section">
<h2>Faculty Distribution & Workload</h2>
<div class="analytics-grid">
<div class="analytics-card">
<h3>Top Courses by Student Load</h3>
<p class="card-description">Registration-based scale (not per-session hours).</p>
<div class="chart-container">
<div id="adminCourseLoadChart" style="width: 100%; height: 100%;"></div>
</div>
</div>
<div class="analytics-card">
<h3>Venue Type Distribution</h3>
<p class="card-description">Breakdown of FSKSM rooms by jenis.</p>
<div class="chart-container">
<div id="adminVenueTypeChart" style="width: 100%; height: 100%;"></div>
</div>
</div>
</div>
</div>

<div class="analytics-section">
<h2>Sampled Venue Utilisation</h2>
<div class="analytics-card full-width">
<h3>Sampled Slot Hours Chart</h3>
<div class="chart-container">
<div id="adminVenueHoursChart" style="width: 100%; height: 100%;"></div>
</div>
<div style="margin-top: 12px; display: flex; gap: 8px; align-items: center;">
<button :disabled="loadingAdminSample || !selectedSemester" @click="sampleAdminVenueSchedules(selectedSemester.sesi, selectedSemester.semester, Math.min(adminVenues.length, adminVenueSampleLimit + 8))" class="w3-button w3-small w3-border" type="button">
                    {{ loadingAdminSample ? "Sampling..." : "Sample +8 More Venues" }}
                </button>
<span class="card-description">
                    Showing {{ adminSampledVenueCount }} / {{ adminSummaryStats.venueCount }} venues
                </span>
</div>
</div>
</div>

<div class="analytics-section">
<h2>Physical Venue Conflicts</h2>
<div class="analytics-card full-width">
<div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; margin-bottom: 12px;">
<div class="card-description" style="margin: 0;">
                    Showing <strong>{{ visiblePhysicalConflicts.length }}</strong> of
                    <strong>{{ filteredPhysicalConflicts.length }}</strong> filtered
                    (total raw: {{ adminPhysicalConflicts.length }}, likely mass lectures: {{ adminMassLectureConflictCount }})
                </div>
<div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
<label style="font-size: 13px; display: inline-flex; align-items: center; gap: 4px;">
<input type="checkbox" v-model="hideLikelyMassLecture"/>
                        Hide likely mass lectures
                    </label>
<select class="semester-select" style="padding: 4px 8px;" v-model="conflictVenueFilter">
<option value="ALL">All Venues</option>
<option :key="v" :value="v" v-for="v in adminConflictVenueOptions">{{ v }}</option>
</select>
<select class="semester-select" style="padding: 4px 8px;" v-model="conflictDayFilter">
<option value="ALL">All Days</option>
<option value="Monday">Monday</option>
<option value="Tuesday">Tuesday</option>
<option value="Wednesday">Wednesday</option>
<option value="Thursday">Thursday</option>
<option value="Friday">Friday</option>
<option value="Saturday">Saturday</option>
<option value="Sunday">Sunday</option>
</select>
</div>
</div>

<div class="conflict-status-ok" v-if="filteredPhysicalConflicts.length === 0">
<i class="fa fa-check-circle"></i>
                No physical room overlaps match the current filter among {{ adminSampledVenueCount }} sampled venue(s).
            </div>

<template v-else="">
<div :style="showAllPhysicalConflicts ? 'max-height: 420px; overflow-y: auto;' : ''" class="conflict-list">
<div :key="item.id" class="conflict-item" v-for="item in visiblePhysicalConflicts">
<div class="conflict-item-day">
                            {{ item.venue }} · {{ item.day }} · Overlap {{ item.overlapWindow }}
                            <span style="margin-left: 6px; font-size: 11px;" v-if="item.possibleMassLecture">[Same Course / Mass Lecture?]</span>
</div>
<div>{{ item.first }} overlaps with {{ item.second }}</div>
</div>
</div>

<div style="margin-top: 10px;" v-if="filteredPhysicalConflicts.length > 8">
<button @click="showAllPhysicalConflicts = !showAllPhysicalConflicts" class="w3-button w3-small w3-border" type="button">
                        {{ showAllPhysicalConflicts ? "Collapse to Top 8" : ("Show All (" + filteredPhysicalConflicts.length + ")") }}
                    </button>
</div>
</template>
</div>
</div>

<div class="analytics-section">
<h2>Exam / Virtual Pool Overlaps</h2>
<div class="analytics-card full-width">
<p class="card-description">
                Shared exam slots such as MIDTERM intentionally group multiple tests into the same window.
            </p>
<div class="conflict-status-ok" v-if="adminExamConflicts.length === 0">
<i class="fa fa-check-circle"></i>
                No exam pool overlaps detected in the current sample.
            </div>
<div class="conflict-list" v-else="">
<div :key="item.id" class="conflict-item" v-for="item in adminExamConflicts.slice(0, 10)">
<div class="conflict-item-day">
                        {{ item.venue }} · {{ item.day }} · Overlap {{ item.overlapWindow }}
                    </div>
<div>{{ item.first }} overlaps with {{ item.second }}</div>
</div>
<p class="card-description" style="margin-top: 8px;" v-if="adminExamConflicts.length > 10">
                Showing first 10 of {{ adminExamConflicts.length }} exam pool overlaps.
            </p>
</div>
</div>
</div>
</template>

</div>
</main>
`;
export default AnalyticsView;
