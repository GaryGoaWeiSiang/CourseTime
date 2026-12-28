// closeSidebar();
import TimetableComponent from "../components/timetable-component.js"

    
const TimetableView = {
        data(){
            return {
                loginId:"",
                fullname:"", 
                noPekerja:"", 
                sessionId:"", 
                userGroup:"", 
                timetableData: [], 
                loading: true, 
                errorMessage: "", 
                searchQuery: "", 
                selectedCourse: null,
                cacheDuration: 15*60*1000,
            }
        },

        components: { TimetableComponent,
        },

        computed: {

            searchResults() {

                const query = this.searchQuery.trim().toLowerCase();

                if (!query) {
                    return [];
                }

                const days = [
                    "Sunday",
                    "Monday",
                    "Tuesday",
                    "Wednesday",
                    "Thursday",
                    "Friday",
                    "Saturday"
                ];

                // Search by course code or course name
                const matchedCourses = this.timetableData
                    .filter(course => {

                        const courseCode =
                            (course.courseCode || "").toLowerCase();

                        const courseName =
                            (course.courseName || "").toLowerCase();

                        return courseCode.includes(query) ||
                            courseName.includes(query);

                    })
                    .sort((a, b) => {

                        const dayDifference =
                            days.indexOf(a.day) - days.indexOf(b.day);

                        if (dayDifference !== 0) {
                            return dayDifference;
                        }

                        return this.timeToMinutes(a.start) -
                            this.timeToMinutes(b.start);

                    });

                // Combine consecutive timetable slots
                const sessions = [];

                matchedCourses.forEach(course => {

                    const previous = sessions[sessions.length - 1];

                    const sameClass =
                        previous &&
                        previous.day === course.day &&
                        previous.courseCode === course.courseCode &&
                        previous.courseName === course.courseName &&
                        previous.section === course.section &&
                        previous.venue === course.venue &&
                        previous.end === course.start;

                    if (sameClass) {

                        previous.end = course.end;

                    } else {

                        sessions.push({ ...course });

                    }

                });

                return sessions;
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
                    return;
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

                } catch (error) {
                    console.error("Error reading authentication data:", error);

                    sessionStorage.removeItem("authentication");
                    this.$router.push("/login");
                }
            },
            
            getTimetableCacheKey() {
                const userIdentifier =
                    this.userRole === "lecturer"
                        ? this.noPekerja
                        : this.loginId;

                return `timetableCache_${this.userRole}_${userIdentifier}`;
            },

            getCachedTimetableData() {
                const cacheKey = this.getTimetableCacheKey();
                const cachedData = sessionStorage.getItem(cacheKey);

                if (!cachedData) {
                    return null;
                }

                try {
                    const parsedData = JSON.parse(cachedData);

                    const cacheAge = Date.now() - parsedData.timestamp;

                    if (cacheAge >= this.cacheDuration) {
                        sessionStorage.removeItem(cacheKey);

                        console.log("Timetable cache expired.");

                        return null;
                    }

                    console.log("Timetable data restored from cache.");

                    return parsedData.data;

                } catch (error) {
                    console.error("Unable to read timetable cache:", error);

                    sessionStorage.removeItem(cacheKey);

                    return null;
                }
            },

            saveTimetableCache(data) {
                const cacheKey = this.getTimetableCacheKey();

                const cacheData = {
                    timestamp: Date.now(),
                    data: data
                };

                try {
                    sessionStorage.setItem(
                        cacheKey,
                        JSON.stringify(cacheData)
                    );

                    console.log("Timetable cache updated.");

                } catch (error) {
                    console.error("Unable to save timetable cache:", error);
                }
            },
                        
            async fetchTimetable() {
                this.loading = true;
                this.errorMessage = "";

                // Check whether timetable data is already cached.
                const cachedData = this.getCachedTimetableData();

                if (cachedData !== null) {
                    this.timetableData = cachedData;
                    this.loading = false;

                    return;
                }

                // Cache unavailable or expired: retrieve fresh data.
                this.timetableData = [];

                const baseUrl =
                    window.location.hostname === "localhost" ||
         window.location.hostname === "127.0.0.1"
    ? "http://web.fc.utm.my/ttms/web_man_webservice_json.cgi"
    : "/api/ttms";

                try {
                    // Step 1: Get the current academic semester
                    const semesterResponse = await fetch(
                        `${baseUrl}?entity=sesisemester`
                    );

                    if (!semesterResponse.ok) {
                        throw new Error("Unable to retrieve academic semester.");
                    }

                    const semesterData = await semesterResponse.json();

                    const semesters = Array.isArray(semesterData)
                        ? semesterData
                        : [semesterData];

                    const now = new Date();

                    const today =
                        `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

                    const currentSemester = semesters.find(semester =>
                        semester.tarikh_mula <= today &&
                        semester.tarikh_tamat >= today
                    );

                    if (!currentSemester) {
                        throw new Error("Current semester could not be identified.");
                    }

                    // Step 2: Retrieve subjects based on user role
                    let subjects = [];

                    if (this.userGroup === "Pelajar FSKSM") {

                        // Student: retrieve registered subjects
                        const params = new URLSearchParams({
                            entity: "pelajar_subjek",
                            no_matrik: this.loginId
                        });

                        const response = await fetch(`${baseUrl}?${params}`);

                        if (!response.ok) {
                            throw new Error("Unable to retrieve registered subjects.");
                        }

                        subjects = await response.json();

                    } else if (this.userGroup === "Pensyarah") {

                        // Lecturer: retrieve subjects assigned to lecturer
                        const params = new URLSearchParams({
                            entity: "pensyarah_subjek",
                            no_pekerja: this.noPekerja
                        });

                        const response = await fetch(`${baseUrl}?${params}`);

                        if (!response.ok) {
                            throw new Error("Unable to retrieve teaching subjects.");
                        }

                        subjects = await response.json();

                    } else {
                        throw new Error("Unsupported user type.");
                    }

                    if (!Array.isArray(subjects)) {
                        throw new Error("Invalid subject information received from TTMS.");
                    }

                    // Step 3: Filter subjects for the current semester
                    const currentSubjects = subjects.filter(subject => {

                        const subjectSession = subject.sesi ?? subject.ses;
                        const subjectSemester = subject.semester;

                        // Some responses may omit semester information.
                        // Keep those records, but filter records that provide it.
                        const sessionMatches =
                            !subjectSession ||
                            subjectSession === currentSemester.sesi;

                        const semesterMatches =
                            subjectSemester === undefined ||
                            subjectSemester === null ||
                            Number(subjectSemester) ===
                                Number(currentSemester.semester);

                        return sessionMatches && semesterMatches;
                    });

                    if (currentSubjects.length === 0) {
                        this.timetableData = [];
                        // Cache the empty result to avoid repeating the same requests.
                        this.saveTimetableCache([]);
                        return;
                    }

                    // Step 4: Retrieve timetable for each subject and section
                    const requests = currentSubjects.map(async subject => {

                        if (!subject.kod_subjek || !subject.seksyen) {
                            throw new Error(
                                `Missing course code or section for ${subject.kod_subjek || "a subject"}.`
                            );
                        }

                        const params = new URLSearchParams({
                            entity: "jadual_subjek",
                            sesi: subject.sesi ?? subject.ses ??
                                currentSemester.sesi,
                            semester: subject.semester ??
                                currentSemester.semester,
                            kod_subjek: subject.kod_subjek,
                            seksyen: subject.seksyen
                        });

                        const response = await fetch(`${baseUrl}?${params}`);

                        if (!response.ok) {
                            throw new Error(
                                `Unable to retrieve timetable for ${subject.kod_subjek}.`
                            );
                        }

                        const slots = await response.json();

                        if (!Array.isArray(slots)) {
                            return [];
                        }

                        // Attach subject information to each timetable slot
                        return slots.map(slot => ({
                            ...slot,

                            courseCode: subject.kod_subjek,

                            courseName:
                                subject.nama_subjek ||
                                subject.nama_kursus ||
                                subject.courseName ||
                                subject.kod_subjek,

                            section: subject.seksyen
                        }));
                    });

                    // Step 5: Wait for all timetable requests
                    const results = await Promise.allSettled(requests);

                    const allSlots = [];
                    let failedRequests = 0;

                    results.forEach(result => {

                        if (result.status === "fulfilled") {
                            allSlots.push(...result.value);
                        } else {
                            failedRequests++;
                            console.error(
                                "Timetable retrieval failed:",
                                result.reason
                            );
                        }

                    });

                    if (failedRequests === results.length && results.length > 0) {
                        throw new Error(
                            "Unable to retrieve any timetable records from TTMS."
                        );
                    }

                    // Step 6: Convert records into CourseTime format
                    this.timetableData = this.convertTimetableData(allSlots);

                    if (failedRequests > 0) {
                        console.warn(
                            `${failedRequests} subject timetable request(s) failed.`
                        );
                    } else {
                        // Cache only when all timetable requests succeed.
                        this.saveTimetableCache(this.timetableData);
                    }

                } catch (error) {

                    console.error("fetchTimetable error:", error);

                    this.errorMessage =
                        error.message || "Unable to retrieve timetable.";

                } finally {

                    this.loading = false;

                }
            },

            openCourse(course) {
                this.selectedCourse = course;
            },

            closeCourse() {
                this.selectedCourse = null;
            },


            // Convert raw TTMS records into CourseTime format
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

                    const dayIndex = Number(slot.hari) - 1;

                    // TTMS masa = 1 corresponds to 7:00 AM
                    const startHour = Number(slot.masa) + 6;
                    const endHour = startHour + 1;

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
                            slot.nama_ruang_singkatan ||
                            "Venue not available",

                        venueCode:
                            slot.ruang?.kod_ruang ||
                            slot.kod_ruang ||
                            "",

                        section:
                            slot.seksyen ||
                            slot.section ||
                            "N/A"

                    };

                }).filter(course =>
                    course.day && course.start && course.end
                );

            },

            
            generateTable(){
                var timetable_container = document.getElementById("timetable-container");
                var timetable = document.createElement('table');
                timetable.border = "1";
                var row = document.createElement('tr')
                row.innerText = "Time";
                timetable.appendChild(row);
                timetable_container.appendChild(timetable);
            },

            timeToMinutes(time) {

                if (!time || !time.includes(":")) {
                    return 0;
                }

                const [hour, minute] = time.split(":").map(Number);

                return hour * 60 + minute;
            },

            formatDisplayTime(time) {

                if (!time) return "";

                const [hour, minute] = time.split(":").map(Number);

                const period = hour >= 12 ? "PM" : "AM";

                const displayHour =
                    hour % 12 === 0 ? 12 : hour % 12;

                return `${displayHour}:${String(minute).padStart(2, "0")} ${period}`;
            },

            getCourseColor(courseCode) {

                const colors = [
                    { background: '#DBEAFE', border: '#2563EB' },
                    { background: '#D1FAE5', border: '#059669' },
                    { background: '#FCE7F3', border: '#DB2777' },
                    { background: '#FEF3C7', border: '#D97706' },
                    { background: '#EDE9FE', border: '#7C3AED' },
                    { background: '#FFE4E6', border: '#E11D48' }
                ];

                let hash = 0;

                for (let i = 0; i < courseCode.length; i++) {
                    hash += courseCode.charCodeAt(i);
                }

                return colors[hash % colors.length];
            },

            getCourseColorStyle(course) {

                const color = this.getCourseColor(course.courseCode);

                return {
                    backgroundColor: color.background,
                    borderLeftColor: color.border
                };

            },

            getCourseModalStyle(course) {
                const color = this.getCourseColor(course.courseCode);

                return {
                    borderLeft: `6px solid ${color.border}`
                };
            },

        },

        mounted(){
            this.initialisePage();

            // Only fetch timetable after authentication is available.
            if (this.loginId && this.userRole) {
                this.fetchTimetable();
            } 
        }
    };
TimetableView.template = `<div class="w3-container">
<h1 style="font-size:24px">
            My Timetable
        </h1>
<p style="color: #666;">
            View your daily schedule and weekly timetable.
        </p>
<div v-if="loading">
            Loading timetable...
        </div>
<div v-else-if="errorMessage">
            {{ errorMessage }}
        </div>
<div v-else="">
<!-- Course Search -->
<div class="course-search-container">
<div class="course-search-box">
<i class="fa fa-search"></i>
<input aria-label="Search registered courses" placeholder="Search course code or course name..." type="search" v-model.trim="searchQuery"/>
<button @click="searchQuery = ''" aria-label="Clear search" class="clear-search" type="button" v-if="searchQuery">
<i class="fa fa-times"></i>
</button>
</div>
</div>
<!-- Search Results -->
<section class="course-search-results" v-if="searchQuery.trim()">
<h2>Search Results</h2>
<p class="search-result-count">
                    {{ searchResults.length }}
                    matching class session(s)
                </p>
<!-- Matching sessions -->
<div class="search-result-list" v-if="searchResults.length &gt; 0">
<div :key="course.timetableId || (
                            course.courseCode + course.day + course.start + index
                        )" :style="getCourseColorStyle(course)" @click="openCourse(course)" @keydown.enter="openCourse(course)" @keydown.space.prevent="openCourse(course)" class="search-result-card" role="button" tabindex="0" v-for="(course, index) in searchResults">
<div class="search-result-day">
<i class="fa fa-calendar"></i>
                            {{ course.day }}
                        </div>
<h3>{{ course.courseCode }}</h3>
<p class="search-course-name">
                            {{ course.courseName }}
                        </p>
<div class="search-course-details">
<p>
<i class="fa fa-clock-o"></i>
                                {{ formatDisplayTime(course.start) }}
                                –
                                {{ formatDisplayTime(course.end) }}
                            </p>
<p>
<i class="fa fa-users"></i>
                                Section {{ course.section || 'N/A' }}
                            </p>
<p>
<i class="fa fa-map-marker"></i>
                                {{ course.venue || 'Venue unavailable' }}
                            </p>
</div>
</div>
</div>
<!-- No results -->
<div class="no-search-results" v-else="">
<i class="fa fa-search"></i>
<p>No registered courses match "{{ searchQuery }}".</p>
<span>Try searching with another course code or name.</span>
</div>
</section>
<!-- Course Details Popup -->
<div @click.self="closeCourse" class="ct-search-modal-overlay" v-if="selectedCourse">
<div :style="getCourseModalStyle(selectedCourse)" class="ct-search-course-modal">
<button @click="closeCourse" aria-label="Close course details" class="ct-close-button" type="button">
                        ×
                    </button>
<h2>{{ selectedCourse.courseCode }}</h2>
<p class="ct-search-modal-course-name">
                        {{ selectedCourse.courseName }}
                    </p>
<hr/>
<div class="ct-search-modal-details">
<p>
<i class="fa fa-calendar"></i>
<strong> Day:</strong>
                            {{ selectedCourse.day }}
                        </p>
<p>
<i class="fa fa-users"></i>
<strong> Section:</strong>
                            {{ selectedCourse.section || 'N/A' }}
                        </p>
<p>
<i class="fa fa-clock-o"></i>
<strong> Time:</strong>
                            {{ formatDisplayTime(selectedCourse.start) }}
                            –
                            {{ formatDisplayTime(selectedCourse.end) }}
                        </p>
<p>
<i class="fa fa-hourglass-half"></i>
<strong> Duration:</strong>
                            {{
                                (
                                    timeToMinutes(selectedCourse.end) -
                                    timeToMinutes(selectedCourse.start)
                                ) / 60
                            }} hour(s)
                        </p>
<p>
<i class="fa fa-map-marker"></i>
<strong> Venue:</strong>
                            {{ selectedCourse.venue || 'Venue unavailable' }}
                        </p>
</div>
</div>
</div>
<!-- Normal Timetable -->
<timetable-component :timetable-data="timetableData" timetable-type="course" v-else="">
</timetable-component>
</div>
</div>`;
export default TimetableView;
