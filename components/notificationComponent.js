
import NotificationMixin from "./notification.js";

export default {
    name: "NotificationComponent",

    // Reuse the existing notification functions.
    mixins: [NotificationMixin],

    data() {
        return {
            loginId: ""
        };
    },

    mounted() {
        const authentication = sessionStorage.getItem("authentication");

        if (!authentication) {
            this.$router.push("/login");
            return;
        }

        try {
            const userData = JSON.parse(authentication);

            this.loginId = userData.loginId || "unknown-user";

            // Load notification records for the current user.
            this.restoreNotificationHistory();

            // Mark existing notifications as read when this page opens.
            this.markAllNotificationsAsRead();

        } catch (error) {
            console.error("Unable to load notification page:", error);
            this.$router.push("/login");
        }
    },

    template: `
        <main class="notification-page-container">

            <div class="notification-page-heading">
                <div>
                    <h1>
                        Notifications
                        <i class="fa fa-bell-o" aria-hidden="true"></i>
                    </h1>

                    <p>
                        Stay updated with your classes and timetable.
                    </p>
                </div>

                <span class="notification-total">
                    {{ notificationHistory.length }}
                </span>
            </div>

            <section
                class="notification-history-panel"
                aria-label="Notification history"
            >

                <!-- Empty state -->
                <div
                    v-if="notificationHistory.length === 0"
                    class="notification-empty-state"
                >
                    <i class="fa fa-bell-slash-o"></i>

                    <h2>No notifications yet</h2>

                    <p>
                        Your class reminders will appear here
                        when they are generated.
                    </p>
                </div>

                <!-- Notification history -->
                <article
                    v-for="notification in notificationHistory"
                    :key="notification.id"
                    class="notification-history-card"
                    :class="{ 'is-unread': !notification.isRead }"
                    @click="markNotificationAsRead(notification.id)"
                >

                    <div class="notification-history-icon">
                        <i class="fa fa-bell"></i>
                    </div>

                    <div class="notification-history-content">

                        <div class="notification-history-topline">

                            <span class="notification-category">
                                {{ notification.category || 'Upcoming Classes' }}
                            </span>

                            <time class="notification-created-at">
                                {{ formatNotificationDate(notification.createdAt) }}
                            </time>

                        </div>

                        <h2>{{ notification.courseName }}</h2>

                        <p class="notification-history-message">
                            {{ notification.message || 'Your upcoming class reminder.' }}
                        </p>

                        <div class="notification-history-details">

                            <span>
                                <i class="fa fa-clock-o"></i>
                                {{ notification.classTime }}
                            </span>

                            <span>
                                <i class="fa fa-map-marker"></i>
                                {{ notification.venue }}
                            </span>

                            <span v-if="notification.courseCode">
                                <i class="fa fa-book"></i>
                                {{ notification.courseCode }}
                            </span>

                        </div>

                    </div>

                    <span
                        v-if="!notification.isRead"
                        class="notification-unread-dot"
                        aria-label="Unread"
                    ></span>

                </article>

            </section>

        </main>
    `
};
