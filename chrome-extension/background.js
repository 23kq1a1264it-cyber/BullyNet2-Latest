
"use strict";

const API_URL = "http://127.0.0.1:5000/api/automatic-detection/analyze";
const MIN_MESSAGE_LENGTH = 5;
const MAX_MESSAGE_LENGTH = 5000;
const MIN_REQUEST_INTERVAL_MS = 1200;
const REQUEST_TIMEOUT_MS = 45000;
const MAX_QUEUED_ANALYSES = 8;

const SUPPORTED_HOSTS = new Set([
    "web.whatsapp.com",
    "www.instagram.com",
    "web.telegram.org"
]);
const PLATFORM_BY_HOST = {
    "web.whatsapp.com": "whatsapp_web",
    "www.instagram.com": "instagram_web",
    "web.telegram.org": "telegram_web"
};
const SUPPORTED_PLATFORMS = new Set(Object.values(PLATFORM_BY_HOST));
const EVENT_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

let analysisQueue = [];
let processingQueue = false;
let activeController = null;
let lastRequestStartedAt = 0;
let monitoringEpoch = 0;

chrome.runtime.onInstalled.addListener(async () => {
    const stored = await chrome.storage.local.get([
        "monitoring_enabled",
        "monitoring_consent"
    ]);
    const defaults = {};

    if (typeof stored.monitoring_enabled !== "boolean") {
        defaults.monitoring_enabled = false;
    }

    if (typeof stored.monitoring_consent !== "boolean") {
        defaults.monitoring_consent = false;
    }

    if (Object.keys(defaults).length) {
        await chrome.storage.local.set(defaults);
    }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;

    const tokenRemoved =
        changes.bullynet_token &&
        !changes.bullynet_token.newValue;
    const consentRevoked =
        changes.monitoring_consent &&
        changes.monitoring_consent.newValue !== true;

    if (tokenRemoved || consentRevoked) {
        void setMonitoring(false);
    }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message.action !== "string") return false;

    if (message.action === "GET_STATUS") {
        chrome.storage.local.get([
            "bullynet_token",
            "bullynet_user",
            "monitoring_enabled",
            "monitoring_consent"
        ]).then(stored => {
            sendResponse({
                loggedIn: Boolean(
                    typeof stored.bullynet_token === "string" &&
                    stored.bullynet_token.trim()
                ),
                user: stored.bullynet_user || null,
                monitoringEnabled: stored.monitoring_enabled === true,
                consented: stored.monitoring_consent === true
            });
        }).catch(error => {
            sendResponse({ error: error.message });
        });

        return true;
    }

    if (message.action === "SET_MONITORING_CONSENT") {
        const consented = message.consented === true;
        chrome.storage.local.set({
            monitoring_consent: consented
        }).then(async () => {
            if (!consented) await setMonitoring(false);
            sendResponse({ success: true, consented });
        }).catch(error => {
            sendResponse({ success: false, error: error.message });
        });

        return true;
    }

    if (message.action === "SET_MONITORING") {
        setMonitoring(message.enabled === true)
            .then(sendResponse)
            .catch(error => {
                sendResponse({ success: false, error: error.message });
            });

        return true;
    }

    if (message.action === "ANALYZE_TEXT") {
        const pageUrl = sender.tab?.url || sender.url;
        const platform = getPlatformForUrl(pageUrl);
        if (!platform) {
            sendResponse({
                success: false,
                error: "Automatic analysis is only available on supported webpages."
            });
            return false;
        }

        chrome.storage.local.get([
            "bullynet_token",
            "monitoring_enabled",
            "monitoring_consent"
        ]).then(stored => {
            if (stored.monitoring_enabled !== true) {
                sendResponse({ success: false, error: "Monitoring is paused." });
                return;
            }
            if (stored.monitoring_consent !== true) {
                sendResponse({ success: false, error: "Monitoring consent is required." });
                return;
            }
            if (
                typeof stored.bullynet_token !== "string" ||
                !stored.bullynet_token.trim()
            ) {
                sendResponse({
                    success: false,
                    error: "Sign in to BullyNet to continue monitoring."
                });
                void setMonitoring(false);
                return;
            }

            return enqueueAnalysis(
                message.text,
                platform,
                message.eventId
            ).then(sendResponse);
        })
            .catch(error => {
                sendResponse({
                    success: false,
                    error: error.message || "Automatic analysis failed."
                });
            });

        return true;
    }

    return false;
});

async function setMonitoring(enabled) {
    monitoringEpoch++;

    if (!enabled) {
        cancelQueuedAnalyses();
        activeController?.abort();
        await chrome.storage.local.set({ monitoring_enabled: false });
        return { success: true, monitoringEnabled: false };
    }

    const stored = await chrome.storage.local.get([
        "bullynet_token",
        "monitoring_consent"
    ]);

    if (
        typeof stored.bullynet_token !== "string" ||
        !stored.bullynet_token.trim()
    ) {
        return {
            success: false,
            error: "Sign in to BullyNet before enabling monitoring."
        };
    }

    if (stored.monitoring_consent !== true) {
        return {
            success: false,
            error: "Review and accept the monitoring notice before enabling."
        };
    }

    await chrome.storage.local.set({ monitoring_enabled: true });
    return { success: true, monitoringEnabled: true };
}

function cancelQueuedAnalyses() {
    for (const item of analysisQueue) {
        item.resolve({
            success: false,
            error: "Monitoring was paused before this message was analyzed."
        });
    }
    analysisQueue = [];
}

function getPlatformForUrl(value) {
    if (typeof value !== "string") return null;

    try {
        const url = new URL(value);
        if (
            url.protocol !== "https:" ||
            !SUPPORTED_HOSTS.has(url.hostname)
        ) {
            return null;
        }
        return PLATFORM_BY_HOST[url.hostname];
    } catch {
        return null;
    }
}

