
export default {
    template: `
        <footer class="ct-footer">

            <div class="ct-footer-main">

                <!-- Application Branding -->
                <div class="ct-footer-brand">
                    <div class="ct-footer-logo">
                        <img :src="iconPath" alt="CourseTime Logo">
                    </div>

                    <div>
                        <h3>CourseTime</h3>
                        <p>Your faculty timetable, made easier.</p>
                    </div>
                </div>

                <!-- Footer Information -->
                <div class="ct-footer-info">

                    <div class="ct-footer-section">
                        <h4>Quick Links</h4>
                        <router-link to="/">Dashboard</router-link>
                        <router-link to="/timetable">Timetable</router-link>
                        <router-link to="/venues">Venue Timetable</router-link>
                        <router-link to="/analytics">Analytics</router-link>
                    </div>

                    <div class="ct-footer-section">
                        <h4>About</h4>
                        <p>Faculty timetable viewer</p>
                        <p>Timetable data provided by TTMS.</p>
                    </div>

                </div>
            </div>

            <!-- Copyright -->
            <div class="ct-footer-bottom">
                <p>
                    &copy; {{ currentYear }} CourseTime.
                    All rights reserved.
                </p>

                <p>Designed for a better timetable experience.</p>
            </div>

        </footer>
    `,

    data() {
        return {
            currentYear: new Date().getFullYear(), iconPath: new URL("../resource/timetable_icon.png",import.meta.url).href
        };
    }
};
