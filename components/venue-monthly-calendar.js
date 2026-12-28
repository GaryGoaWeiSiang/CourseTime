
export default {
    name: "VenueMonthlyCalendar",

    props: {
        bookingData: {
            type: Array,
            default: () => []
        }
    },

    data() {
        const today = new Date();

        return {
            selectedDate: this.toDateKey(today),
            selectedMonth: this.toMonthKey(today),
            selectedBooking: null,
            showSelectedDateModal: false,

            // Consistent colours for different courses.
            courseColors: [
                "#2563EB", "#059669", "#DB2777", "#D97706",
                "#7C3AED", "#0891B2", "#65A30D", "#E11D48",
                "#4F46E5", "#0D9488", "#C026D3", "#EA580C",
                "#0284C7", "#16A34A", "#9333EA", "#CA8A04",
                "#475569", "#BE123C", "#0F766E", "#6D28D9",
                "#A16207", "#0369A1", "#15803D", "#A21CAF"
            ]
        };
    },

    computed: {
        monthLabel() {
            const [year, month] = this.selectedMonth.split("-").map(Number);

            return new Date(year, month - 1, 1).toLocaleDateString("en-MY", {
                month: "long",
                year: "numeric"
            });
        },

        calendarDays() {
            const [year, month] = this.selectedMonth.split("-").map(Number);

            const firstDay = new Date(year, month - 1, 1);
            const startDate = new Date(firstDay);

            startDate.setDate(firstDay.getDate() - firstDay.getDay());

            const days = [];

            for (let i = 0; i < 42; i++) {
                const date = new Date(startDate);
                date.setDate(startDate.getDate() + i);

                const dateKey = this.toDateKey(date);
                const bookings = this.getBookingsForDate(dateKey);

                // Get distinct courses/events for this date.
                const uniqueCourses = this.getUniqueCourses(bookings);

                days.push({
                    date,
                    dateKey,
                    dayNumber: date.getDate(),
                    inCurrentMonth: date.getMonth() === month - 1,
                    isToday: dateKey === this.toDateKey(new Date()),
                    isSelected: dateKey === this.selectedDate,
                    bookings,
                    uniqueCourses
                });
            }

            return days;
        },

        selectedDateBookings() {
            return this.getBookingsForDate(this.selectedDate)
                .sort((a, b) =>
                    this.timeToMinutes(a.start) -
                    this.timeToMinutes(b.start)
                );
        },

        selectedDateLabel() {
            return new Date(
                this.selectedDate + "T00:00:00"
            ).toLocaleDateString("en-MY", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
            });
        },

        selectedDateCourses() {
            return this.getUniqueCourses(this.selectedDateBookings);
        },

        courseColorMap() {
            // Collect every unique course code.
            const courseCodes = [
                ...new Set(
                    this.bookingData
                        .map(booking => booking.courseCode)
                        .filter(code => code && code !== "BOOKING")
                )
            ].sort();

            const colorMap = {};

            courseCodes.forEach((code, index) => {
                colorMap[code] =
                    this.courseColors[index % this.courseColors.length];
            });

            // Non-course bookings use a neutral colour.
            colorMap["BOOKING"] = "#64748B";

            return colorMap;
        }
    },

    methods: {
        toDateKey(date) {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, "0");
            const day = String(date.getDate()).padStart(2, "0");

            return `${year}-${month}-${day}`;
        },

        toMonthKey(date) {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, "0");

            return `${year}-${month}`;
        },

        // Get all TTMS records that apply to a particular date.
        getRawBookingsForDate(dateKey) {
            const selectedDate = new Date(dateKey + "T00:00:00");
            const dayNames = [
                "Sunday", "Monday", "Tuesday",
                "Wednesday", "Thursday", "Friday", "Saturday"
            ];

            const selectedDayName = dayNames[selectedDate.getDay()];

            return this.bookingData.filter(booking => {
                if (!booking.dateStart || !booking.dateEnd) {
                    return false;
                }

                if (
                    dateKey < booking.dateStart ||
                    dateKey > booking.dateEnd
                ) {
                    return false;
                }

                return booking.day === selectedDayName;
            });
        },

        // Merge adjacent hourly records into one booking.
        getBookingsForDate(dateKey) {
            const rawBookings = this.getRawBookingsForDate(dateKey)
                .slice()
                .sort((a, b) =>
                    this.timeToMinutes(a.start) -
                    this.timeToMinutes(b.start)
                );

            const merged = [];

            rawBookings.forEach(booking => {
                const previous = merged[merged.length - 1];

                const sameBooking = previous &&
                    previous.courseCode === booking.courseCode &&
                    previous.courseName === booking.courseName &&
                    previous.section === booking.section &&
                    previous.venue === booking.venue &&
                    previous.bookingType === booking.bookingType &&
                    previous.end === booking.start;

                if (sameBooking) {
                    previous.end = booking.end;
                } else {
                    merged.push({ ...booking });
                }
            });

            return merged;
        },

        // Get unique course/event codes for the coloured dots.
        getUniqueCourses(bookings) {
            const unique = new Map();

            bookings.forEach(booking => {
                const code = booking.courseCode || "BOOKING";

                if (!unique.has(code)) {
                    unique.set(code, booking);
                }
            });

            return Array.from(unique.values());
        },

        // Generate a consistent colour from the course code.
        getCourseColor(courseCode) {
            const code = String(courseCode || "BOOKING");

            return this.courseColorMap[code] || "#64748B";
        },

        getCourseDotStyle(booking) {
            return {
                backgroundColor: this.getCourseColor(booking.courseCode)
            };
        },

        getBookingCardStyle(booking) {
            const color = this.getCourseColor(booking.courseCode);

            return {
                backgroundColor: `${color}18`,
                borderLeftColor: color
            };
        },


        // Background intensity depends on the number of bookings.
        getBookingVolumeClass(count) {
            if (count >= 5) return "volume-high";
            if (count >= 3) return "volume-medium";
            if (count >= 1) return "volume-low";

            return "";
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
            const displayHour = hour % 12 || 12;

            return `${displayHour}:${String(minute).padStart(2, "0")} ${period}`;
        },

        previousMonth() {
            const [year, month] = this.selectedMonth.split("-").map(Number);
            const date = new Date(year, month - 2, 1);

            this.selectedMonth = this.toMonthKey(date);
            this.selectedDate = this.toDateKey(date);
        },

        nextMonth() {
            const [year, month] = this.selectedMonth.split("-").map(Number);
            const date = new Date(year, month, 1);

            this.selectedMonth = this.toMonthKey(date);
            this.selectedDate = this.toDateKey(date);
        },

        selectToday() {
            const today = new Date();

            this.selectedMonth = this.toMonthKey(today);
            this.selectedDate = this.toDateKey(today);
        },

        selectTodayIfOutsideMonth() {
            const selected = new Date(this.selectedDate + "T00:00:00");

            if (this.toMonthKey(selected) !== this.selectedMonth) {
                const [year, month] = this.selectedMonth.split("-").map(Number);

                this.selectedDate = this.toDateKey(
                    new Date(year, month - 1, 1)
                );
            }
        },

        getBookingModalStyle(booking) {
            const color = this.getCourseColor(booking.courseCode);

            return {
                borderLeft: `6px solid ${color}`
            };
        },

        openBookingModal(booking) {
            this.selectedBooking = {
                ...booking,
                dateLabel: this.selectedDateLabel
            };
        },

        closeBookingModal() {
            this.selectedBooking = null;
        },

        closeSelectedDateModal() {
            this.showSelectedDateModal = false;
        },

        selectDate(day) {
            this.selectedMonth = this.toMonthKey(day.date);
            this.selectedDate = day.dateKey;
            this.showSelectedDateModal = true;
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
        <section class="ct-monthly-calendar">

            <!-- Month navigation -->
            <div class="ct-month-navigation">
                <button
                    type="button"
                    class="ct-month-nav-button"
                    @click="previousMonth"
                    aria-label="Previous month"
                >
                    <i class="fa fa-chevron-left"></i>
                </button>

                <div class="ct-month-title">
                    <h2>{{ monthLabel }}</h2>

                    <button
                        type="button"
                        class="ct-month-today"
                        @click="selectToday"
                    >
                        Today
                    </button>
                </div>

                <button
                    type="button"
                    class="ct-month-nav-button"
                    @click="nextMonth"
                    aria-label="Next month"
                >
                    <i class="fa fa-chevron-right"></i>
                </button>
            </div>

            <!-- Month selection -->
            <div class="ct-month-picker">
                <label for="venueMonthPicker">Select month</label>

                <input
                    id="venueMonthPicker"
                    type="month"
                    v-model="selectedMonth"
                    @change="selectTodayIfOutsideMonth"
                >
            </div>

            <!-- Calendar -->
            <div class="ct-calendar-grid">

                <div
                    v-for="day in ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']"
                    :key="day"
                    class="ct-calendar-weekday"
                >
                    {{ day }}
                </div>

                <button
                    v-for="day in calendarDays"
                    :key="day.dateKey"
                    type="button"
                    class="ct-calendar-day"
                    :class="[
                        {
                            'outside-month': !day.inCurrentMonth,
                            'selected': day.isSelected,
                            'today': day.isToday,
                            'has-bookings': day.bookings.length > 0
                        },
                        getBookingVolumeClass(day.bookings.length)
                    ]"
                    @click="selectDate(day)"
                >
                    <span class="ct-calendar-day-number">
                        {{ day.dayNumber }}
                    </span>

                    <!-- Different colour for each course -->
                    <span
                        v-if="day.uniqueCourses.length > 0"
                        class="ct-calendar-course-dots"
                    >
                        <span
                            v-for="course in day.uniqueCourses.slice(0, 4)"
                            :key="course.courseCode"
                            class="ct-calendar-dot"
                            :style="getCourseDotStyle(course)"
                            :title="course.courseCode"
                        ></span>

                        <span
                            v-if="day.uniqueCourses.length > 4"
                            class="ct-calendar-more"
                        >
                            +{{ day.uniqueCourses.length - 4 }}
                        </span>
                    </span>

                    <!-- Number of distinct bookings -->
                    <span
                        v-if="day.bookings.length > 0"
                        class="ct-calendar-booking-count"
                    >
                        {{ day.bookings.length }}
                    </span>
                </button>
            </div>

            <!-- Legends -->
            <div class="ct-calendar-legend">

                <div class="ct-calendar-legend-group">
                    <strong>Booking volume</strong>

                    <span>
                        <i class="ct-legend-volume volume-legend-low"></i>
                        1–2
                    </span>

                    <span>
                        <i class="ct-legend-volume volume-legend-medium"></i>
                        3–4
                    </span>

                    <span>
                        <i class="ct-legend-volume volume-legend-high"></i>
                        5+
                    </span>
                </div>

                <div class="ct-calendar-legend-group">
                    <strong>Course colours</strong>
                    <span>Each colour represents a different course or event.</span>
                </div>
            </div>

            <!-- Selected Date Bookings Modal -->
            <Teleport to="body">
                <div
                    v-if="showSelectedDateModal"
                    class="ct-modal-overlay"
                    @click.self="closeSelectedDateModal"
                >
                    <div class="ct-monthly-details-modal">

                        <!-- Modal Header -->
                        <div class="ct-monthly-details-heading">
                            <div>
                                <span class="ct-monthly-details-label">
                                    SELECTED DATE
                                </span>

                                <h3>{{ selectedDateLabel }}</h3>
                            </div>

                            <button
                                type="button"
                                class="ct-close-button"
                                @click="closeSelectedDateModal"
                                aria-label="Close"
                            >
                                &times;
                            </button>
                        </div>

                        <!-- Booking Count -->
                        <div class="ct-monthly-modal-summary">
                            <span class="ct-monthly-booking-count">
                                {{ selectedDateBookings.length }}
                                {{ selectedDateBookings.length === 1 ? 'booking' : 'bookings' }}
                            </span>
                        </div>

                        <!-- Booking List -->
                        <div
                            v-if="selectedDateBookings.length > 0"
                            class="ct-monthly-booking-list"
                        >
                            <button
                                v-for="(booking, index) in selectedDateBookings"
                                :key="booking.timetableId || index"
                                type="button"
                                class="ct-monthly-booking-card"
                                :style="getBookingCardStyle(booking)"
                                @click="openBookingModal(booking)"
                            >
                                <div class="ct-monthly-booking-time">
                                    {{ formatDisplayTime(booking.start) }}
                                    –
                                    {{ formatDisplayTime(booking.end) }}
                                </div>

                                <div class="ct-monthly-booking-code">
                                    {{ booking.courseCode || getBookingTypeLabel(booking.bookingType) }}
                                </div>

                                <div class="ct-monthly-booking-name">
                                    {{ booking.courseName || 'Venue reservation' }}
                                </div>

                                <div class="ct-monthly-booking-info">
                                    Section {{ booking.section || 'N/A' }}
                                    ·
                                    {{ booking.venue || 'Venue unavailable' }}
                                </div>

                                <span class="ct-monthly-booking-view">
                                    View details
                                    <i class="fa fa-chevron-right"></i>
                                </span>
                            </button>
                        </div>

                        <!-- Empty State -->
                        <div v-else class="ct-monthly-empty">
                            <i class="fa fa-calendar-o"></i>
                            <strong>No bookings for this date.</strong>
                            <span>Select another date to view its bookings.</span>
                        </div>

                    </div>
                </div>
            </Teleport>

            <!-- Individual Booking Details Modal -->
            <Teleport to="body">
                <div
                    v-if="selectedBooking"
                    class="ct-modal-overlay"
                    @click.self="closeBookingModal"
                >
                    <div
                        class="ct-search-course-modal"
                        :style="getBookingModalStyle(selectedBooking)"
                    >
                        <button
                            type="button"
                            class="ct-close-button"
                            @click="closeBookingModal"
                            aria-label="Close"
                        >
                            &times;
                        </button>

                        <h2>
                            {{ selectedBooking.courseCode || 'Reserved Booking' }}
                        </h2>

                        <p class="ct-search-modal-course-name">
                            {{ selectedBooking.courseName || 'Booking' }}
                        </p>

                        <div class="ct-search-modal-details">

                            <p>
                                <i class="fa fa-calendar"></i>
                                <span>{{ selectedBooking.dateLabel }}</span>
                            </p>

                            <p>
                                <i class="fa fa-clock-o"></i>
                                <span>
                                    {{ formatDisplayTime(selectedBooking.start) }}
                                    –
                                    {{ formatDisplayTime(selectedBooking.end) }}
                                </span>
                            </p>

                            <p>
                                <i class="fa fa-users"></i>
                                <span>
                                    Section {{ selectedBooking.section || 'N/A' }}
                                </span>
                            </p>

                            <p>
                                <i class="fa fa-map-marker"></i>
                                <span>
                                    {{ selectedBooking.venue || 'Venue unavailable' }}
                                </span>
                            </p>

                            <p v-if="selectedBooking.bookingType">
                                <i class="fa fa-info-circle"></i>
                                <span>{{ getBookingTypeLabel(selectedBooking.bookingType) }}</span>
                            </p>

                        </div>
                    </div>
                </div>
            </Teleport>

            </section>
            </template>

    `
};