function enqueueAnalysis(text, platform, eventId) {
    if (typeof text !== "string") {
        return Promise.resolve({
            success: false,
            error: "Message text was invalid."
        });
    }

    if (
        !SUPPORTED_PLATFORMS.has(platform) ||
        typeof eventId !== "string" ||
        !EVENT_ID_PATTERN.test(eventId)
    ) {
        return Promise.resolve({
            success: false,
            error: "Automatic analysis source metadata was invalid."
        });
    }

    const cleanText = text.trim();
    if (
        cleanText.length < MIN_MESSAGE_LENGTH ||
        cleanText.length > MAX_MESSAGE_LENGTH
    ) {
        return Promise.resolve({
            success: false,
            error: "Message must be between 5 and 5000 characters."
        });
    }

    if (analysisQueue.length >= MAX_QUEUED_ANALYSES) {
        return Promise.resolve({
            success: false,
            error: "Too many new messages. Monitoring will resume shortly."
        });
    }

    const epoch = monitoringEpoch;
    return new Promise(resolve => {
        analysisQueue.push({
            text: cleanText,
            platform,
            eventId,
            resolve,
            epoch
        });
        void processAnalysisQueue();
    });
}

async function processAnalysisQueue() {
    if (processingQueue) return;
    processingQueue = true;

    try {
        while (analysisQueue.length) {
            const item = analysisQueue.shift();
            if (item.epoch !== monitoringEpoch) {
                item.resolve({
                    success: false,
                    error: "Monitoring was paused before this message was analyzed."
                });
                continue;
            }

            const waitMs = Math.max(
                0,
                MIN_REQUEST_INTERVAL_MS - (Date.now() - lastRequestStartedAt)
            );
            if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));

            const settings = await chrome.storage.local.get([
                "bullynet_token",
                "monitoring_enabled",
                "monitoring_consent"
            ]);

            if (
                item.epoch !== monitoringEpoch ||
                settings.monitoring_enabled !== true ||
                settings.monitoring_consent !== true
            ) {
                item.resolve({
                    success: false,
                    error: "Monitoring is paused."
                });
                continue;
            }

            const token = settings.bullynet_token;
            if (typeof token !== "string" || !token.trim()) {
                item.resolve({
                    success: false,
                    error: "Sign in to BullyNet to continue monitoring."
                });
                await setMonitoring(false);
                continue;
            }

            activeController = new AbortController();
            lastRequestStartedAt = Date.now();

            try {
                const result = await submitAutomaticAnalysis(
                    item.text,
                    item.platform,
                    item.eventId,
                    token,
                    activeController.signal
                );
                const latest = await chrome.storage.local.get([
                    "monitoring_enabled"
                ]);

                if (
                    item.epoch === monitoringEpoch &&
                    latest.monitoring_enabled === true &&
                    isHarmfulResult(result)
                ) {
                    try {
                        await showDesktopNotification(result);
                    } catch (error) {
                        console.warn("Unable to display BullyNet alert:", error.message);
                    }
                }

                item.resolve({ success: true, result });
            } catch (error) {
                item.resolve({
                    success: false,
                    error: error.message || "Automatic analysis failed."
                });
            } finally {
                activeController = null;
            }
        }
    } finally {
        processingQueue = false;
        if (analysisQueue.length) void processAnalysisQueue();
    }
}

async function submitAutomaticAnalysis(text, platform, eventId, token, signal) {
    const timeout = setTimeout(() => activeController?.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({
                message: text,
                platform,
                event_id: eventId
            }),
            signal
        });

        const data = await response.json().catch(() => ({}));

        if (response.status === 401) {
            await chrome.storage.local.remove([
                "bullynet_token",
                "bullynet_user"
            ]);
            await setMonitoring(false);
            throw new Error("Your BullyNet session expired. Sign in again.");
        }

        if (!response.ok) {
            throw new Error(
                data.error ||
                data.details ||
                data.msg ||
                `Analyzer request failed (${response.status}).`
            );
        }

        if (!isValidAnalysisResult(data.result)) {
            throw new Error("The analyzer returned an unsupported result.");
        }

        return data.result;
    } catch (error) {
        if (signal.aborted && error.name === "AbortError") {
            throw new Error("Analysis was stopped because monitoring was paused or timed out.");
        }
        throw error;
    } finally {
        clearTimeout(timeout);
    }
}

function isValidAnalysisResult(result) {
    if (!result || typeof result !== "object") return false;

    const riskLevel = String(result.risk_level || "").toLowerCase();
    const category = String(result.category || "").toLowerCase();
    const validRiskLevels = new Set(["low", "medium", "high"]);
    const validCategories = new Set([
        "safe",
        "offensive",
        "cyberbullying",
        "severe cyberbullying"
    ]);

    return validRiskLevels.has(riskLevel) && validCategories.has(category);
}

function isHarmfulResult(result) {
    if (!isValidAnalysisResult(result)) return false;

    const riskLevel = result.risk_level.toLowerCase();
    const category = result.category.toLowerCase();
    return (
        riskLevel === "medium" ||
        riskLevel === "high" ||
        category !== "safe"
    );
}

async function showDesktopNotification(result) {
    const category = result.category;
    const risk = result.risk_level;
    const recommendation = String(result.recommendation || "");
    const notificationId = `bullynet-${Date.now()}`;

    await chrome.notifications.create(notificationId, {
        type: "basic",
        iconUrl: chrome.runtime.getURL("icon.png"),
        title: "BullyNet 2.0 - Security Alert",
        message: `${category} detected. Risk level: ${risk}.`,
        contextMessage: recommendation.substring(0, 150),
        priority: 2
    });
}
