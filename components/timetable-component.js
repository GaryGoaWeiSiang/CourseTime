export default {
    name: 'TimetableComponent',

    props: {
        timetableData: {
            type: Array,
            default: () => []
        },

        initialTab: {
            type: String,
            default: "daily",
            validator: value =>
                ["daily", "weekly"].includes(value)
        },

        weeklyOnly: {
            type: Boolean,
            default: false
        },

        timetableType: {
            type: String,
            default: "course",
            validator: value =>
                ["course", "venue"].includes(value)
        },
    },

    data() {
        return {
            days: [
                'Sunday', 'Monday', 'Tuesday',
                'Wednesday', 'Thursday', 'Friday',
                'Saturday'
            ],

            activeTab: this.weeklyOnly ? "weekly" : this.initialTab,
            selectedDay: new Date().getDay(),
            selectedCourse: null,

            startHour: 7,
            endHour: 23,
            hourHeight: 60
        };
    },

    computed: {
        selectedDayCourses() {
            return this.timetableData
                .filter(course =>
                    course.day === this.days[this.selectedDay]
                )
                .sort((a, b) =>
                    this.timeToMinutes(a.start) -
                    this.timeToMinutes(b.start)
                );
        },

        // Combine adjacent one-hour TTMS records
        // into one class session for the daily view.
        dailySchedule() {
            const sessions = [];

            this.selectedDayCourses.forEach(course => {
                const previous = sessions[sessions.length - 1];

                const sameClass = previous &&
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
        },

        totalClassHours() {
            if (this.dailySchedule.length === 0) {
                return "0.0";
            }

            const intervals = this.dailySchedule
                .map(course => ({
                    start: this.timeToMinutes(course.start),
                    end: this.timeToMinutes(course.end)
                }))
                .filter(interval => interval.end > interval.start)
                .sort((a, b) => a.start - b.start);

            if (intervals.length === 0) {
                return "0.0";
            }

            let totalMinutes = 0;
            let currentStart = intervals[0].start;
            let currentEnd = intervals[0].end;

            for (let i = 1; i < intervals.length; i++) {
                const interval = intervals[i];

                if (interval.start <= currentEnd) {
                    currentEnd = Math.max(
                        currentEnd,
                        interval.end
                    );
                } else {
                    totalMinutes += currentEnd - currentStart;

                    currentStart = interval.start;
                    currentEnd = interval.end;
                }
            }

            totalMinutes += currentEnd - currentStart;

            return (totalMinutes / 60).toFixed(1);
        },

        nextClass() {
            if (this.selectedDay !== new Date().getDay()) {
                return this.dailySchedule[0] || null;
            }

            const now = new Date();
            const currentMinutes =
                now.getHours() * 60 + now.getMinutes();

            return this.dailySchedule.find(course =>
                this.timeToMinutes(course.end) > currentMinutes
            ) || null;
        },

        timeSlots() {
            const slots = [];

            for (
                let hour = this.startHour;
                hour < this.endHour;
                hour++
            ) {
                slots.push({
                    hour,
                    label: this.formatHour(hour)
                });
            }

            return slots;
        },

        formatSelectedDate() {
            const selectedDate = new Date();
            const currentDay = selectedDate.getDay();

            selectedDate.setDate(
                selectedDate.getDate() +
                (this.selectedDay - currentDay)
            );

            return selectedDate.toLocaleDateString("en-MY", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
            });
        },

        dailyTimeslotGroups() {
            return this.groupTimeslots(this.dailySchedule);
        },
    },

    methods: {
        formatHour(hour) {
            const period = hour >= 12 ? 'PM' : 'AM';
            const displayHour =
                hour % 12 === 0 ? 12 : hour % 12;

            return `${displayHour}:00 ${period}`;
        },

        formatDate() {
            return new Date().toLocaleDateString('en-MY', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            });
        },

        formatDateValue(dateValue) {
            if (!dateValue) return "Not specified";

            const date = new Date(`${dateValue}T00:00:00`);

            if (Number.isNaN(date.getTime())) {
                return dateValue;
            }

            return date.toLocaleDateString("en-MY", {
                day: "numeric",
                month: "long",
                year: "numeric"
            });
        },


        // Get the date number for a weekday in the current week.
        getWeekDate(dayIndex) {
            const date = new Date();

            date.setHours(0, 0, 0, 0);
            date.setDate(
                date.getDate() - date.getDay() + dayIndex
            );

            return date.getDate();
        },

        // Display weekday date in the mobile calendar header.
        formatWeekDate(dayIndex) {
            const date = new Date();

            date.setHours(0, 0, 0, 0);
            date.setDate(
                date.getDate() - date.getDay() + dayIndex
            );

            return date.toLocaleDateString('en-MY', {
                day: 'numeric',
                month: 'short'
            });
        },

        formatDuration(course) {
            const minutes =
                this.timeToMinutes(course.end) -
                this.timeToMinutes(course.start);

            const hours = Math.floor(minutes / 60);
            const remainingMinutes = minutes % 60;

            if (remainingMinutes === 0) {
                return `${hours} hr${hours !== 1 ? 's' : ''}`;
            }

            return `${hours} hr ${remainingMinutes} min`;
        },

        timeToMinutes(time) {
            if (!time || !time.includes(':')) {
                return 0;
            }

            const [hour, minute] = time.split(':').map(Number);

            return hour * 60 + minute;
        },

        formatDisplayTime(time) {
            if (!time) return '';

            const [hour, minute] = time.split(':').map(Number);

            const period = hour >= 12 ? 'PM' : 'AM';
            const displayHour = hour % 12 || 12;

            return `${displayHour}:${String(minute).padStart(2, '0')} ${period}`;
        },

        getCourseStyle(course) {
            const startMinutes =
                this.timeToMinutes(course.start);

            const endMinutes =
                this.timeToMinutes(course.end);

            const timetableStart = this.startHour * 60;
            const pixelsPerMinute = this.hourHeight / 60;

            const top =
                (startMinutes - timetableStart) *
                pixelsPerMinute;

            const height =
                (endMinutes - startMinutes) *
                pixelsPerMinute;

            return {
                top: `${top}px`,
                height: `${height}px`
            };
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

        selectDay(index) {
            this.selectedDay = index;
        },

        closeCourse() {
            this.selectedCourse = null;
        },

        getCourseModalStyle(course) {
            const color = this.getCourseColor(course.courseCode);

            return {
                borderLeft: `6px solid ${color.border}`
            };
        },

        // Group bookings that occupy exactly the same day and timeslot.
        groupTimeslots(bookings) {
            const groups = {};

            bookings.forEach(booking => {
                const key = `${booking.day}_${booking.start}_${booking.end}`;

                if (!groups[key]) {
                    groups[key] = {
                        timetableId: key,
                        day: booking.day,
                        start: booking.start,
                        end: booking.end,
                        bookings: []
                    };
                }

                groups[key].bookings.push(booking);
            });

            return Object.values(groups).sort((a, b) =>
                this.timeToMinutes(a.start) -
                this.timeToMinutes(b.start)
            );
        },

        // Get grouped bookings for a particular day.
        getDayTimeslotGroups(day) {
            const bookings = this.timetableData.filter(
                booking => booking.day === day
            );

            return this.groupTimeslots(bookings);
        },

        // Get grouped bookings for a mobile calendar hour.
        getMobileCoursesAtTime(day, hour) {
            const slotStart = hour * 60;
            const slotEnd = slotStart + 60;

            const bookings = this.timetableData.filter(booking => {
                const start = this.timeToMinutes(booking.start);
                const end = this.timeToMinutes(booking.end);

                return booking.day === day &&
                    start < slotEnd &&
                    end > slotStart;
            });

            return this.groupTimeslots(bookings);
        },

        // Open the complete timeslot instead of an individual booking.
        openCourse(courseOrGroup) {
            const bookings = courseOrGroup.bookings ||
                [courseOrGroup];

            this.selectedCourse = {
                day: courseOrGroup.day,
                start: courseOrGroup.start,
                end: courseOrGroup.end,
                bookings
            };
        },

        getBookingTypeLabel(bookingType) {
            const type = String(bookingType || '')
                .trim()
                .toLowerCase();

            if (type === 'course') {
                return 'Course Booking';
            }

            return 'Reserved Booking';
        },

    },

    template: `
        <div class="ct-timetable">

            <!-- VIEW TABS -->
            <div class="ct-view-tabs" v-if="!weeklyOnly">
                <button
                    class="ct-view-tab"
                    :class="{ active: activeTab === 'daily' }"
                    @click="activeTab = 'daily'"
                >
                    Daily View
                </button>

                <button
                    class="ct-view-tab"
                    :class="{ active: activeTab === 'weekly' }"
                    @click="activeTab = 'weekly'"
                >
                    Weekly View
                </button>
            </div>

            <!-- DAILY VIEW -->
            <div
                v-if="!weeklyOnly && activeTab === 'daily'"
                class="ct-daily-view"
            >

                <div class="ct-daily-heading">
                    <div>
                        <h2>
                            {{ timetableType === 'venue'
                                ? "Today's Venue Bookings"
                                : "Today's Classes" }}
                        </h2>

                        <p>
                            {{ timetableType === 'venue'
                                ? "View the venue bookings for the selected day."
                                : "View your daily timetable and upcoming classes." }}
                        </p>
                    </div>
                </div>

                <!-- Day selector -->
                <div class="ct-day-selector">
                    <button
                        v-for="(day, index) in days"
                        :key="day"
                        class="ct-day-button"
                        :class="{ active: selectedDay === index }"
                        @click="selectDay(index)"
                    >
                        {{ day.substring(0, 3) }}
                    </button>
                </div>

                <!-- Daily summary -->
                <div class="ct-summary-grid">
                    <div class="ct-summary-card">
                        <span class="ct-summary-value">
                            {{ dailySchedule.length }}
                        </span>
                        <span class="ct-summary-label">
                            {{ timetableType === 'venue' ? 'Bookings' : 'Classes' }}
                        </span>
                    </div>

                    <div class="ct-summary-card">
                        <span class="ct-summary-value">
                            {{ totalClassHours }}
                        </span>
                        <span class="ct-summary-label">
                            {{ timetableType === 'venue' ? 'Booked hours' : 'Class hours' }}
                        </span>
                    </div>
                </div>

                <!-- Next class -->
                <div v-if="nextClass" class="ct-next-class">
                    <div class="ct-next-label">
                        {{ selectedDay === new Date().getDay()
                            ? (timetableType === 'venue'
                                ? 'UPCOMING BOOKING'
                                : 'UPCOMING CLASS')
                            : (timetableType === 'venue'
                                ? 'FIRST BOOKING'
                                : 'FIRST CLASS') }}
                    </div>

                    <h3>{{ nextClass.courseCode }}</h3>
                    <p>{{ nextClass.courseName }}</p>

                    <div class="ct-next-details">
                        {{ formatDisplayTime(nextClass.start) }} –
                        {{ formatDisplayTime(nextClass.end) }}
                    </div>

                    <div class="ct-next-details">
                        Section {{ nextClass.section || 'N/A' }}
                        ·
                        {{ nextClass.venue || 'Venue unavailable' }}
                    </div>
                </div>

                <div v-else class="ct-no-next">
                    {{ timetableType === 'venue'
                        ? 'No upcoming venue bookings for this day.'
                        : 'No upcoming classes for this day.' }}
                </div>

                <!-- Daily class list -->
                <h3 class="ct-section-heading">
                    {{ selectedDay === new Date().getDay()
                        ? (timetableType === 'venue'
                            ? "Today's Bookings"
                            : "Today's Classes")
                        : days[selectedDay] +
                            (timetableType === 'venue'
                                ? "'s Bookings"
                                : "'s Classes") }}
                </h3>

                <div
                    v-if="dailySchedule.length > 0"
                    class="ct-daily-list"
                >
                    
                <button
                    v-for="group in dailyTimeslotGroups"
                    :key="group.timetableId"
                    type="button"
                    class="ct-daily-card"
                    :style="getCourseColorStyle(group.bookings[0])"
                    @click="openCourse(group)"
                >
                    <div class="ct-card-main">
                        <div class="ct-card-time">
                            {{ formatDisplayTime(group.start) }} -
                            {{ formatDisplayTime(group.end) }}
                        </div>

                        <div class="ct-card-title">
                            <strong>
                                {{ group.bookings[0].courseCode ||
                                    group.bookings[0].venue ||
                                    'Reserved' }}
                            </strong>

                            <span
                                v-if="timetableType === 'course' && group.bookings[0].courseName"
                                class="ct-card-course-name"
                            >
                                {{ group.bookings[0].courseName }}
                            </span>
                        </div>

                        <div class="ct-card-details">
                            <template v-if="timetableType === 'venue'">
                                {{ getBookingTypeLabel(group.bookings[0].bookingType) }}
                            </template>

                            <template v-else>
                                Section {{ group.bookings[0].section || 'N/A' }}
                                ·
                                {{ group.bookings[0].venue || 'Venue unavailable' }}
                            </template>
                        </div>
                    </div>

                    <div
                        v-if="group.bookings.length > 1"
                        class="ct-card-more"
                    >
                        +{{ group.bookings.length - 1 }} more
                    </div>
                </button>

                </div>

                <div v-else class="ct-empty-message">
                    {{ timetableType === 'venue'
                        ? 'No venue bookings scheduled for '
                        : 'No classes scheduled for ' }}
                    {{ days[selectedDay] }}.
                </div>

            </div>

            <!-- WEEKLY VIEW -->
            <div
                v-if="weeklyOnly || activeTab === 'weekly'"
                class="ct-weekly-view"
            >

                <p v-if="!weeklyOnly" class="ct-weekly-description">
                    Your complete timetable from Sunday to Saturday.
                </p>

                <!-- MOBILE WEEKLY CALENDAR -->
                <div class="ct-mobile-weekly-calendar">

                    <div class="ct-mobile-calendar-grid">

                        <!-- Header row -->
                        <div class="ct-mobile-calendar-corner">
                            Time
                        </div>

                        <div
                            v-for="(day, dayIndex) in days"
                            :key="day"
                            class="ct-mobile-calendar-day-heading"
                        >
                            <strong>
                                {{ day.substring(0, 3) }}
                            </strong>

                            <span>
                                {{ formatWeekDate(dayIndex) }}
                            </span>
                        </div>

                        <!-- Time rows -->
                        <template
                            v-for="slot in timeSlots"
                            :key="slot.hour"
                        >

                            <!-- Time label -->
                            <div class="ct-mobile-calendar-time">
                                {{ slot.label.replace(':00 ', '') }}
                            </div>

                            <!-- Seven weekday cells -->
                            <div
                                v-for="day in days"
                                :key="day + '-' + slot.hour"
                                class="ct-mobile-calendar-cell"
                            >
  
                            <button
                                v-for="group in getMobileCoursesAtTime(day, slot.hour)"
                                :key="group.timetableId"
                                type="button"
                                class="ct-mobile-calendar-course"
                                :style="getCourseColorStyle(group.bookings[0])"
                                @click="openCourse(group)"
                            >
                                <span class="ct-mobile-course-title">
                                    {{ group.bookings[0].courseCode ||
                                        group.bookings[0].venue ||
                                        'Reserved' }}
                                </span>

                                <span
                                    v-if="group.bookings.length > 1"
                                    class="ct-mobile-course-more"
                                >
                                    +{{ group.bookings.length - 1 }} more
                                </span>
                            </button>

                            </div>

                        </template>

                    </div>

                    <p class="ct-mobile-calendar-hint">
                        {{ timetableType === 'venue'
                            ? 'Tap a booking to view its full details.'
                            : 'Tap a class to view its full details.' }}
                    </p>

                </div>

                <!-- DESKTOP WEEKLY TIMETABLE -->
                <div class="ct-desktop-weekly">

                    <div class="ct-timetable-header">

                        <div class="ct-time-header">
                            Time
                        </div>

                        <div
                            v-for="(day, index) in days"
                            :key="day"
                            class="ct-day-header"
                            :class="{ selected: selectedDay === index }"
                        >
                            {{ day }}
                        </div>

                    </div>

                    <div class="ct-timetable-body">

                        <!-- Time column -->
                        <div class="ct-time-column">

                            <div
                                v-for="slot in timeSlots"
                                :key="slot.hour"
                                class="ct-time-slot"
                            >
                                {{ slot.label }}
                            </div>

                        </div>

                        <!-- Day columns -->
                        <div
                            v-for="(day, index) in days"
                            :key="day"
                            class="ct-day-column"
                            :class="{ active: selectedDay === index }"
                        >

                            <div
                                v-for="slot in timeSlots"
                                :key="slot.hour"
                                class="ct-hour-slot"
                            ></div>

                            <button
                                v-for="group in getDayTimeslotGroups(day)"
                                :key="group.timetableId"
                                type="button"
                                class="ct-course-block"
                                :style="{
                                    ...getCourseStyle(group),
                                    ...getCourseColorStyle(group.bookings[0])
                                }"
                                @click="openCourse(group)"
                            >
                                <div class="ct-course-block-content">
                                    <div class="ct-course-code">
                                        {{ group.bookings[0].courseCode ||
                                            group.bookings[0].venue ||
                                            'Reserved' }}
                                    </div>

                                    <div class="ct-course-venue">
                                        {{ group.bookings[0].venue || '' }}
                                    </div>
                                </div>

                                <div
                                    v-if="group.bookings.length > 1"
                                    class="ct-course-overlap-count"
                                >
                                    +{{ group.bookings.length - 1 }} more
                                </div>
                            </button>

                        </div>

                    </div>

                </div>

            </div>

            
            <!-- Timetable Timeslot Details Modal -->
                <div
                    v-if="selectedCourse"
                    class="ct-modal-overlay"
                    @click.self="closeCourse"
                >
                    
                    <div
                        class="ct-course-modal"
                        :style="getCourseModalStyle(
                            selectedCourse.bookings[0]
                        )"
                    >
                        <button
                            type="button"
                            class="ct-close-button"
                            @click="closeCourse"
                            aria-label="Close timetable details"
                        >
                            &times;
                        </button>

                        <div class="ct-modal-heading">
                            <span class="ct-modal-label">
                                {{ timetableType === 'venue'
                                    ? 'VENUE BOOKING DETAILS'
                                    : 'COURSE TIMETABLE DETAILS' }}
                            </span>

                            <h2>{{ selectedCourse.day }}</h2>

                            <p class="ct-modal-course-name">
                                {{ formatDisplayTime(selectedCourse.start) }}
                                –
                                {{ formatDisplayTime(selectedCourse.end) }}
                            </p>

                            <span class="ct-modal-booking-count">
                                {{ selectedCourse.bookings.length }}
                                {{ selectedCourse.bookings.length === 1
                                    ? (timetableType === 'venue' ? 'Booking' : 'Class')
                                    : (timetableType === 'venue' ? 'Bookings' : 'Classes') }}
                            </span>
                        </div>

                        <hr>

                        <h3 class="ct-modal-section-heading">
                            {{ timetableType === 'venue'
                                ? 'Booking Details'
                                : 'Class Details' }}
                        </h3>

                        <div
                            v-for="(booking, index) in selectedCourse.bookings"
                            :key="booking.timetableId || index"
                            class="ct-modal-booking-card"
                        >
                            <div class="ct-modal-booking-header">
                                <span class="ct-modal-booking-number">
                                    {{ timetableType === 'venue'
                                        ? 'Booking'
                                        : 'Class' }}
                                    {{ index + 1 }}
                                </span>

                                <span
                                    v-if="timetableType === 'venue'"
                                    class="ct-modal-booking-type"
                                >
                                    {{ getBookingTypeLabel(booking.bookingType) }}
                                </span>
                            </div>

                            <h3>
                                {{ booking.courseCode ||
                                    (timetableType === 'venue' ? 'Booking' : 'Class') }}
                            </h3>

                            <p class="ct-modal-course-name">
                                {{ booking.courseName || 'No description available' }}
                            </p>

                            <div class="ct-modal-details">

                                <p>
                                    <i class="fa fa-users"></i>
                                    <strong>Section:</strong>
                                    {{ booking.section || 'N/A' }}
                                </p>

                                <p v-if="booking.venueName || booking.venue">
                                    <i class="fa fa-map-marker"></i>
                                    <strong>Venue:</strong>
                                    {{ booking.venueName || booking.venue }}
                                </p>

                                <p v-if="booking.venueCode">
                                    <i class="fa fa-building"></i>
                                    <strong>Venue Code:</strong>
                                    {{ booking.venueCode }}
                                </p>

                                <p v-if="booking.lecturer || booking.nama_pensyarah">
                                    <i class="fa fa-user"></i>
                                    <strong>Lecturer:</strong>
                                    {{ booking.lecturer || booking.nama_pensyarah }}
                                </p>

                                <p v-if="booking.eventCode">
                                    <i class="fa fa-hashtag"></i>
                                    <strong>Booking Reference:</strong>
                                    {{ booking.eventCode }}
                                </p>

                                <p v-if="booking.dateStart">
                                    <i class="fa fa-calendar-check-o"></i>
                                    <strong>Valid From:</strong>
                                    {{ formatDateValue(booking.dateStart) }}
                                </p>

                                <p v-if="booking.dateEnd">
                                    <i class="fa fa-calendar-times-o"></i>
                                    <strong>Valid Until:</strong>
                                    {{ formatDateValue(booking.dateEnd) }}
                                </p>

                            </div>
                        </div>
                    </div>

                </div>


            </div>

        </div>
    `
};
