// CourseTime Notification module.
// This Vue mixin contains the notification logic and configuration.
// Dashboard markup and notification appearance remain in index.html/dashboard.css.

const NOTIFICATION_LEAD_MINUTES = 60;
const AUTO_DISMISS_AFTER_MINUTES = 20;

function getClassAutoDismissAt(referenceDate, classStartTime, delayMinutes) {
    if (!(referenceDate instanceof Date) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(classStartTime || "")) {
        return null;
    }

    const [hours, minutes] = classStartTime.split(":").map(Number);
    const classStart = new Date(referenceDate);
    classStart.setHours(hours, minutes, 0, 0);

    // A class starting shortly before midnight may belong to the next day.
    if (classStart.getTime() < referenceDate.getTime() - 60 * 60 * 1000) {
        classStart.setDate(classStart.getDate() + 1);
    }

    return classStart.getTime() + delayMinutes * 60 * 1000;
}

function isAutoDismissDue(notification, now = new Date()) {
    return Number.isFinite(notification?.autoDismissAt) &&
        now.getTime() >= notification.autoDismissAt;
}

export default {
    data() {
        return {
            // Active Dashboard banners and the separate Notification page history.
            notifications: [],
            notificationHistory: [],
            notificationLeadMinutes: NOTIFICATION_LEAD_MINUTES,
            // notificationTestMessage: "",
            notificationTimer: null,
            currentTime: new Date()
        };
    },

    methods: {
                // Start monitoring while the user is logged in and
                // the dashboard remains open.
                startNotificationMonitoring() {

                    if (this.notificationTimer) {
                        clearInterval(this.notificationTimer);
                    }

                    // Check immediately after retrieving the timetable.
                    this.currentTime = new Date();
                    this.checkUpcomingClassNotifications();

                    // Refresh the clock and check again every minute.
                    this.notificationTimer = setInterval(() => {
                        this.currentTime = new Date();
                        this.checkUpcomingClassNotifications();
                    }, 10000);

                    this.handleVisibilityChange = () => {
                        if (!document.hidden) {
                            this.currentTime = new Date();
                            this.checkUpcomingClassNotifications();
                        }
                    };

                },

                // Identify classes starting within the reminder window.
                // Optional overrides are used only by the temporary test button.
                checkUpcomingClassNotifications(options = {}) {

                    const now = options.now instanceof Date
                        ? options.now
                        : new Date();

                    const coursesToCheck = Array.isArray(options.courses)
                        ? options.courses
                        : this.todaySchedule;

                    this.currentTime = now;

                    // Remove notifications 20 minutes after their class starts.
                    this.autoDismissExpiredNotifications(now);

                    if (!Array.isArray(coursesToCheck) ||
                        coursesToCheck.length === 0) {
                        return;
                    }

                    const today = [
                        "Sunday", "Monday", "Tuesday", "Wednesday",
                        "Thursday", "Friday", "Saturday"
                    ][now.getDay()];

                    const currentMinutes =
                        now.getHours() * 60 + now.getMinutes();

                    // todaySchedule combines consecutive TTMS hourly slots
                    // belonging to the same class.
                    coursesToCheck.forEach(course => {

                        // Do not notify if required timetable data is missing.
                        const hasCompleteInformation =
                            course.courseCode &&
                            course.courseName &&
                            course.day &&
                            course.start &&
                            course.end &&
                            course.venue;

                        if (!hasCompleteInformation || course.day !== today) {
                            return;
                        }

                        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(course.start)) {
                            return;
                        }

                        const minutesUntilClass =
                            this.timeToMinutes(course.start) - currentMinutes;

                        // The reminder window is configured as 60 minutes.
                        if (
                            minutesUntilClass < -AUTO_DISMISS_AFTER_MINUTES ||
                            minutesUntilClass > this.notificationLeadMinutes
                        ) {
                            return;
                        }

                        this.createClassNotification(course, now);

                    });

                },

                // Test the complete notification-checking flow without changing
                // the real TTMS timetable or relying on the actual current class time.
                // testNotificationModule() {

                //     const simulatedNow = new Date();
                //     const simulatedStart = new Date(
                //         simulatedNow.getTime() + 10 * 60 * 1000
                //     );
                //     const simulatedEnd = new Date(
                //         simulatedStart.getTime() + 60 * 60 * 1000
                //     );
                //     const formatTimeForTest = date =>
                //         `${String(date.getHours()).padStart(2, "0")}:` +
                //         `${String(date.getMinutes()).padStart(2, "0")}`;

                //     const simulatedClass = {
                //         timetableId: "TEST_NOTIFICATION",
                //         courseCode: "TEST001",
                //         courseName: "Notification Test Class",
                //         day: [
                //             "Sunday", "Monday", "Tuesday", "Wednesday",
                //             "Thursday", "Friday", "Saturday"
                //         ][simulatedStart.getDay()],
                //         start: formatTimeForTest(simulatedStart),
                //         end: formatTimeForTest(simulatedEnd),
                //         venue: "N28, BK 3",
                //         section: "TEST"
                //     };

                //     const notificationId = [
                //         this.loginId || "unknown-user",
                //         simulatedNow.getFullYear(),
                //         String(simulatedNow.getMonth() + 1).padStart(2, "0"),
                //         String(simulatedNow.getDate()).padStart(2, "0"),
                //         simulatedClass.courseCode,
                //         simulatedClass.section,
                //         simulatedClass.start
                //     ].join("_");

                //     const userKey = this.loginId || "unknown-user";
                //     const sentKey = `courseTimeSentNotifications_${userKey}`;

                //     let sentIds = [];
                //     try {
                //         sentIds = JSON.parse(sessionStorage.getItem(sentKey) || "[]");
                //         if (!Array.isArray(sentIds)) sentIds = [];
                //     } catch (error) {
                //         sentIds = [];
                //     }

                //     if (sentIds.includes(notificationId)) {
                //         this.notificationTestMessage =
                //             "Test already sent. Select Reset Test before running it again.";
                //         return;
                //     }

                //     const beforeCount = this.notifications.length;

                //     // The simulated class starts 10 minutes from now.
                //     // This passes through the same 60-minute detection and duplicate checks.
                //     this.checkUpcomingClassNotifications({
                //         now: simulatedNow,
                //         courses: [simulatedClass]
                //     });

                //     if (this.notifications.length > beforeCount) {
                //         this.notificationTestMessage =
                //             "Success: a test class starting in 10 minutes was detected and displayed.";
                //     } else {
                //         this.notificationTestMessage =
                //             "No test notification was created. Check the browser console for errors.";
                //     }

                //     // Restore the real clock shown by the dashboard.
                //     this.currentTime = new Date();

                // },

                // Remove only the TEST001 notification and its sent marker.
                // Real course notifications and their records are preserved.
                // resetNotificationTest() {

                //     const userKey = this.loginId || "unknown-user";
                //     const sentKey = `courseTimeSentNotifications_${userKey}`;
                //     const notificationListKey =
                //         `courseTimeNotifications_${userKey}`;

                //     let sentIds = [];
                //     let savedNotifications = [];

                //     try {
                //         sentIds = JSON.parse(sessionStorage.getItem(sentKey) || "[]");
                //         savedNotifications = JSON.parse(
                //             sessionStorage.getItem(notificationListKey) || "[]"
                //         );
                //     } catch (error) {
                //         sentIds = [];
                //         savedNotifications = [];
                //     }

                //     if (!Array.isArray(sentIds)) sentIds = [];
                //     if (!Array.isArray(savedNotifications)) savedNotifications = [];

                //     const wasPresent =
                //         this.notifications.some(item => item.courseCode === "TEST001") ||
                //         savedNotifications.some(item => item.courseCode === "TEST001") ||
                //         sentIds.some(id => id.includes("_TEST001_"));

                //     this.notifications = this.notifications.filter(
                //         item => item.courseCode !== "TEST001"
                //     );

                //     savedNotifications = savedNotifications.filter(
                //         item => item.courseCode !== "TEST001"
                //     );

                //     sentIds = sentIds.filter(
                //         id => !id.includes("_TEST001_")
                //     );

                //     sessionStorage.setItem(sentKey, JSON.stringify(sentIds));
                //     sessionStorage.setItem(
                //         notificationListKey,
                //         JSON.stringify(savedNotifications)
                //     );

                //     this.notificationTestMessage = wasPresent
                //         ? "Test notification and duplicate-prevention record cleared. You can test again."
                //         : "No test notification was found. You can run the test now.";

                // },

                // Display one notification per user, class and date.
                createClassNotification(course, now) {

                    const dateKey = [
                        now.getFullYear(),
                        String(now.getMonth() + 1).padStart(2, "0"),
                        String(now.getDate()).padStart(2, "0")
                    ].join("-");

                    const userKey = this.loginId || "unknown-user";
                    const notificationId = [
                        userKey,
                        dateKey,
                        course.courseCode,
                        course.section || "",
                        course.start
                    ].join("_");

                    const sentKey =
                        `courseTimeSentNotifications_${userKey}`;

                    const notificationListKey =
                        `courseTimeNotifications_${userKey}`;

                    let sentIds = [];
                    let savedNotifications = [];

                    try {
                        sentIds = JSON.parse(
                            sessionStorage.getItem(sentKey) || "[]"
                        );
                        savedNotifications = JSON.parse(
                            sessionStorage.getItem(notificationListKey) || "[]"
                        );

                        if (!Array.isArray(sentIds)) sentIds = [];
                        if (!Array.isArray(savedNotifications)) {
                            savedNotifications = [];
                        }
                    } catch (error) {
                        console.error("Unable to read notification data:", error);
                    }

                    // Prevent duplicate notifications after repeated checks
                    // or a dashboard refresh in the same login session.
                    if (sentIds.includes(notificationId)) {
                        return;
                    }

                    const notification = {
                        id: notificationId,
                        title: "Upcoming Class Reminder",
                        category: "Upcoming Classes",
                        message: `Your class in ${course.courseName} is starting soon.`,
                        courseCode: course.courseCode,
                        courseName: course.courseName,
                        classTime:
                            `${this.formatDisplayTime(course.start)} - ` +
                            `${this.formatDisplayTime(course.end)}`,
                        venue: course.venue,
                        createdAt: now.toISOString(),
                        classDate: dateKey,
                        isRead: false,
                        autoDismissAt: getClassAutoDismissAt(
                            now,
                            course.start,
                            AUTO_DISMISS_AFTER_MINUTES
                        )
                    };

                    // Keep the existing Dashboard banner behaviour.
                    this.notifications.unshift(notification);
                    savedNotifications.unshift(notification);
                    sentIds.push(notificationId);

                    // Also save a separate history record for the Notification page.
                    const historyKey =
                        `courseTimeNotificationHistory_${userKey}`;
                    let history = [];
                    try {
                        history = JSON.parse(
                            sessionStorage.getItem(historyKey) || "[]"
                        );
                        if (!Array.isArray(history)) history = [];
                    } catch (error) {
                        history = [];
                    }

                    if (!history.some(item => item.id === notificationId)) {
                        history.unshift(notification);
                    }

                    sessionStorage.setItem(sentKey, JSON.stringify(sentIds));
                    sessionStorage.setItem(
                        notificationListKey,
                        JSON.stringify(savedNotifications)
                    );
                    sessionStorage.setItem(historyKey, JSON.stringify(history));
                    this.notificationHistory = history;
                    window.dispatchEvent(new Event("coursetime-notifications-updated"));

                },

                // Automatically dismiss notifications 20 minutes after class start.
                autoDismissExpiredNotifications(now = new Date()) {

                    const expiredIds = this.notifications
                        .filter(notification => isAutoDismissDue(notification, now))
                        .map(notification => notification.id);

                    if (expiredIds.length === 0) return;

                    this.notifications = this.notifications.filter(
                        notification => !expiredIds.includes(notification.id)
                    );

                    const userKey = this.loginId || "unknown-user";
                    sessionStorage.setItem(
                        `courseTimeNotifications_${userKey}`,
                        JSON.stringify(this.notifications)
                    );

                },

                dismissNotification(notificationId) {

                    this.notifications = this.notifications.filter(
                        notification => notification.id !== notificationId
                    );

                    const userKey = this.loginId || "unknown-user";

                    sessionStorage.setItem(
                        `courseTimeNotifications_${userKey}`,
                        JSON.stringify(this.notifications)
                    );

                },

                // Load the notification history used by notification.html.
                // History is separate from Dashboard banners, so dismissing a banner
                // does not remove its record from the Notification page.
                restoreNotificationHistory() {

                    const userKey = this.loginId || "unknown-user";
                    const historyKey =
                        `courseTimeNotificationHistory_${userKey}`;

                    try {
                        const savedHistory = JSON.parse(
                            sessionStorage.getItem(historyKey) || "[]"
                        );
                        const savedDashboardNotifications = JSON.parse(
                            sessionStorage.getItem(
                                `courseTimeNotifications_${userKey}`
                            ) || "[]"
                        );

                        const history = Array.isArray(savedHistory)
                            ? savedHistory
                            : [];
                        const oldDashboardRecords = Array.isArray(savedDashboardNotifications)
                            ? savedDashboardNotifications
                            : [];

                        // Migrate notifications created by the previous version
                        // so they also appear in the new Notification page.
                        oldDashboardRecords.forEach(item => {
                            if (!history.some(existing => existing.id === item.id)) {
                                history.push({
                                    ...item,
                                    category: item.category || "Upcoming Classes",
                                    message: item.message ||
                                        `Your class in ${item.courseName || 'your course'} is starting soon.`,
                                    isRead: item.isRead === true
                                });
                            }
                        });

                        this.notificationHistory = history.sort((a, b) =>
                            new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
                        );

                        sessionStorage.setItem(
                            historyKey,
                            JSON.stringify(this.notificationHistory)
                        );
                    } catch (error) {
                        console.error("Unable to restore notification history:", error);
                        this.notificationHistory = [];
                    }

                },

                // Mark one history item as read.
                markNotificationAsRead(notificationId) {

                    this.notificationHistory = this.notificationHistory.map(item =>
                        item.id === notificationId
                            ? { ...item, isRead: true }
                            : item
                    );

                    const userKey = this.loginId || "unknown-user";
                    sessionStorage.setItem(
                        `courseTimeNotificationHistory_${userKey}`,
                        JSON.stringify(this.notificationHistory)
                    );
                    window.dispatchEvent(new Event("coursetime-notifications-updated"));

                },

                // Mark all history items as read when the Notification page is opened.
                markAllNotificationsAsRead() {

                    this.notificationHistory = this.notificationHistory.map(item => ({
                        ...item,
                        isRead: true
                    }));

                    const userKey = this.loginId || "unknown-user";
                    sessionStorage.setItem(
                        `courseTimeNotificationHistory_${userKey}`,
                        JSON.stringify(this.notificationHistory)
                    );
                    window.dispatchEvent(new Event("coursetime-notifications-updated"));

                },

                formatNotificationDate(dateValue) {
                    if (!dateValue) return "";
                    const date = new Date(dateValue);
                    if (Number.isNaN(date.getTime())) return "";
                    return date.toLocaleString("en-MY", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "numeric",
                        minute: "2-digit"
                    });
                },

                restoreNotifications() {

                    const userKey = this.loginId || "unknown-user";

                    try {
                        const saved = JSON.parse(
                            sessionStorage.getItem(
                                `courseTimeNotifications_${userKey}`
                            ) || "[]"
                        );

                        this.notifications = Array.isArray(saved)
                            ? saved.filter(item => !isAutoDismissDue(item, new Date()))
                            : [];

                        sessionStorage.setItem(
                            `courseTimeNotifications_${userKey}`,
                            JSON.stringify(this.notifications)
                        );
                    } catch (error) {
                        this.notifications = [];
                    }

                },
    }
};
