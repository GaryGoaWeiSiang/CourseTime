const ttmsAdminConfigPromise = import("../config.local.js")
    .then(module => module.TTMS_ADMIN_CONFIG)
    .catch(() => null);
const LoginView = {

            data() {
                return {
                    loginId: "",
                    password: "",
                    showPassword: false,

                    sessionId: "",
                    adminSessionId: "",
                    fullname: "",
                    noPekerja: "",
                    userGroup: "",
                    userRole: "",

                    loading: false,
                    errorMessage: "",

                    ajaxurl: window.location.hostname === "localhost" ||
         window.location.hostname === "127.0.0.1"
    ? "http://web.fc.utm.my/ttms/web_man_webservice_json.cgi"
    : "/api/ttms",
                    iconPath: new URL("../resource/timetable_icon.png",import.meta.url).href,

                    // CourseTime admin login credentials
                    ADMIN_ID: "ADMIN",
                    ADMIN_PASSWORD: "ADMIN123",
                };
            },

            methods: {

                async login() {

                    this.errorMessage = "";

                    if (!this.loginId || !this.password) {
                        this.errorMessage =
                            "Please enter your Login ID and Password.";
                        return;
                    }

                    // Check whether the user is attempting admin login.
                    if (this.loginId.toUpperCase() === this.ADMIN_ID) {

                        if (this.password !== this.ADMIN_PASSWORD) {
                            this.errorMessage = "Invalid admin credentials.";
                            return;
                        }

                        await this.loginAsAdmin();
                        return;
                    }

                    this.loading = true;

                    try {

                        // Prepare authentication parameters
                        const params = new URLSearchParams({
                            entity: "authentication",
                            login: this.loginId,
                            password: this.password
                        });

                        // Send request to TTMS
                        const response = await fetch(
                            this.ajaxurl + "?" + params.toString()
                        );

                        if (!response.ok) {
                            throw new Error(
                                "Unable to connect to the TTMS service."
                            );
                        }

                        const jsonInst = await response.json();

                        //console.log("Authentication Response:", jsonInst);

                        // Check authentication result
                        if (!jsonInst || !jsonInst[0]) {
                            this.errorMessage =
                                "Incorrect Login ID or Password.";
                            return;
                        }

                        // Retrieve user information
                        this.fullname = jsonInst[0].full_name;
                        this.userGroup = jsonInst[0].description;
                        this.sessionId = jsonInst[0].session_id;
                        this.noPekerja = jsonInst[0].no_pekerja ?? null;

                        if (this.userGroup === "Pelajar FSKSM") {
                            this.userRole = "student";
                        }
                        else if (this.userGroup === "Pensyarah") {
                            this.userRole = "lecturer";
                        }
                        else {
                            this.userRole = "unknown";
                        }

                        // Store authentication information
                        const authentication = {
                            loginId: this.loginId,
                            sessionId: this.sessionId,
                            adminSessionId: null,
                            fullname: this.fullname,
                            noPekerja: this.noPekerja,
                            userGroup: this.userGroup,
                            userRole: this.userRole
                        };

                        sessionStorage.setItem(
                            "authentication",
                            JSON.stringify(authentication)
                        );

                        this.password = "";

                        alert("Login Successful!");

                        // Redirect to dashboard
                        this.$router.push("/");

                    } catch (error) {

                        console.error("Login Error:", error);

                        this.errorMessage =
                            "An error occurred while logging in. Please try again.";

                    } finally {

                        this.loading = false;

                    }
                },

                async loginAsAdmin() {
                    this.loading = true;
                    this.errorMessage = "";

                    try {

                        // Step 1: Authenticate the designated TTMS account.
                        const ttmsAccount = await this.authenticateTTMSServiceAccount();

                        // Step 2: Obtain its normal TTMS session ID.
                        const normalSessionId = ttmsAccount.session_id;

                        // Step 3: Exchange it for an admin session ID.
                        const adminSessionId =
                            await this.getAdminSessionId(normalSessionId);

                        this.adminSessionId = adminSessionId;

                        // Step 4: Prepare admin authentication information.
                        const authentication = {
                            loginId: "ADMIN",

                            // Retain the original TTMS session ID.
                            sessionId: normalSessionId,

                            // Store the admin session ID separately.
                            adminSessionId: adminSessionId,

                            fullname: "CourseTime Administrator",
                            noPekerja: null,

                            userGroup: "Administrator",
                            userRole: "admin"
                        };

                        // Step 5: Store authentication information.
                        sessionStorage.setItem(
                            "authentication",
                            JSON.stringify(authentication)
                        );

                        this.password = "";

                        alert("Admin login successful!");

                        // Step 6: Redirect to dashboard.
                        this.$router.push("/");

                    } catch (error) {

                        console.error("Admin Login Error:", error);

                        this.errorMessage = error.message ||
                                            "Unable to authenticate admin access. Please try again.";

                    } finally {

                        this.loading = false;

                    }
                },

                async authenticateTTMSServiceAccount() {
                    const config = await ttmsAdminConfigPromise;


                    if (!config || !config.loginId || !config.password) {
                        throw new Error(
                            "TTMS admin service account is not configured."
                        );
                    }

                    const params = new URLSearchParams({
                        entity: "authentication",
                        login: config.loginId,
                        password: config.password
                    });

                    const response = await fetch(
                        this.ajaxurl + "?" + params.toString()
                    );

                    if (!response.ok) {
                        throw new Error(
                            `TTMS authentication failed. HTTP ${response.status}`
                        );
                    }

                    // Read response as text first.
                    const responseText = await response.text();

                    console.log(
                        "TTMS service account response length:",
                        responseText.length
                    );

                    if (!responseText.trim()) {
                        throw new Error(
                            "TTMS service account authentication returned an empty response."
                        );
                    }

                    let data;

                    try {
                        data = JSON.parse(responseText);
                    } catch (error) {
                        console.error("Invalid TTMS authentication JSON.");
                        throw new Error(
                            "TTMS service account returned an invalid JSON response."
                        );
                    }

                    if (!Array.isArray(data) || !data[0] || !data[0].session_id) {
                        throw new Error(
                            "TTMS did not return a valid service account session."
                        );
                    }

                    console.log("Normal TTMS session obtained successfully.");

                    return data[0];
                },

                async getAdminSessionId(normalSessionId) {
                    if (!normalSessionId) {
                        throw new Error("Normal TTMS session ID is missing.");
                    }

                    const params = new URLSearchParams({
                        session_id: normalSessionId
                    });

                    const adminAuthURL = window.location.hostname === "localhost" ||
         window.location.hostname === "127.0.0.1"
    ? "http://web.fc.utm.my/ttms/auth-admin.php" :
    "/api/admin-auth";

                    const response = await fetch(
                       `${adminAuthURL}?${params.toString()}`   
                    );

                    if (!response.ok) {
                        throw new Error(
                            `Admin authentication failed. HTTP ${response.status}`
                        );
                    }

                    // Read response as text first.
                    const responseText = await response.text();

                    console.log(
                        "Admin session response length:",
                        responseText.length
                    );

                    if (!responseText.trim()) {
                        throw new Error(
                            "TTMS admin authentication returned an empty response."
                        );
                    }

                    let data;

                    try {
                        data = JSON.parse(responseText);
                    } catch (error) {
                        console.error("Invalid admin authentication JSON.");
                        throw new Error(
                            "TTMS admin authentication returned invalid JSON."
                        );
                    }

                    if (!Array.isArray(data) || !data[0] || !data[0].session_id) {
                        throw new Error(
                            "TTMS did not return a valid admin session ID."
                        );
                    }

                    console.log("Admin session obtained successfully.");

                    return data[0].session_id;
                },

            },

            mounted() {

                // Check whether the user is already logged in
                const authentication =
                    sessionStorage.getItem("authentication");

                if (authentication) {
                    this.$router.push("/");
                }

            }

        };
