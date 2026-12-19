
const API_BASE_URL = "http://127.0.0.1:5000/api";

document.addEventListener("DOMContentLoaded", () => {
    const loginSection = document.getElementById("loginSection");
    const accountSection = document.getElementById("accountSection");

    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");

    const loginBtn = document.getElementById("loginBtn");
    const logoutBtn = document.getElementById("logoutBtn");
    const loginStatus = document.getElementById("loginStatus");
    const monitoringSection = document.getElementById("monitoringSection");
    const monitoringConsent = document.getElementById("monitoringConsent");
    const monitoringToggle = document.getElementById("monitoringToggle");
    const monitoringStatus = document.getElementById("monitoringStatus");
    const monitoringBadge = document.getElementById("monitoringBadge");
    const monitoringHeader = document.querySelector(".status");

    const messageInput = document.getElementById("message");
    const charCount = document.getElementById("charCount");

    const analyzeBtn = document.getElementById("analyzeBtn");
    const btnText = document.getElementById("btnText");

    const analysisStatus = document.getElementById("analysisStatus");
    const resultSection = document.getElementById("result");

    // Character counter
    messageInput.addEventListener("input", () => {
        charCount.textContent = messageInput.value.length;
    });

    refreshStatus();

    monitoringConsent.addEventListener("change", async () => {
        monitoringStatus.textContent = "Updating privacy preference...";
        try {
            const response = await sendRuntimeMessage({
                action: "SET_MONITORING_CONSENT",
                consented: monitoringConsent.checked
            });

            if (!response?.success) {
                monitoringStatus.textContent =
                    response?.error ||
                    "Unable to update the monitoring preference.";
            }
        } catch (error) {
            monitoringStatus.textContent =
                error.message || "Unable to update the monitoring preference.";
        } finally {
            await refreshStatus();
        }
    });

    monitoringToggle.addEventListener("click", async () => {
        monitoringToggle.disabled = true;
        monitoringStatus.textContent = "Updating monitoring...";

        try {
            const response = await sendRuntimeMessage({
                action: "SET_MONITORING",
                enabled: monitoringToggle.dataset.enabled !== "true"
            });

            if (!response?.success) {
                monitoringStatus.textContent =
                    response?.error || "Unable to update monitoring.";
            }
        } catch (error) {
            monitoringStatus.textContent =
                error.message || "Unable to update monitoring.";
        } finally {
            await refreshStatus();
        }
    });

    // LOGIN
    loginBtn.addEventListener("click", async () => {
        const identifier = usernameInput.value.trim();
        const password = passwordInput.value;

        if (!identifier || !password) {
            loginStatus.textContent = "Enter username and password.";
            return;
        }

        loginBtn.disabled = true;
        loginStatus.textContent = "Connecting to BullyNet...";

        try {
            const response = await fetch(
                `${API_BASE_URL}/auth/login`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        identifier,
                        password
                    })
                }
            );

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    data.details ||
                    data.error ||
                    data.msg ||
                    "Login failed. Check your credentials."
                );
            }

            if (!data.access_token) {
                throw new Error("Login token was not returned.");
            }

            await chrome.storage.local.set({
                bullynet_token: data.access_token,
                bullynet_user: data.user || {}
            });

            passwordInput.value = "";
            loginStatus.textContent = "Login successful!";

            showLoggedIn(data.user);
            await refreshStatus();

        } catch (error) {
            loginStatus.textContent = error.message;
        } finally {
            loginBtn.disabled = false;
        }
    });

    // LOGOUT
    logoutBtn.addEventListener("click", async () => {
        try {
            await sendRuntimeMessage({
                action: "SET_MONITORING",
                enabled: false
            });
        } catch (error) {
            console.warn("Unable to pause monitoring before logout:", error.message);
        }
        await chrome.storage.local.set({ monitoring_enabled: false });
        await chrome.storage.local.remove([
            "bullynet_token",
            "bullynet_user"
        ]);

        messageInput.value = "";
        charCount.textContent = "0";

        resultSection.classList.add("hidden");

        showLoggedOut();
        await refreshStatus();
    });

    // ANALYZE MESSAGE
    analyzeBtn.addEventListener("click", async () => {
        const message = messageInput.value.trim();

        if (!message) {
            analysisStatus.textContent = "Please enter a message.";
            return;
        }

        const stored = await chrome.storage.local.get([
            "bullynet_token"
        ]);

        if (!stored.bullynet_token) {
            analysisStatus.textContent = "Please login first.";
            return;
        }

        analyzeBtn.disabled = true;
        btnText.textContent = "Analyzing...";

        analysisStatus.textContent =
            "AI is analyzing your message...";

        resultSection.classList.add("hidden");

        try {
            const response = await fetch(
                `${API_BASE_URL}/analyzer/analyze`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${stored.bullynet_token}`
                    },
                    body: JSON.stringify({
                        message: message
                    })
                }
            );

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    data.details ||
                    data.error ||
                    data.msg ||
                    `Analysis failed (${response.status})`
                );
            }

            if (!data.result) {
                throw new Error("Analysis result was not returned.");
            }

            displayResult(data.result);

            analysisStatus.textContent = "Analysis completed.";

        } catch (error) {
            console.error("Analysis Error:", error);
            analysisStatus.textContent = error.message;

        } finally {
            analyzeBtn.disabled = false;
            btnText.textContent = "Analyze Message";
        }
    });

    // SHOW LOGGED-IN ACCOUNT
    function showLoggedIn(user) {
        loginSection.classList.add("hidden");
        accountSection.classList.remove("hidden");

        document.getElementById("userName").textContent =
            user?.full_name ||
            user?.username ||
            user?.name ||
            "BullyNet User";
    }

    // SHOW LOGGED-OUT ACCOUNT
    function showLoggedOut() {
        loginSection.classList.remove("hidden");
        accountSection.classList.add("hidden");

        loginStatus.textContent = "";
        analysisStatus.textContent = "";
    }

    // DISPLAY AI ANALYSIS RESULT
    function displayResult(result) {
        resultSection.classList.remove("hidden");

        const category =
            result.detection_category ??
            result.detectionCategory ??
            result.category ??
            result.label;

        const riskLevel =
            result.risk_level ??
            result.riskLevel;

        const riskScore =
            result.risk_score ??
            result.riskScore;

        const confidenceScore =
            result.confidence_score ??
            result.confidenceScore ??
            result.confidence;

        const explanation =
            result.explanation ??
            result.ai_explanation ??
            result.aiExplanation;

        document.getElementById("detectionCategory").textContent =
            category ?? "Not available";

        document.getElementById("riskLevel").textContent =
            riskLevel ?? "Not available";

        document.getElementById("riskScore").textContent =
            riskScore != null ? riskScore : "Not available";

        document.getElementById("confidenceScore").textContent =
            confidenceScore != null
                ? confidenceScore
                : "Not available";

        document.getElementById("explanation").textContent =
            explanation ?? "No explanation available.";
    }

    async function refreshStatus() {
        try {
            const status = await sendRuntimeMessage({ action: "GET_STATUS" });
            const loggedIn = status?.loggedIn === true;

            if (loggedIn) {
                showLoggedIn(status.user);
            } else {
                showLoggedOut();
            }

            monitoringSection.classList.toggle("hidden", !loggedIn);
            monitoringConsent.checked = status?.consented === true;
            monitoringToggle.dataset.enabled =
                status?.monitoringEnabled === true ? "true" : "false";
            monitoringToggle.textContent =
                status?.monitoringEnabled === true
                    ? "Pause monitoring"
                    : "Enable monitoring";
            monitoringToggle.disabled =
                !loggedIn || status?.consented !== true;
            monitoringStatus.textContent =
                status?.monitoringEnabled === true
                    ? "Monitoring is ON for supported webpages."
                    : status?.consented === true
                        ? "Monitoring is OFF."
                        : "Accept the notice above to enable monitoring.";
            monitoringBadge.textContent =
                status?.monitoringEnabled === true ? "ON" : "OFF";
            monitoringHeader.classList.toggle(
                "enabled",
                status?.monitoringEnabled === true
            );
        } catch (error) {
            monitoringToggle.disabled = true;
            monitoringStatus.textContent =
                error.message || "Unable to read monitoring status.";
        }
    }

    function sendRuntimeMessage(message) {
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage(message, response => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }
                resolve(response);
            });
        });
    }
});
