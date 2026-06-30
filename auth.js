/**
 * EVNTR Auth & Communication System (Brutalist Edition)
 * Manages OAuth/JWT mockup, role restrictions, and postMessage links with parent index.html.
 */

const EVNTR_AUTH = {
    // Default config
    storageKeyRole: 'evntr_user_role',
    storageKeyName: 'evntr_user_name',
    storageKeyEmail: 'evntr_user_email',
    storageKeyToken: 'evntr_user_token',

    // Initialize session state if empty
    init() {
        if (!localStorage.getItem(this.storageKeyRole)) {
            localStorage.setItem(this.storageKeyRole, 'guest');
            localStorage.setItem(this.storageKeyName, 'Anonymous');
            localStorage.setItem(this.storageKeyEmail, 'guest@evntr.io');
            localStorage.setItem(this.storageKeyToken, '');
        }
        
        // Listen for storage events (sync roles across tabs/iframes instantly)
        window.addEventListener('storage', (e) => {
            if (e.key === this.storageKeyRole || e.key === this.storageKeyToken) {
                this.checkCurrentPageAccess();
            }
        });

        // Listen for postMessage updates from parent hub
        window.addEventListener('message', (e) => {
            if (e.data && e.data.type === 'SYNC_ROLE') {
                localStorage.setItem(this.storageKeyRole, e.data.role);
                localStorage.setItem(this.storageKeyName, e.data.name || 'Jane Doe');
                localStorage.setItem(this.storageKeyEmail, e.data.email || 'jane@example.com');
                localStorage.setItem(this.storageKeyToken, e.data.token || '');
                this.checkCurrentPageAccess();
            }
        });
    },

    getRole() {
        return localStorage.getItem(this.storageKeyRole) || 'guest';
    },

    getUser() {
        return {
            role: this.getRole(),
            name: localStorage.getItem(this.storageKeyName) || 'Anonymous',
            email: localStorage.getItem(this.storageKeyEmail) || 'guest@evntr.io',
            token: localStorage.getItem(this.storageKeyToken) || ''
        };
    },

    setSession(role, name, email) {
        localStorage.setItem(this.storageKeyRole, role);
        localStorage.setItem(this.storageKeyName, name);
        localStorage.setItem(this.storageKeyEmail, email);
        
        // Generate JWT token if not guest
        if (role !== 'guest') {
            const token = this.generateMockJWT(role, name, email);
            localStorage.setItem(this.storageKeyToken, token);
        } else {
            localStorage.setItem(this.storageKeyToken, '');
        }

        // Notify parent
        this.notifyParent('ROLE_CHANGED', { role, name, email, token: localStorage.getItem(this.storageKeyToken) });
        this.checkCurrentPageAccess();
    },

    generateMockJWT(role, name, email) {
        const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
        const payload = btoa(JSON.stringify({
            iss: "evntr-auth-service",
            sub: email,
            name: name,
            role: role,
            iat: Math.floor(Date.now() / 1000),
            exp: Math.floor(Date.now() / 1000) + 3600
        }));
        const signature = btoa("mock_stripe_firebase_sendgrid_oauth_secret_key");
        return `${header}.${payload}.${signature}`;
    },

    // Check if the current page is allowed for active role
    checkAccess(allowedRoles = []) {
        const currentRole = this.getRole();
        if (allowedRoles.length > 0 && !allowedRoles.includes(currentRole)) {
            this.showAccessDeniedScreen(allowedRoles);
            return false;
        }
        return true;
    },

    // Notify parent console (FCM Logs, SendGrid Mail log)
    notifyParent(type, payload) {
        window.parent.postMessage({ type, payload }, '*');
    },

    // Helper to log Firebase push notification
    sendNotification(message, level = 'INFO') {
        this.notifyParent('SEND_NOTIFICATION', {
            message,
            level,
            timestamp: new Date().toLocaleTimeString()
        });
    },

    // Helper to log SendGrid email
    sendEmail(to, subject, body, htmlTemplate) {
        this.notifyParent('SEND_EMAIL', {
            to,
            subject,
            body,
            html: htmlTemplate,
            timestamp: new Date().toLocaleTimeString()
        });
    },

    // Display Access Denied overlay in Brutalist styling
    showAccessDeniedScreen(allowedRoles) {
        // Check if cover already exists
        if (document.getElementById('evntr-access-denied-overlay')) return;

        const overlay = document.createElement('div');
        overlay.id = 'evntr-access-denied-overlay';
        overlay.style.cssText = `
            position: fixed;
            inset: 0;
            background-color: #000000;
            color: #ffffff;
            z-index: 99999;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 24px;
            font-family: 'Space Grotesk', sans-serif;
            text-align: center;
        `;

        const required = allowedRoles.map(r => r.toUpperCase()).join(' or ');
        const current = this.getRole().toUpperCase();

        overlay.innerHTML = `
            <div style="border: 2px solid #ffffff; padding: 48px; background-color: #111111; max-width: 600px; width: 100%; border-radius: 0px; box-shadow: 10px 10px 0px #ffffff;">
                <span class="material-symbols-outlined" style="font-size: 80px; color: #ffb4ab; margin-bottom: 24px;">lock</span>
                <h1 style="font-size: 32px; font-weight: 900; letter-spacing: 0.05em; margin-bottom: 16px; font-family: 'Space Grotesk';">RESTRICTED ACCESS</h1>
                <p style="font-family: 'Inter'; font-size: 16px; color: #c4c7c8; margin-bottom: 32px;">
                    This section requires <strong style="color: #ffffff;">${required}</strong> permissions.<br/>
                    Your current role is <strong style="color: #ffffff;">${current}</strong>.
                </p>
                <div style="display: flex; flex-direction: column; gap: 16px;">
                    <button id="switch-role-overlay-btn"
                            style="background-color: #ffffff; color: #000000; border: 1px solid #ffffff; padding: 16px; font-family: 'JetBrains Mono'; font-weight: bold; cursor: pointer; text-transform: uppercase;">
                        Request Authorization
                    </button>
                    <button onclick="window.location.href='../evntr_home/code.html'" 
                            style="background-color: transparent; color: #ffffff; border: 1px solid #ffffff; padding: 16px; font-family: 'JetBrains Mono'; cursor: pointer; text-transform: uppercase;">
                        Back to Home
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);
        // Prevent interaction
        document.body.style.overflow = 'hidden';

        // Add handler for Request Auth button
        document.getElementById('switch-role-overlay-btn').addEventListener('click', () => {
            // Trigger login simulation modal in this page
            this.showLoginModal();
        });
    },

    // Show simulated Login / Auth Modal inside the current subpage
    showLoginModal() {
        if (document.getElementById('evntr-login-modal')) return;

        const modal = document.createElement('div');
        modal.id = 'evntr-login-modal';
        modal.style.cssText = `
            position: fixed;
            inset: 0;
            background-color: rgba(0, 0, 0, 0.9);
            z-index: 100000;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
            font-family: 'Space Grotesk', sans-serif;
        `;

        modal.innerHTML = `
            <div style="border: 2px solid #ffffff; padding: 32px; background-color: #111111; max-width: 450px; width: 100%; box-shadow: 10px 10px 0px #ffffff; color: #ffffff;">
                <div style="display: flex; justify-content: space-between; align-items: center; border-b: 1px solid #ffffff; padding-bottom: 12px; margin-bottom: 24px;">
                    <span style="font-family: 'Space Grotesk'; font-weight: 900; letter-spacing: 0.05em; font-size: 20px;">CONNECT TO EVNTR</span>
                    <button id="close-login-btn" style="background: none; border: none; color: #ffffff; font-size: 24px; cursor: pointer; font-family: 'JetBrains Mono';">&times;</button>
                </div>
                <p style="font-family: 'Inter'; font-size: 14px; color: #c4c7c8; margin-bottom: 24px;">
                    Authentication is secure and role-based. Select your target persona.
                </p>
                <div style="display: flex; flex-direction: column; gap: 12px; font-family: 'JetBrains Mono';">
                    <button id="login-attendee-btn" style="background-color: #ffffff; color: #000000; padding: 12px; border: 1px solid #ffffff; cursor: pointer; text-align: left; font-weight: bold;">
                        [1] SIGN IN AS ATTENDEE (Jane Doe)
                    </button>
                    <button id="login-organizer-btn" style="background-color: transparent; color: #ffffff; padding: 12px; border: 1px solid #ffffff; cursor: pointer; text-align: left;">
                        [2] SIGN IN AS ORGANIZER (Admin)
                    </button>
                </div>
                <div style="margin-top: 24px; font-size: 10px; font-family: 'JetBrains Mono'; color: #8e9192; border-t: 1px solid #333; padding-top: 12px; text-align: center;">
                    OAuth 2.0 // JWT Token Signed Securely
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        document.getElementById('close-login-btn').onclick = () => {
            modal.remove();
        };

        document.getElementById('login-attendee-btn').onclick = () => {
            this.setSession('attendee', 'Jane Doe', 'jane.doe@example.com');
            modal.remove();
            window.location.reload();
        };

        document.getElementById('login-organizer-btn').onclick = () => {
            this.setSession('organizer', 'Alex Mercer', 'alex.mercer@evntr.io');
            modal.remove();
            window.location.reload();
        };
    },

    // Run automatically to restrict pages
    checkCurrentPageAccess() {
        const path = window.location.pathname;
        const overlay = document.getElementById('evntr-access-denied-overlay');
        if (overlay) {
            overlay.remove();
            document.body.style.overflow = '';
        }

        // Restrict based on path
        if (path.includes('create_new_event') || path.includes('dashboard_overview')) {
            this.checkAccess(['organizer']);
        } else if (path.includes('checkout') || path.includes('my_profile_tickets') || path.includes('your_ticket')) {
            this.checkAccess(['attendee', 'organizer']);
        }
    }
};

// Initialize
EVNTR_AUTH.init();
// Auto run check
document.addEventListener('DOMContentLoaded', () => {
    EVNTR_AUTH.checkCurrentPageAccess();
});