LoginView.template = `<main id="loginPage">
<div class="login-container">
<!-- Timetable Icon -->
<div class="calendar-art">
<img alt="Timetable Icon" class="timetable-icon" :src="iconPath"/>
</div>
<!-- Welcome Text -->
<h1 class="welcome-title">
                CourseTime
            </h1>
<!-- Login Form -->
<form @submit.prevent="login" class="login-form">
<div class="input-group">
<input autocomplete="username" id="loginId" placeholder="Login ID" required="" type="showPassword ? 'text' : 'password'" v-model.trim="loginId"/>
</div>
<div class="input-group password-group">
<input autocomplete="current-password" id="password" placeholder="Password" required="" :type="showPassword ? 'text' : 'password'" v-model="password"/>
<button :aria-label="showPassword ? 'Hide password' : 'Show password'" :title="showPassword ? 'Hide password' : 'Show password'" @click="showPassword = !showPassword" class="toggle-password" type="button">
<i :class="showPassword ? 'fa-eye-slash' : 'fa-eye'" class="fa"></i>
</button>
</div>
<!-- Error Message -->
<p class="error-message" v-if="errorMessage">
<i class="fa fa-exclamation-circle"></i>
                    {{ errorMessage }}
                </p>
<!-- Login Button -->
<button :disabled="loading" class="login-button" type="submit">
<span v-if="loading">
<i class="fa fa-spinner fa-spin"></i>
                        Logging in...
                    </span>
<span v-else="">
                        Login
                    </span>
</button>
</form>
</div>
</main>`;
export default LoginView;
