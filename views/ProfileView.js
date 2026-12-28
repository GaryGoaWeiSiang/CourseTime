
const ProfileView = {

            data() {
                return {
                    loginId: "",
                    fullname: "",
                    userGroup: "",
                    sessionId: "",
                    noPekerja: null,
                    userRole: "",
                };
            },

            components: {},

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
            },

            mounted() {
                this.initialisePage();
            }

        };
ProfileView.template = `<main class="w3-container">
<h2>My Profile</h2>
<p class="w3-text-grey">View your account information.</p>
<div class="w3-card w3-white profile-card">
<!-- Profile Header -->
<div class="profile-header">
<i class="fa fa-user-circle profile-icon"></i>
<h3>{{ fullname }}</h3>
<span class="role-badge">
                    {{ userGroup }}
                </span>
</div>
<!-- Profile Details -->
<div class="profile-details">
<div class="profile-row">
<div class="profile-label">Full Name</div>
<div class="profile-value">{{ fullname || "Not available" }}</div>
</div>
<!-- Student Information -->
<div v-if="userRole === 'student'">
<div class="profile-row">
<div class="profile-label">Matric Number</div>
<div class="profile-value">
                            {{ loginId || "Not available" }}
                        </div>
</div>
<div class="profile-row">
<div class="profile-label">Account Type</div>
<div class="profile-value">Student</div>
</div>
</div>
<!-- Lecturer Information -->
<div v-else-if="userRole === 'lecturer'">
<div class="profile-row">
<div class="profile-label">Staff Number</div>
<div class="profile-value">
                            {{ noPekerja || "Not available" }}
                        </div>
</div>
<div class="profile-row">
<div class="profile-label">Account Type</div>
<div class="profile-value">Lecturer</div>
</div>
</div>
<div class="profile-row">
<div class="profile-label">User Group</div>
<div class="profile-value">{{ userGroup || "Not available" }}</div>
</div>
</div>
</div>
</main>`;
export default ProfileView;
