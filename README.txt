CourseTime SPA conversion

Run from a local web server (for example VS Code Live Server). Do not open index.html with file://.

This version uses Vue 3 ES modules and Vue Router 4 from unpkg. All application views are routed from one index.html.

Routes:
/login, /, /profile, /courses, /timetable, /analytics, /venues, /notifications

Important review notes:
- Check TTMS cross-origin/network access in the browser.
- Vue Router history mode needs the web server to fall back unknown routes to index.html.
- This is a structural conversion of the supplied files; test every role-specific workflow and API request before submission.
- Existing TTMS service logic is retained in the extracted view options where present.
- NotificationComponent and mixin are retained.
- For production, pin dependency versions and configure a proper server fallback.


Before relying on this as the final submission, verify:
1. Login as a student and a lecturer.
2. Dashboard loads the correct timetable for each role.
3. Course list, timetable, venue calendar, analytics and notification history work.
4. In-course links and sidebar navigation do not reload the document.
5. Browser refresh on /timetable and /courses returns index.html (server rewrite/fallback required).
6. Notification timer is cleaned up when leaving the dashboard and restarted when returning.
