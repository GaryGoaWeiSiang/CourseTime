import TimetableComponent from "../components/timetable-component.js";

    const TTMS_URL =
        window.location.hostname === "localhost" ||
         window.location.hostname === "127.0.0.1"
    ? "http://web.fc.utm.my/ttms/web_man_webservice_json.cgi"
    : "/api/ttms";

    const ADMIN_AUTH_URL =
    window.location.hostname === "localhost" ||
         window.location.hostname === "127.0.0.1"
    ? "http://web.fc.utm.my/ttms/auth-admin.php" :
    "/api/admin-auth";


    
const CourseListView = {

        components: {
            TimetableComponent
        },

        data() {
            return {

                // Authentication
                authentication: null,

                loginId: "",
                sessionId: "",
                fullname: "",
                noPekerja: "",
                userGroup: "",
                userRole: "",

                // User role
                isLecturer: false,
                isAdmin: false,

                // Academic sessions
                semesters: [],
                selectedSemesterKey: "",

                // Courses
                courses: [],
                loading: true,
                errorMessage: "",
                allCourses: [],

                // Course caching
                cacheDuration: 15 * 60 * 1000, // 10 minutes
                courseFetchComplete: true,

                // Search
                searchQuery: "",

                // Selected course
                selectedCourse: null,

                // Lecturer student list
                courseStudents: [],
                loadingStudents: false,
                studentError: "",
                studentSearchQuery: "",

                // Selected student's timetable
                selectedStudent: null,
                studentTimetableData: [],
                loadingStudentTimetable: false,
                studentTimetableError: ""

            };
        },


        computed: {

            pageTitle() {
                if (this.isAdmin) return "All Available Courses";

                return this.isLecturer
                    ? "My Teaching Courses"
                    : "My Courses";
            },

            pageDescription() {
                if (this.isAdmin) {
                    return "View all courses offered by FSKSM across available academic sessions and semesters.";
                }

                return this.isLecturer
                    ? "View the courses and sections assigned to you, and manage your enrolled students."
                    : "View the courses and sections you are registered for.";
            },

            selectedSemester() {

                return this.semesters.find(
                    semester =>
                        semester.key === this.selectedSemesterKey
                ) || null;

            },


            filteredCourses() {

                let result = [...this.courses];

                const query = this.searchQuery.trim().toLowerCase();

                if (query) {

                    result = result.filter(course => {

                        const code = String(
                            course.kod_subjek || ""
                        ).toLowerCase();

                        const name = this.getCourseName(course)
                            .toLowerCase();

                        return code.includes(query) ||
                               name.includes(query);

                    });

                }

                return result.sort((a, b) => {

                    return String(a.kod_subjek || "")
                        .localeCompare(String(b.kod_subjek || ""));

                });

            },


            filteredStudents() {

                const query = this.studentSearchQuery
                    .trim()
                    .toLowerCase();

                if (!query) {
                    return this.courseStudents;
                }

                return this.courseStudents.filter(student => {

                    const name = String(
                        student.nama || ""
                    ).toLowerCase();

                    const matric = String(
                        student.no_matrik || ""
                    ).toLowerCase();

                    return name.includes(query) ||
                           matric.includes(query);

                });

            }

        },


        methods: {

            // -------------------------------------------------
            // Initialise page
            // -------------------------------------------------

            initialisePage() {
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
                    this.authentication = userData;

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

            // -------------------------------------------------
            // Course cache
            // -------------------------------------------------

            getCourseCacheKey() {
                const userIdentifier =
                    this.userRole === "lecturer"
                        ? this.noPekerja
                        : this.loginId;

                return `courseListCache_${this.userRole}_${userIdentifier}`;

            },

            getCachedCourseData() {
                const cacheKey = this.getCourseCacheKey();

                const cachedData = sessionStorage.getItem(cacheKey);

                if (!cachedData) {
                    return null;
                }

                try {

                    const parsedData = JSON.parse(cachedData);

                    const cacheAge = Date.now() - parsedData.timestamp;

                    if (cacheAge >= this.cacheDuration) {

                        sessionStorage.removeItem(cacheKey);

                        console.log("Course list cache expired.");

                        return null;

                    }

                    console.log("Course list restored from cache.");

                    return parsedData.data;

                } catch (error) {

                    console.error("Unable to read course cache:", error);

                    sessionStorage.removeItem(cacheKey);

                    return null;

                }

            },

            saveCourseCache(data) {
                const cacheKey = this.getCourseCacheKey();

                const cacheData = {
                    timestamp: Date.now(),
                    data: data
                };

                try {

                    sessionStorage.setItem(
                        cacheKey,
                        JSON.stringify(cacheData)
                    );

                    console.log("Course list cache updated.");

                } catch (error) {

                    console.error("Unable to save course cache:", error);

                }

            },


            // -------------------------------------------------
            // TTMS request helper
            // -------------------------------------------------

            
            async fetchJSON(url, errorMessage) {
                console.log("Request URL:", url);

                try {
                    const response = await fetch(url);
                    const rawText = await response.text();

                    console.log("HTTP Status:", response.status);
                    console.log("Response Body:", rawText);

                    if (!response.ok) {
                        throw new Error(
                            `${errorMessage} (HTTP ${response.status}): ${rawText}`
                        );
                    }

                    if (!rawText.trim()) {
                        throw new Error("TTMS returned an empty response.");
                    }

                    try {
                        return JSON.parse(rawText);
                    } catch (error) {
                        throw new Error(
                            "Invalid JSON response: " + rawText
                        );
                    }

                } catch (error) {
                    console.error("TTMS request failed:", error);
                    throw error;
                }
            },



            // -------------------------------------------------
            // Academic session / semester
            // -------------------------------------------------

            async fetchSemesters() {
                this.loading = true;
                this.errorMessage = "";

                try {

                    // Step 1: Check for previously cached course data.
                    const cachedData = this.getCachedCourseData();

                    let data = [];

                    if (cachedData !== null && Array.isArray(cachedData)) {

                        // Restore all courses from cache.
                        data = cachedData;

                    } else {

                        // Step 2: Retrieve courses based on account type.
                        this.courseFetchComplete = true;

                        if (this.isAdmin) {
                            data = await this.fetchAdminCourses();
                        }
                        else if (this.isLecturer) {
                            data = await this.fetchLecturerCourses();
                        }
                        else {
                            data = await this.fetchStudentCourses();
                        }

                        if (!Array.isArray(data)) {
                            throw new Error("Unexpected course response.");
                        }

                        // Step 3: Save only complete results.
                        if (this.courseFetchComplete) {
                            this.saveCourseCache(data);
                        } else {
                            console.warn(
                                "Some course requests failed. Course data will not be cached."
                            );
                        }

                    }

                    this.allCourses = data;

                    // Step 4: Extract unique academic session and semester combinations.
                    const uniqueSemesters = new Map();

                    data.forEach(course => {

                        const sesi = course.sesi ?? course.ses;
                        const semester = course.semester;

                        if (
                            sesi === undefined ||
                            semester === undefined ||
                            sesi === null ||
                            semester === null
                        ) {
                            return;
                        }

                        const key = `${sesi}::${semester}`;

                        if (!uniqueSemesters.has(key)) {

                            uniqueSemesters.set(key, {
                                sesi,
                                semester,
                                key,
                                courseCodes: new Set()
                            });

                        }

                        if (course.kod_subjek) {

                            uniqueSemesters.get(key).courseCodes.add(
                                String(course.kod_subjek).trim().toUpperCase()
                            );

                        }

                    });

                    this.semesters = Array.from(
                        uniqueSemesters.values()
                    ).map(semester => ({

                        sesi: semester.sesi,
                        semester: semester.semester,
                        key: semester.key,
                        courseCount: semester.courseCodes.size

                    }));

                    // Step 5: Sort newest academic session first.
                    this.semesters.sort((a, b) => {

                        const yearA = parseInt(a.sesi.split("/")[0]) || 0;
                        const yearB = parseInt(b.sesi.split("/")[0]) || 0;

                        if (yearA !== yearB) {
                            return yearB - yearA;
                        }

                        return Number(b.semester) - Number(a.semester);

                    });

                    if (this.semesters.length === 0) {

                        throw new Error(
                            "No academic sessions with course records were found."
                        );

                    }

                    // Step 6: Automatically select the latest available semester.
                    this.selectedSemesterKey = this.semesters[0].key;

                    this.updateDisplayedCourses();

                } catch (error) {

                    console.error("fetchSemesters error:", error);

                    this.errorMessage =
                        error.message || "Unable to retrieve courses.";

                } finally {

                    this.loading = false;

                }

            },

          updateDisplayedCourses() {

              const selected = this.selectedSemester;

              if (!selected) {
                  this.courses = [];
                  return;
              }

              this.courses = this.allCourses.filter(course => {

                  const courseSession = course.sesi ?? course.ses;

                  return (
                      String(courseSession) === String(selected.sesi) &&
                      String(course.semester) === String(selected.semester)
                  );

              });

          },


            // -------------------------------------------------
            // Retrieve courses based on user role
            // -------------------------------------------------

            fetchCourses() {
                this.updateDisplayedCourses();
            },


            // -------------------------------------------------
            // Student: pelajar_subjek
            // -------------------------------------------------

            async fetchStudentCourses() {

                if (!this.loginId) {

                    throw new Error(
                        "Student matric number is missing from authentication."
                    );

                }

                const params = new URLSearchParams({

                    entity: "pelajar_subjek",

                    no_matrik: this.loginId

                });

                const data = await this.fetchJSON(
                    `${TTMS_URL}?${params}`,
                    "Unable to retrieve registered courses."
                );

                return data;

            },


            // -------------------------------------------------
            // Lecturer: pensyarah_subjek
            // -------------------------------------------------

            async fetchLecturerCourses() {

                if (!this.noPekerja) {

                    throw new Error(
                        "Lecturer staff number is missing from authentication."
                    );

                }

                const params = new URLSearchParams({

                    entity: "pensyarah_subjek",

                    no_pekerja: this.noPekerja

                });

                const data = await this.fetchJSON(
                    `${TTMS_URL}?${params}`,
                    "Unable to retrieve teaching courses."
                );

                return data;

            },

            // -------------------------------------------------
            // Admin: Retrieve all available FSKSM courses
            // -------------------------------------------------

            async fetchAdminCourses() {

                // Step 1: Retrieve available academic sessions.
                const semesterData = await this.fetchJSON(
                    `${TTMS_URL}?entity=sesisemester`,
                    "Unable to retrieve academic sessions."
                );

                const availableSemesters = Array.isArray(semesterData)
                    ? semesterData
                    : [semesterData];

                if (availableSemesters.length === 0) {
                    throw new Error("No academic sessions are available.");
                }

                // Step 2: Retrieve courses for every available semester.
                const requests = availableSemesters.map(async semester => {

                    const params = new URLSearchParams({
                        entity: "subjek",
                        sesi: semester.sesi,
                        semester: String(semester.semester)
                    });

                    const data = await this.fetchJSON(
                        `${TTMS_URL}?${params.toString()}`,
                        `Unable to retrieve courses for ${semester.sesi}, Semester ${semester.semester}.`
                    );

                    if (!Array.isArray(data)) {
                        throw new Error("Unexpected course data from TTMS.");
                    }

                    // Attach semester information to each course.
                    return data.map(course => ({
                        ...course,

                        sesi: course.sesi ?? semester.sesi,

                        semester: course.semester ?? semester.semester
                    }));
                });

                // Step 3: Collect successful requests.
                const results = await Promise.allSettled(requests);

                const allCourses = [];

                let failedRequests = 0;

                results.forEach(result => {

                    if (result.status === "fulfilled") {
                        allCourses.push(...result.value);
                    }
                    else {
                        failedRequests++;

                        console.error(
                            "Unable to retrieve courses for a semester:",
                            result.reason
                        );
                    }

                });

                if (allCourses.length === 0) {
                    throw new Error(
                        failedRequests === results.length
                            ? "Unable to retrieve courses from TTMS."
                            : "No courses were found in the available academic sessions."
                    );
                }

                // Mark incomplete results so fetchSemesters() will not cache them.
                if (failedRequests > 0) {
                    this.courseFetchComplete = false;

                    console.warn(
                        `${failedRequests} academic semester request(s) failed.`
                    );
                }

                console.log("Admin - All Available Courses:", allCourses);

                return allCourses;
            },


            // -------------------------------------------------
            // Get course name
            // -------------------------------------------------

            getCourseName(course) {

                return (
                    course.nama_subjek ||
                    course.nama_kursus ||
                    course.courseName ||
                    course.kod_subjek ||
                    "Unknown Course"
                );

            },


            // Unique key for course cards
            getCourseKey(course) {

                return [
                    course.kod_subjek,
                    course.seksyen,
                    course.sesi || course.ses || "",
                    course.semester || ""
                ].join("-");

            },


            // -------------------------------------------------
            // Open selected course
            // -------------------------------------------------

            async openCourse(course) {

                this.selectedCourse = course;

                this.courseStudents = [];
                this.studentError = "";
                this.studentSearchQuery = "";

                if (this.isLecturer) {

                    await this.fetchCourseStudents();

                }

            },


            // -------------------------------------------------
            // Obtain admin session ID
            // -------------------------------------------------

            async getAdminSessionId() {

                if (!this.sessionId) {

                    throw new Error(
                        "User session ID is missing."
                    );

                }

                const params = new URLSearchParams({

                    session_id: this.sessionId

                });

                const data = await this.fetchJSON(
                    `${ADMIN_AUTH_URL}?${params}`,
                    "Unable to obtain the authorized admin session."
                );

                if (
                    !Array.isArray(data) ||
                    !data[0] ||
                    !data[0].session_id
                ) {

                    throw new Error(
                        "Invalid admin session response."
                    );

                }

                return data[0].session_id;

            },


            // -------------------------------------------------
            // Lecturer: retrieve students in selected course
            // -------------------------------------------------

            async fetchCourseStudents() {

                if (!this.selectedCourse) {
                    return;
                }

                this.loadingStudents = true;
                this.studentError = "";
                this.courseStudents = [];

                try {

                    const course = this.selectedCourse;

                    if (
                        !course.kod_subjek ||
                        course.seksyen === undefined
                    ) {

                        throw new Error(
                            "Course code or section is missing."
                        );

                    }

                    // Step 1: Obtain authorized admin session.
                    const adminSessionId =
                        await this.getAdminSessionId();

                    // Step 2: Build the subjek_pelajar request.
                    const params = new URLSearchParams({

                        entity: "subjek_pelajar",

                        session_id: adminSessionId,

                        sesi:
                            course.sesi ??
                            course.ses ??
                            this.selectedSemester.sesi,

                        semester:
                            course.semester ??
                            this.selectedSemester.semester,

                        kod_subjek: course.kod_subjek,

                        seksyen: String(course.seksyen)

                    });

                    // Step 3: Retrieve student records.
                    const data = await this.fetchJSON(
                        `${TTMS_URL}?${params}`,
                        "Unable to retrieve enrolled students."
                    );

                    if (!Array.isArray(data)) {

                        throw new Error(
                            "Unexpected student response from TTMS."
                        );

                    }

                    this.courseStudents = data;

                } catch (error) {

                    console.error(
                        "fetchCourseStudents error:",
                        error
                    );

                    this.studentError =
                        error.message ||
                        "Unable to retrieve enrolled students.";

                } finally {

                    this.loadingStudents = false;

                }

            },

            // -------------------------------------------------
            // Lecturer: View student's overall timetable
            // -------------------------------------------------

            async viewStudentTimetable(student) {

                this.selectedStudent = student;

                this.studentTimetableData = [];
                this.studentTimetableError = "";
                this.loadingStudentTimetable = true;

                try {

                    if (!student.no_matrik) {
                        throw new Error("Student matric number is missing.");
                    }

                    // Step 1: Retrieve student's registered courses.
                    const params = new URLSearchParams({

                        entity: "pelajar_subjek",

                        no_matrik: student.no_matrik

                    });

                    const subjects = await this.fetchJSON(
                        `${TTMS_URL}?${params}`,
                        "Unable to retrieve the student's registered courses."
                    );

                    if (!Array.isArray(subjects)) {
                        throw new Error("Invalid student course information.");
                    }

                    // Step 2: Filter courses to the selected academic semester.
                    const selectedSession =
                        this.selectedCourse.sesi ??
                        this.selectedCourse.ses;

                    const selectedSemester =
                        this.selectedCourse.semester;

                    const currentSubjects = subjects.filter(subject => {

                        const subjectSession =
                            subject.sesi ?? subject.ses;

                        return (
                            String(subjectSession) === String(selectedSession) &&
                            String(subject.semester) === String(selectedSemester)
                        );

                    });

                    if (currentSubjects.length === 0) {
                        return;
                    }

                    // Step 3: Retrieve timetable for every registered course.
                    const requests = currentSubjects.map(async subject => {

                        if (
                            !subject.kod_subjek ||
                            subject.seksyen === undefined ||
                            subject.seksyen === null
                        ) {
                            return [];
                        }

                        const timetableParams = new URLSearchParams({

                            entity: "jadual_subjek",

                            sesi: subject.sesi ?? subject.ses,

                            semester: subject.semester,

                            kod_subjek: subject.kod_subjek,

                            seksyen: String(subject.seksyen)

                        });

                        const slots = await this.fetchJSON(
                            `${TTMS_URL}?${timetableParams}`,
                            `Unable to retrieve timetable for ${subject.kod_subjek}.`
                        );

                        if (!Array.isArray(slots)) {
                            return [];
                        }

                        // Attach course information to each timetable record.
                        return slots.map(slot => ({

                            ...slot,

                            courseCode: subject.kod_subjek,

                            courseName:
                                subject.nama_subjek ||
                                subject.nama_kursus ||
                                subject.kod_subjek,

                            section: subject.seksyen

                        }));

                    });

                    // Step 4: Wait for all timetable requests.
                    const results = await Promise.allSettled(requests);

                    const allSlots = [];

                    let failedRequests = 0;

                    results.forEach(result => {

                        if (result.status === "fulfilled") {

                            allSlots.push(...result.value);

                        } else {

                            failedRequests++;

                            console.error(
                                "Student timetable request failed:",
                                result.reason
                            );

                        }

                    });

                    if (
                        failedRequests === results.length &&
                        results.length > 0
                    ) {
                        throw new Error(
                            "Unable to retrieve the student's timetable records."
                        );
                    }

                    // Step 5: Convert TTMS records into timetable component format.
                    this.studentTimetableData =
                        this.convertStudentTimetableData(allSlots);

                    if (
                        this.studentTimetableData.length === 0 &&
                        failedRequests > 0
                    ) {
                        throw new Error(
                            "Unable to retrieve any timetable records successfully."
                        );
                    }

                } catch (error) {

                    console.error(
                        "viewStudentTimetable error:",
                        error
                    );

                    this.studentTimetableError =
                        error.message || "Unable to retrieve student timetable.";

                } finally {

                    this.loadingStudentTimetable = false;

                }

            },


            // -------------------------------------------------
            // Convert TTMS timetable records
            // -------------------------------------------------

            convertStudentTimetableData(slots) {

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

                    // TTMS masa = 1 corresponds to 7:00 AM.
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

                        section:
                            slot.seksyen ||
                            slot.section ||
                            "N/A",

                        venue:
                            slot.ruang?.nama_ruang_singkatan ||
                            slot.nama_ruang_singkatan ||
                            "Venue not available",

                        venueCode:
                            slot.ruang?.kod_ruang ||
                            slot.kod_ruang ||
                            ""

                    };

                }).filter(course =>
                    course.day &&
                    course.start &&
                    course.end
                );

            },


            // -------------------------------------------------
            // Close student timetable modal
            // -------------------------------------------------

            closeStudentTimetable() {

                this.selectedStudent = null;

                this.studentTimetableData = [];

                this.studentTimetableError = "";

            },

            // -------------------------------------------------
            // Close modal
            // -------------------------------------------------

            closeCourse() {

                this.selectedCourse = null;

                this.courseStudents = [];
                this.studentError = "";
                this.studentSearchQuery = "";

            }

        },


        mounted() {
            this.initialisePage();
            this.isLecturer = this.userRole === "lecturer";
            this.isAdmin = this.userRole === "admin";
            // Fetch courses only when authentication is available.
            if (this.loginId && this.userRole) {
                this.fetchSemesters();
            }
        }

    };
