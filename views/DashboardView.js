import notificationMixin from "../components/notification.js";

        
const DashboardView = {

            mixins: [notificationMixin],

            data() {
                return {
                    loginId: "",
                    fullname: "",
                    noPekerja: "",
                    sessionId: "",
                    userGroup: "",
                    userRole: "",

                    timetableData: [],
                    summaryMode: "hours",

                    loading: true,
                    errorMessage: "",

                    adminStatistics: {
                        totalCourses: 0,
                        totalStudents: 0,
                        totalLecturers: 0,
                        totalVenues: 0
                    },
                    currentSemester: null,
                    ajaxurl:window.location.hostname === "localhost" ||
         window.location.hostname === "127.0.0.1"
    ? "http://web.fc.utm.my/ttms/web_man_webservice_json.cgi"
    : "/api/ttms",

                    cacheDuration: 15 * 60 * 1000,
                };
            },

            components: {},

            computed: {

                // Current date
                todayDate() {
                    return new Date().toLocaleDateString("en-MY", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric"
                    });
                },

                // Get today's timetable and sort by start time
                todayCourses() {
                    const today = [
                        "Sunday",
                        "Monday",
                        "Tuesday",
                        "Wednesday",
                        "Thursday",
                        "Friday",
                        "Saturday"
                    ][new Date().getDay()];

                    return this.timetableData
                        .filter(course => course.day === today)
                        .sort((a, b) =>
                            this.timeToMinutes(a.start) -
                            this.timeToMinutes(b.start)
                        );
                },

                // Combine consecutive one-hour TTMS records
                // belonging to the same class.
                todaySchedule() {
                    const sessions = [];

                    this.todayCourses.forEach(course => {

                        const previous =
                            sessions[sessions.length - 1];

                        const sameClass =
                            previous &&
                            previous.courseCode === course.courseCode &&
                            previous.courseName === course.courseName &&
                            previous.section === course.section &&
                            previous.venue === course.venue &&
                            previous.end === course.start;

                        if (sameClass) {
                            previous.end = course.end;
                        } else {
                            sessions.push({ ...course, isBreak: false });
                        }

                    });

                    return sessions;
                },

                summaryMetricLabel() {
                    if (this.summaryMode === "hours") {
                        return this.userRole === "lecturer" ? "Today's Teaching Hours" : "Today's Class Hours";
                    }                   
                    return this.userRole === "lecturer" ? "Today's Teaching Sessions" : "Today's Classes";
                                        
                },

                summaryMetricIcon() {    
                    return this.summaryMode === "hours" ? "fa fa-clock-o" : "fa fa-book";
                },

                summaryMetricValue() {
                    return this.summaryMode === "hours" ? this.todayClassHour : this.todaySchedule.length;
                },

                summaryMetricDescription() {
                    if (this.summaryMode === "hours") {
                        return this.userRole === "lecturer" ? "Total teaching hours today" : "Total class hours today";
                    }                   
                    return this.userRole === "lecturer" ? "Scheduled teaching sessions" : "Scheduled classes";
                },

                // Total scheduled class hours today 
                todayClassHour() {
                    const mins = this.todaySchedule.reduce(    
                    (sum, s) => sum + Math.max(0, this.timeToMinutes(s.end) - this.timeToMinutes(s.start)),0);   
                    const hrs = mins / 60;   
                    return Number.isInteger(hrs) ? hrs : Number(hrs.toFixed(1));
                },

                // Find the next class based on current time
                upcomingClass() {
                    const now = new Date();

                    const currentMinutes =
                        now.getHours() * 60 + now.getMinutes();

                    return this.todaySchedule.find(course =>
                        this.timeToMinutes(course.end) > currentMinutes
                    ) || null;
                },

                // Determine whether the next class is ongoing
                // or has not started yet.
                upcomingClassStatus() {
                    if (!this.upcomingClass) {
                        return  this.userRole === "lecturer"
                                                    ? "Upcoming Teaching Session"
                                                    : "Upcoming Class";
                    }

                    const now = new Date();

                    const currentMinutes =
                        now.getHours() * 60 + now.getMinutes();

                    const start =
                        this.timeToMinutes(this.upcomingClass.start);

                    if (currentMinutes >= start) {
                        return this.userRole === "lecturer"
                                                  ? "Ongoing Teaching Session"
                                                  : "Ongoing Class";
                    }

                    return this.userRole === "lecturer"
                                              ? "Upcoming Teaching Session"
                                              : "Upcoming Class";
                }

            },

            methods: {

                initialisePage(){
                    // Check login session first
                    const authentication = sessionStorage.getItem("authentication");

                    // Redirect if user is not logged in
                    if (!authentication) {
                        console.error("No authentication data found.")
                        this.$router.push("/login");
                        return false;
                    }

                    try {
                        const userData = JSON.parse(authentication);

                        // Retrieve stored authentication information
                        this.loginId = userData.loginId || "";
                        this.fullname = userData.fullname || "";
                        this.userGroup = userData.userGroup || "";
                        this.sessionId = userData.sessionId || "";
                        this.noPekerja = userData.noPekerja ?? null;
                        this.userRole = userData.userRole ?? "";

                        // Identify account type
                        if (!this.userRole) {
                            if (this.userGroup.trim() === "Pelajar FSKSM") {
                                this.userRole = "student";
                            }
                            else if (this.userGroup.trim() === "Pensyarah") {
                                this.userRole = "lecturer";
                            }
                        }

                        console.log("Profile Information:", {
                            loginId: this.loginId,
                            fullname: this.fullname,
                            userGroup: this.userGroup,
                            noPekerja: this.noPekerja,
                            userRole: this.userRole
                        });

                        // Close sidebar after page loads
                        this.$nextTick(() => {
                            this.$refs.headerRef?.closeSidebar();
                        });

                        // Restore saved Dashboard banners and Notification page history.
                        this.restoreNotifications();
                        this.restoreNotificationHistory();

                        return true;

                    } catch (error) {
                        console.error("Error reading authentication data:", error);

                        sessionStorage.removeItem("authentication");
                        this.$router.push("/login");

                        return false;
                    }
                },

                async fetchJson(url, errorMessage = "Unable to retrieve valid data.") {
                    const response = await fetch(url, {
                        cache: "no-store"
                    });

                    if (!response.ok) {
                        throw new Error(`${errorMessage} (HTTP ${response.status})`);
                    }

                    // Read as text first so an empty response can be identified.
                    const responseText = await response.text();

                    if (!responseText.trim()) {
                        throw new Error("TTMS returned an empty response. Please try again.");
                    }

                    try {
                        return JSON.parse(responseText);
                    } catch (error) {
                        console.error("Invalid TTMS JSON response:", responseText);
                        throw new Error(
                            "TTMS returned invalid or incomplete JSON. Please try again."
                        );
                    }
                },

                // Generate a unique cache key for each user and role.
                getDashboardCacheKey() {
                    const userIdentifier =
                        this.userRole === "lecturer"
                            ? this.noPekerja
                            : this.loginId;

                    return `dashboardCache_${this.userRole}_${userIdentifier}`;
                },

                // Retrieve cached dashboard data if it is still valid.
                getCachedDashboardData() {
                    const cacheKey = this.getDashboardCacheKey();
                    const cachedData = sessionStorage.getItem(cacheKey);

                    if (!cachedData) {
                        return null;
                    }

                    try {
                        const parsedData = JSON.parse(cachedData);

                        const currentTime = Date.now();
                        const cacheAge = currentTime - parsedData.timestamp;

                        // Remove expired cache.
                        if (cacheAge >= this.cacheDuration) {
                            sessionStorage.removeItem(cacheKey);
                            return null;
                        }

                        return parsedData.data;

                    } catch (error) {
                        console.error("Unable to read dashboard cache:", error);

                        sessionStorage.removeItem(cacheKey);
                        return null;
                    }
                },

                // Save dashboard data with its timestamp.
                saveDashboardCache(data) {
                    const cacheKey = this.getDashboardCacheKey();

                    const cacheData = {
                        timestamp: Date.now(),
                        data: data
                    };

                    try {
                        sessionStorage.setItem(
                            cacheKey,
                            JSON.stringify(cacheData)
                        );
                    } catch (error) {
                        console.error("Unable to save dashboard cache:", error);
                    }
                },

                async fetchAdminStatistics() {
                    this.loading = true;
                    this.errorMessage = "";

                    // Check whether valid cached data exists.
                    const cachedData = this.getCachedDashboardData();

                    if (cachedData) {
                        this.adminStatistics = cachedData.adminStatistics;
                        this.currentSemester = cachedData.currentSemester;

                        console.log("Admin dashboard: Loaded from session cache.");

                        this.loading = false;
                        return;
                    }

                    console.log("Admin dashboard: Fetching fresh data from TTMS.");

                    try {
                        // Retrieve the admin session ID.
                        const authentication = JSON.parse(
                            sessionStorage.getItem("authentication") || "{}"
                        );

                        const adminSessionId = authentication.adminSessionId;

                        if (!adminSessionId) {
                            throw new Error("Admin session ID is missing. Please log in again.");
                        }

                        // Helper function to retrieve TTMS JSON data.
                        const fetchTTMSData = async (parameters) => {
                            const params = new URLSearchParams(parameters);
                            const entity = parameters.entity;

                            try {
                                console.log(`Fetching TTMS entity: ${entity}`);

                                const data = await this.fetchJson(
                                    `${this.ajaxurl}?${params.toString()}`,
                                    `Unable to retrieve ${entity} data from TTMS.`
                                );

                                if (!Array.isArray(data)) {
                                    throw new Error(
                                        `TTMS returned an unexpected data format for ${entity}.`
                                    );
                                }

                                console.log(`Successfully retrieved ${entity}:`, data.length);

                                return data;

                            } catch (error) {
                                console.error(`TTMS request failed for entity: ${entity}`, {
                                    message: error.message
                                });

                                throw error;
                            }
                        };

                        // Find the current semester.
                        const semesterData = await fetchTTMSData({
                            entity: "sesisemester"
                        });

                        // Supports YYYY-MM-DD and DD/MM/YYYY date formats.
                        const parseDate = (dateString) => {
                            if (!dateString) return null;

                            const value = String(dateString);

                            if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
                                return new Date(value);
                            }

                            const parts = value.split("/");

                            if (parts.length === 3) {
                                return new Date(
                                    Number(parts[2]),
                                    Number(parts[1]) - 1,
                                    Number(parts[0])
                                );
                            }

                            return new Date(value);
                        };

                        const today = new Date();
                        today.setHours(0, 0, 0, 0);

                        const currentSemester = semesterData.find(semester => {
                            const startDate = parseDate(semester.tarikh_mula);
                            const endDate = parseDate(semester.tarikh_tamat);

                            return startDate &&
                                endDate &&
                                startDate <= today &&
                                today <= endDate;
                        });

                        if (!currentSemester) {
                            throw new Error("Unable to identify the current semester.");
                        }

                        // Store the current semester if your dashboard uses it elsewhere.
                        this.currentSemester = currentSemester;

                        // Common semester parameters.
                        const semesterParameters = {
                            sesi: currentSemester.sesi,
                            semester: String(currentSemester.semester)
                        };

                        // Retrieve all four datasets.
                        const [
                            courseData,
                            studentData,
                            lecturerData,
                            venueData
                        ] = await Promise.all([

                            // Courses offered in the current semester.
                            fetchTTMSData({
                                entity: "subjek",
                                ...semesterParameters
                            }),

                            // Students registered in the current semester.
                            fetchTTMSData({
                                entity: "pelajar",
                                ...semesterParameters,
                                session_id: adminSessionId
                            }),

                            // Lecturers registered in the current semester.
                            fetchTTMSData({
                                entity: "pensyarah",
                                ...semesterParameters,
                                session_id: adminSessionId
                            }),

                            // FSKSM venues.
                            fetchTTMSData({
                                entity: "ruang",
                                kod_fakulti: "FSKSM"
                            })
                        ]);

                        // Count unique course codes.
                        const uniqueCourses = new Set(
                            courseData
                                .map(course => course.kod_subjek)
                                .filter(Boolean)
                        );

                        // Count unique student matric numbers.
                        const uniqueStudents = new Set(
                            studentData
                                .map(student => student.no_matrik)
                                .filter(Boolean)
                        );

                        // Count unique lecturer staff numbers.
                        const uniqueLecturers = new Set(
                            lecturerData
                                .map(lecturer => lecturer.no_pekerja)
                                .filter(Boolean)
                        );

                        // Update admin dashboard summary.
                        this.adminStatistics = {
                            totalCourses: uniqueCourses.size,
                            totalStudents: uniqueStudents.size,
                            totalLecturers: uniqueLecturers.size,
                            totalVenues: venueData.length
                        };

                        // Save successful results for future Dashboard visits.
                        this.saveDashboardCache({
                            adminStatistics: this.adminStatistics,
                            currentSemester: this.currentSemester
                        });

                        console.log("Admin Statistics:", this.adminStatistics);

                    } catch (error) {
                        console.error("Admin Statistics Error:", error);

                        this.errorMessage =
                            error.message || "Unable to load admin dashboard statistics.";

                    } finally {
                        this.loading = false;
                    }
                },

                timeToMinutes(time) {
                    if (!time || !time.includes(":")) {
                        return 0;
                    }

                    const [hour, minute] =
                        time.split(":").map(Number);

                    return hour * 60 + minute;
                },

                formatDisplayTime(time) {
                    if (!time) return "";

                    const [hour, minute] =
                        time.split(":").map(Number);

                    const period = hour >= 12 ? "PM" : "AM";

                    const displayHour =
                        hour % 12 === 0 ? 12 : hour % 12;

                    return `${displayHour}:${String(minute).padStart(2, "0")} ${period}`;
                },


                // Retrieve actual timetable from TTMS
                async fetchTimetable() {

                    if (this.userRole === "admin") {
                        this.timetableData = [];
                        this.loading = false;
                        return;
                    }

                    this.loading = true;
                    this.errorMessage = "";

                    // Check for previously fetched timetable data.
                    const cachedData = this.getCachedDashboardData();

                    if (cachedData) {
                        this.timetableData = cachedData.timetableData || [];

                        console.log("Dashboard timetable: Loaded from session cache.");

                        this.loading = false;
                        return;
                    }

                    console.log("Dashboard timetable: Fetching fresh data from TTMS.");

                    const baseUrl = this.ajaxurl;

                    try {

                        // Step 1: Retrieve current academic semester
                        const semesterData = await this.fetchJson(
                            `${baseUrl}?entity=sesisemester`,
                            "Unable to retrieve academic semester."
                        );;

                        const semesters = Array.isArray(semesterData)
                            ? semesterData
                            : [semesterData];

                        // Find semester containing today's date
                        const now = new Date();

                        const today =
                            `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

                        const currentSemester = semesters.find(semester =>
                            semester.tarikh_mula <= today &&
                            semester.tarikh_tamat >= today
                        );

                        if (!currentSemester) {
                            throw new Error(
                                "Unable to determine the current academic semester."
                            );
                        }

                        // Step 2: Retrieve subjects based on user role
                        let registrationParams;

                        if (this.userRole === "student") {

                            registrationParams = new URLSearchParams({
                                entity: "pelajar_subjek",
                                no_matrik: this.loginId
                            });

                        }
                        else if (this.userRole === "lecturer") {

                            if (!this.noPekerja) {
                                throw new Error(
                                    "Lecturer staff number is missing. Please log in again."
                                );
                            }

                            registrationParams = new URLSearchParams({
                                entity: "pensyarah_subjek",
                                no_pekerja: String(this.noPekerja)
                            });

                        }
                        else {
                            throw new Error("Unknown user account type.");
                        }

                        const registrations = await this.fetchJson(
                            `${baseUrl}?${registrationParams.toString()}`,
                            "Unable to retrieve registered subjects."
                        );

                        if (!Array.isArray(registrations) ||
                            registrations.length === 0) {

                            this.timetableData = [];
                            this.saveDashboardCache({
                                timetableData: []
                            });
                            return;
                        }

                        // Step 3: Filter subjects for the current semester
                        const currentRegistrations = registrations.filter(subject =>
                            subject.sesi === currentSemester.sesi &&
                            Number(subject.semester) ===
                            Number(currentSemester.semester)
                        );

                        if (currentRegistrations.length === 0) {
                            this.timetableData = [];
                            this.saveDashboardCache({
                                timetableData: []
                            });
                            return;
                        }

                        // Step 4: Retrieve timetable for each subject
                        const timetableRequests = currentRegistrations.map(
                            async subject => {

                                const params = new URLSearchParams({
                                    entity: "jadual_subjek",
                                    sesi: currentSemester.sesi,
                                    semester: String(currentSemester.semester),
                                    kod_subjek: subject.kod_subjek,
                                    seksyen: String(subject.seksyen)
                                });

                                if (!Array.isArray(timetableSlots)) {
                                    throw new Error(
                                        `Invalid timetable response for ${subject.kod_subjek}.`
                                    );
                                }

                                if (!Array.isArray(timetableSlots)) {
                                    throw new Error(
                                        `Invalid timetable response for ${subject.kod_subjek}.`
                                    );
                                }

                                return (
                                    Array.isArray(timetableSlots)
                                        ? timetableSlots
                                        : []
                                ).map(slot => ({

                                    ...slot,

                                    courseName: subject.nama_subjek,
                                    courseCode: subject.kod_subjek,

                                    // Keep the section from the subject record
                                    section: subject.seksyen

                                }));

                            }
                        );

                        // Step 5: Combine timetable records
                        const results = await Promise.allSettled(timetableRequests);

                        const allSlots = [];

                        let failedRequests = 0;

                        results.forEach(result => {

                            if (result.status === "fulfilled") {

                                allSlots.push(...result.value);

                            } else {

                                failedRequests++;

                                console.error(
                                    "A subject timetable could not be loaded:",
                                    result.reason
                                );

                            }

                        });

                        if (failedRequests === results.length &&
                            results.length > 0) {

                            throw new Error(
                                "Unable to retrieve any subject timetables."
                            );
                        }

                        // Step 6: Convert TTMS records
                        this.timetableData =
                            this.convertTimetableData(allSlots);

                        // Only cache the result if every subject request succeeded.
                        if (failedRequests === 0) {
                            this.saveDashboardCache({
                                timetableData: this.timetableData
                            });

                            console.log("Dashboard timetable: Cache updated.");
                        } else {
                            console.warn(
                                "Some timetable requests failed. Result will not be cached."
                            );
                        }

                    } catch (error) {

                        console.error("Dashboard timetable error:", error);

                        this.errorMessage =
                            error.message || "Unable to retrieve timetable.";

                    } finally {

                        this.loading = false;

                    }

                },


                // Convert raw TTMS timetable records
                convertTimetableData(slots) {

                    const days = [
                        "Sunday",
                        "Monday",
                        "Tuesday",
                        "Wednesday",
                        "Thursday",
                        "Friday",
                        "Saturday"
                    ];

                    return slots.map(slot => {

                        const dayIndex =
                            Number(slot.hari) - 1;

                        // Same time conversion assumption as timetable.html:
                        // TTMS masa 1 starts at 7 AM.
                        const startHour =
                            Number(slot.masa) + 6;

                        const endHour =
                            startHour + 1;

                        const formatTime = hour =>
                            `${String(hour).padStart(2, "0")}:00`;

                        return {

                            timetableId: slot.id_jws,

                            day: days[dayIndex],

                            start: formatTime(startHour),

                            end: formatTime(endHour),

                            courseCode: slot.courseCode,

                            courseName: slot.courseName,

                            venue:
                                slot.ruang?.nama_ruang_singkatan ||
                                "Venue not available",

                            venueCode:
                                slot.ruang?.kod_ruang || "",

                            section: slot.seksyen || slot.section || ""

                        };

                    }).filter(course =>
                        course.day && course.start && course.end
                    );

                },

                // Switch summary card between hours and session/class count
                toggleSummaryMetric() {
                    this.summaryMode = this.summaryMode === "hours" ? "count" : "hours";           
                },
            },          

            async mounted() {
                // Initialize the user's authentication information.
                const initialized = this.initialisePage();

                // Stop if the user is not authenticated.
                if (!initialized) {
                    return;
                }

                // Load the appropriate dashboard based on user role.
                if (this.userRole === "admin") {

                    await this.fetchAdminStatistics();

                } else {

                    await this.fetchTimetable();

                    // Start notifications only after timetable loading.
                    this.startNotificationMonitoring();

                }

            },

            beforeUnmount() {
                if (this.notificationTimer) {
                    clearInterval(this.notificationTimer);
                    this.notificationTimer = null;
                }

                if (this.handleVisibilityChange) {
                    document.removeEventListener(
                        "visibilitychange",
                        this.handleVisibilityChange
                    );
                }
            },

        };
DashboardView.template = `<main class="dashboard-container">
<!-- Dashboard Heading -->
<div class="dashboard-heading">
<h1>Dashboard</h1>
<p>Welcome back, {{ fullname }}</p>
</div>
<!-- Admin Dashboard -->
<div v-if="userRole === 'admin' && !loading && !errorMessage"
     class="admin-dashboard">

    <div class="section-heading">
        <div>
            <h2>Faculty Overview</h2>
            <p v-if="currentSemester">
                Academic Session: {{ currentSemester.sesi }}
                | Semester: {{ currentSemester.semester }}
            </p>
        </div>
        <i class="fa fa-bar-chart section-icon"></i>
    </div>

    <section class="dashboard-summary admin-summary">

        <!-- Total Courses -->
        <div class="summary-card">
            <div class="summary-card-heading">
                <h3>Total Courses</h3>
                <i class="fa fa-book"></i>
            </div>
            <div class="summary-value">
                {{ adminStatistics.totalCourses }}
            </div>
            <p class="summary-description">
                Courses offered this semester
            </p>
        </div>

        <!-- Total Students -->
        <div class="summary-card">
            <div class="summary-card-heading">
                <h3>Total Students</h3>
                <i class="fa fa-users"></i>
            </div>
            <div class="summary-value">
                {{ adminStatistics.totalStudents }}
            </div>
            <p class="summary-description">
                Students registered this semester
            </p>
        </div>

        <!-- Total Lecturers -->
        <div class="summary-card">
            <div class="summary-card-heading">
                <h3>Total Lecturers</h3>
                <i class="fa fa-user"></i>
            </div>
            <div class="summary-value">
                {{ adminStatistics.totalLecturers }}
            </div>
            <p class="summary-description">
                Lecturers teaching this semester
            </p>
        </div>

        <!-- Total Venues -->
        <div class="summary-card">
            <div class="summary-card-heading">
                <h3>Total Venues</h3>
                <i class="fa fa-building"></i>
            </div>
            <div class="summary-value">
                {{ adminStatistics.totalVenues }}
            </div>
            <p class="summary-description">
                Available FSKSM venues
            </p>
        </div>

    </section>
</div>
<!-- Loading -->
<div class="dashboard-message" v-if="loading">
<i class="fa fa-spinner fa-spin"></i>
<p>
    {{ userRole === 'admin'
        ? 'Loading faculty statistics...'
        : 'Loading your timetable...' }}
</p>
</div>
<!-- Error -->
<div class="dashboard-message error-message" v-else-if="errorMessage">
<i class="fa fa-exclamation-circle"></i>
<p>{{ errorMessage }}</p>
</div>
<!-- Upcoming Class Notifications (Dashboard banner) -->
<section aria-label="Upcoming class notifications" aria-live="polite" class="notification-area" v-if="notifications.length &gt; 0">
<article :key="notification.id" class="class-notification" v-for="notification in notifications">
<div class="notification-icon">
<i class="fa fa-bell"></i>
</div>
<div class="notification-content">
<h3>{{ notification.title }}</h3>
<p class="notification-course">
                        {{ notification.courseName }}
                        <span v-if="notification.courseCode">({{ notification.courseCode }})</span>
</p>
<p><i class="fa fa-clock-o"></i> Class time: {{ notification.classTime }}</p>
<p><i class="fa fa-map-marker"></i> Venue: {{ notification.venue }}</p>
</div>
<button @click="dismissNotification(notification.id)" aria-label="Dismiss notification" class="notification-dismiss" type="button">
<i class="fa fa-times"></i>
</button>
</article>
</section>
<!-- Dashboard -->
<div class="dashboard-content" v-if="!loading &amp;&amp; !errorMessage">
<!-- Today's Timetable -->
<section class="dashboard-section" v-if="userRole !== 'admin'">
<div class="section-heading">
<div>
<h2> {{ userRole === 'lecturer'
                             ? "Today's Teaching Timetable"
                             : "Today's Timetable" }}
                        </h2>
<p>{{ todayDate }}</p>
</div>
<i class="fa fa-calendar section-icon"></i>
</div>
<div class="timetable-card">
<div class="empty-timetable" v-if="todaySchedule.length === 0">
<i class="fa fa-calendar-o"></i>
<p>No classes scheduled for today.</p>
</div>
<div :key="course.timetableId || course.courseCode + course.start" class="timetable-item" v-for="(course, index) in todaySchedule">
<div class="class-time">
<span>{{ formatDisplayTime(course.start) }}</span>
<span>{{ formatDisplayTime(course.end) }}</span>
</div>
<div class="class-details">
<h3>{{ course.courseCode }}</h3>
<p>{{ course.courseName }}</p>
<p v-if="course.section">
<i class="fa fa-users"></i>
                                Section {{ course.section }}
                            </p>
<p>
<i class="fa fa-map-marker"></i>
                                {{ course.venue }}
                            </p>
</div>
</div>
</div>
<div class="view-timetable-link">
<router-link to="/timetable">
                        View Full Timetable
                        <i class="fa fa-arrow-right"></i>
</router-link>
</div>
</section>
<!-- Dashboard Summary -->
<section class="dashboard-summary" v-if="userRole !== 'admin'">
<!-- Today's Classes -->
<div @click="toggleSummaryMetric" class="summary-card toggle-summary-card" title="Click to switch between class hours and session count">
<div class="summary-card-heading">
<h3>
                            {{ summaryMetricLabel }}
                        </h3>
<i :class="summaryMetricIcon"></i>
</div>
<div class="summary-value">
                        {{ summaryMetricValue }}
                    </div>
<p class="summary-description">
                        {{ summaryMetricDescription }}
                    </p>
<span class="switch-hint"><i class="fa fa-exchange"></i></span>
</div>
<!-- Upcoming Class -->
<div class="summary-card upcoming-card">
<div class="summary-card-heading">
<h3>
                            {{ upcomingClassStatus }}
                        </h3>
<i class="fa fa-clock-o"></i>
</div>
<div v-if="upcomingClass">
<p class="upcoming-course">
                            {{ upcomingClass.courseCode }}
                        </p>
<p class="upcoming-course-name">
                            {{ upcomingClass.courseName }}
                        </p>
<p class="upcoming-time">
<i class="fa fa-clock-o"></i>
                            {{ formatDisplayTime(upcomingClass.start) }}
                            -
                            {{ formatDisplayTime(upcomingClass.end) }}
                        </p>
<p class="upcoming-venue">
<i class="fa fa-map-marker"></i>
                            {{ upcomingClass.venue }}
                        </p>
</div>
<div class="no-upcoming-class" v-else="">
                        No more classes today.
                    </div>
</div>
</section>
</div>
</main>
`;
export default DashboardView;