CourseListView.template = `<main class="ct-page">
<!-- Page heading -->
<section class="ct-page-heading">
<h1>{{ pageTitle }}</h1>
<p>
                {{ pageDescription }}
            </p>
</section>
<!-- Summary -->
<section class="ct-summary">
<div class="ct-summary-card">
<div class="ct-summary-icon">
<i class="fa fa-book"></i>
</div>
<div class="ct-summary-info">
<span>
    {{ isAdmin
        ? "Available Courses"
        : isLecturer
            ? "Teaching Courses"
            : "Registered Courses" }}
</span>
<strong>{{ filteredCourses.length }}</strong>
</div>
</div>
<div class="ct-summary-card">
<div class="ct-summary-icon">
<i class="fa fa-calendar"></i>
</div>
<div class="ct-summary-info">
<span>Selected Semester</span>
<strong style="font-size:17px">
                        {{ selectedSemester ? selectedSemester.semester : "-" }}
                    </strong>
<span v-if="selectedSemester">
                        {{ selectedSemester.sesi }}
                    </span>
</div>
</div>
</section>
<!-- Filters -->
<section class="ct-filter-panel">
<div class="ct-filter-heading">
<i class="fa fa-filter"></i>
                Course Filters
            </div>
<div class="ct-filter-row">
<div class="ct-filter-group">
<label for="semesterSelect">
                        Academic Session / Semester
                    </label>
<select @change="fetchCourses" id="semesterSelect" v-model="selectedSemesterKey">
<option disabled="" value="">
                            Select semester
                        </option>
<option :key="semester.key" :value="semester.key" v-for="semester in semesters">
                            {{ semester.sesi }} - Semester {{ semester.semester }} ({{ semester.courseCount }} courses)
                        </option>
</select>
</div>
<div class="ct-filter-group">
<label for="courseSearch">
                        Search Course
                    </label>
<input class="ct-search-input" id="courseSearch" placeholder="Search by course code or name..." type="search" v-model="searchQuery"/>
</div>
</div>
</section>
<!-- Course list -->
<section>
<div class="ct-section-heading">
<h2>
    {{ isAdmin
    ? "All Available Courses"
    : isLecturer
        ? "My Teaching Courses"
        : "My Registered Courses" }}
</h2>
<span class="ct-result-count">
                    {{ filteredCourses.length }} course(s)
                </span>
</div>
<!-- Loading -->
<div class="ct-state" v-if="loading">
<div class="ct-spinner"></div>
<h3>Loading courses...</h3>
<p>
                    Retrieving course information from TTMS.
                </p>
</div>
<!-- Error -->
<div class="ct-state" v-else-if="errorMessage">
<div class="ct-state-icon">
<i class="fa fa-exclamation-circle"></i>
</div>
<h3>Unable to Load Courses</h3>
<p>{{ errorMessage }}</p>
<button @click="fetchCourses" class="ct-retry-button">
<i class="fa fa-refresh"></i>
                    Try Again
                </button>
</div>
<!-- No courses -->
<div class="ct-state" v-else-if="filteredCourses.length === 0">
<div class="ct-state-icon">
<i class="fa fa-folder-open-o"></i>
</div>
<h3>
                    {{ searchQuery ? "No Matching Courses" : "No Courses Found" }}
                </h3>
<p v-if="searchQuery">
                    Try searching with another course code or name.
                </p>
<p v-else="">
                    No courses were found for the selected academic session
                    and semester.
                </p>
</div>
<!-- Course cards -->
<div class="ct-course-grid" v-else="">
<button :key="getCourseKey(course)" @click="openCourse(course)" class="ct-course-card" type="button" v-for="course in filteredCourses">
<div class="ct-course-card-top">
<span class="ct-course-code">
                            {{ course.kod_subjek || "Unknown Course" }}
                        </span>
<div class="ct-course-icon">
<i class="fa fa-book"></i>
</div>
</div>
<h3 class="ct-course-name">
                        {{ getCourseName(course) }}
                    </h3>
<div class="ct-course-details">
<!-- Admin course information -->
<template v-if="isAdmin">

    <div class="ct-course-detail">
        <i class="fa fa-users"></i>
        <span>
            {{ course.bil_seksyen ?? "N/A" }} sections
        </span>
    </div>

    <div class="ct-course-detail">
        <i class="fa fa-graduation-cap"></i>
        <span>
            {{ course.bil_pelajar ?? "N/A" }} students
        </span>
    </div>

    <div class="ct-course-detail">
        <i class="fa fa-user"></i>
        <span>
            {{ course.bil_pensyarah ?? "N/A" }} lecturers
        </span>
    </div>

</template>

<!-- Lecturer course information -->
<template v-else-if="isLecturer">

    <div class="ct-course-detail">
        <i class="fa fa-users"></i>
        <span>
            Section {{ course.seksyen || "-" }}
        </span>
    </div>

    <div class="ct-course-detail">
        <i class="fa fa-user"></i>
        <span>
            {{ course.bil_pelajar ?? "N/A" }} students
        </span>
    </div>

</template>

<!-- Student course information -->
<template v-else>

    <div class="ct-course-detail">
        <i class="fa fa-users"></i>
        <span>
            Section {{ course.seksyen || "-" }}
        </span>
    </div>

    <div class="ct-course-detail">
        <i class="fa fa-graduation-cap"></i>
        <span>
            {{ course.kod_fakulti || "FSKSM" }}
        </span>
    </div>

</template>
</div>
<div class="ct-course-card-bottom">
<span>
                            {{ isLecturer ? "View Enrolled Students" : "View Course Details" }}
                        </span>
<i class="fa fa-arrow-right"></i>
</div>
</button>
</div>
</section>
</main>
<div @click.self="closeCourse" class="ct-modal-overlay" v-if="selectedCourse">
<div aria-labelledby="courseModalTitle" aria-modal="true" class="ct-modal" role="dialog">
<div class="ct-modal-header">
<div>
<h2 id="courseModalTitle">
                        {{ getCourseName(selectedCourse) }}
                    </h2>
<p>
                        {{ selectedCourse.kod_subjek }}
                        · Section {{ selectedCourse.seksyen || "-" }}
                    </p>
</div>
<button @click="closeCourse" aria-label="Close" class="ct-close-button" type="button">
<i class="fa fa-times"></i>
</button>
</div>
<div class="ct-modal-body">
<!-- Course information -->
<div class="ct-modal-summary">
<div class="ct-modal-info">
<span>Course Code</span>
<strong>{{ selectedCourse.kod_subjek }}</strong>
</div>
<div class="ct-modal-info">
<span>Section</span>
<strong>{{ selectedCourse.seksyen || "-" }}</strong>
</div>
<div class="ct-modal-info">
<span>Academic Session</span>
<strong>{{ selectedCourse.sesi || selectedCourse.ses || selectedSemester?.sesi || "-" }}</strong>
</div>
<div class="ct-modal-info">
<span>Semester</span>
<strong>{{ selectedCourse.semester ?? selectedSemester?.semester ?? "-" }}</strong>
</div>
</div>
<!-- Lecturer student list -->
<template v-if="isLecturer">
<div class="ct-modal-subheading">
<h3>
<i class="fa fa-users"></i>
                            Enrolled Students
                        </h3>
<span class="ct-result-count">
                            {{ filteredStudents.length }} student(s)
                        </span>
</div>
<div class="ct-modal-loading" v-if="loadingStudents">
<div class="ct-spinner"></div>
                        Retrieving enrolled students...
                    </div>
<div class="ct-state" v-else-if="studentError">
<div class="ct-state-icon">
<i class="fa fa-exclamation-circle"></i>
</div>
<h3>Unable to Retrieve Students</h3>
<p>{{ studentError }}</p>
<button @click="fetchCourseStudents" class="ct-retry-button">
<i class="fa fa-refresh"></i>
                            Try Again
                        </button>
</div>
<div class="ct-state" v-else-if="filteredStudents.length === 0">
<div class="ct-state-icon">
<i class="fa fa-user-o"></i>
</div>
<h3>No Students Found</h3>
<p>
                            No student records were returned for this course section.
                        </p>
</div>
<template v-else="">
<div class="ct-student-search">
<input class="ct-search-input" placeholder="Search student name or matric number..." type="search" v-model="studentSearchQuery"/>
</div>
<div class="ct-student-list">
<div :key="student.no_matrik || index" class="ct-student-item" v-for="(student, index) in filteredStudents">
<div class="ct-student-avatar">
<i class="fa fa-user"></i>
</div>
<div class="ct-student-info">
<strong>
                                        {{ student.nama || "Unnamed Student" }}
                                    </strong>
<span>
                                        {{ student.no_matrik || "No matric number" }}
                                    </span>
</div>
<span class="ct-student-status" v-if="student.status">
                                    {{ student.status }}
                                </span>
<button @click.stop="viewStudentTimetable(student)" class="ct-student-timetable-button" type="button">
<i class="fa fa-calendar"></i>
                                    View Timetable
                                </button>
</div>
</div>
</template>
</template>
<!-- Admin course information -->
<div v-if="isAdmin">

    <div class="ct-modal-subheading">
        <h3>
            <i class="fa fa-info-circle"></i>
            Course Overview
        </h3>
    </div>

    <div class="ct-modal-summary">

        <div class="ct-modal-info">
            <span>Total Sections</span>
            <strong>
                {{ selectedCourse.bil_seksyen ?? "N/A" }}
            </strong>
        </div>

        <div class="ct-modal-info">
            <span>Total Students</span>
            <strong>
                {{ selectedCourse.bil_pelajar ?? "N/A" }}
            </strong>
        </div>

        <div class="ct-modal-info">
            <span>Total Lecturers</span>
            <strong>
                {{ selectedCourse.bil_pensyarah ?? "N/A" }}
            </strong>
        </div>

        <div class="ct-modal-info">
            <span>Faculty / Domain</span>
            <strong>
                {{ selectedCourse.domain || selectedCourse.kod_fakulti || "FSKSM" }}
            </strong>
        </div>

    </div>

    <p style="font-size:13px; line-height:1.7; color:#666;">
        This course is available in the selected academic session.
        Course timetable information can be accessed through the
        relevant timetable page.
    </p>

</div>

<!-- Student information -->
<div v-else>
    <div class="ct-modal-subheading">
        <h3>
            <i class="fa fa-info-circle"></i>
            Course Information
        </h3>
    </div>

    <p style="font-size:13px; line-height:1.7; color:#666;">
        This course is listed under your registered courses.
        You can view its timetable from the Timetable page.
    </p>

    <router-link
        class="ct-modal-close-action"
        to="/timetable"
        style="display:inline-block; text-decoration:none;"
    >
        <i class="fa fa-calendar"></i>
        View Timetable
    </router-link>
</div>
</div>
</div>
</div>
<div @click.self="closeStudentTimetable" class="ct-modal-overlay ct-student-timetable-overlay" v-if="selectedStudent">
<div class="ct-student-timetable-modal">
<!-- Modal header -->
<div class="ct-student-timetable-header">
<div>
<h2>Student Timetable</h2>
<p>
                        {{ selectedStudent.nama || "Unnamed Student" }}
                        ·
                        {{ selectedStudent.no_matrik }}
                    </p>
</div>
<button @click="closeStudentTimetable" aria-label="Close student timetable" class="ct-close-button" type="button">
<i class="fa fa-times"></i>
</button>
</div>
<!-- Modal body -->
<div class="ct-student-timetable-body">
<div class="ct-state" v-if="loadingStudentTimetable">
<div class="ct-spinner"></div>
<h3>Loading Student Timetable...</h3>
<p>
                        Retrieving registered courses and timetable records.
                    </p>
</div>
<div class="ct-state" v-else-if="studentTimetableError">
<div class="ct-state-icon">
<i class="fa fa-exclamation-circle"></i>
</div>
<h3>Unable to Load Timetable</h3>
<p>{{ studentTimetableError }}</p>
<button @click="viewStudentTimetable(selectedStudent)" class="ct-retry-button" type="button">
<i class="fa fa-refresh"></i>
                        Try Again
                    </button>
</div>
<div class="ct-state" v-else-if="studentTimetableData.length === 0">
<div class="ct-state-icon">
<i class="fa fa-calendar-o"></i>
</div>
<h3>No Timetable Found</h3>
<p>
                        No timetable records were found for this student
                        in the selected academic semester.
                    </p>
</div>
<div v-else="">
<div class="ct-student-semester-info">
<i class="fa fa-calendar"></i>

                        Academic Session:
                        {{ selectedCourse.sesi || selectedCourse.ses }}

                        · Semester {{ selectedCourse.semester }}
                    </div>
<timetable-component :timetable-data="studentTimetableData" weekly-only="">
</timetable-component>
</div>
</div>
</div>
</div>`;
export default CourseListView;
