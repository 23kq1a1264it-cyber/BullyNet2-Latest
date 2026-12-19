
/* =====================================================
   BULLYNET 2.0
   Instagram + WhatsApp + Telegram AI Protection
   WhatsApp & Telegram Unread Preview Protection
   Open Chat Message Detection
   ===================================================== */

(() => {
    "use strict";

    const MIN_LENGTH = 5;
    const MAX_LENGTH = 5000;
    const MAX_PROCESSED_KEYS = 500;
    const RETRY_COOLDOWN_MS = 30000;
    const API_ACTION = "ANALYZE_TEXT";
    const hostname = location.hostname;

    const isInstagram = hostname === "www.instagram.com";
    const isWhatsApp = hostname === "web.whatsapp.com";
    const isTelegram = hostname === "web.telegram.org";

    if (!isInstagram && !isWhatsApp && !isTelegram) return;

    let autoDetectionEnabled = false;
    let monitoringGeneration = 0;
    let observer = null;
    let scanTimer = null;
    const pendingScanRoots = new Set();

    // WhatsApp queue
    let analyzingWhatsApp = false;
    const whatsappQueue = [];
    const pendingWhatsApp = new Set();
    const processedWhatsApp = new Set();

    // Telegram queue
    let analyzingTelegram = false;
    const telegramQueue = [];
    const pendingTelegram = new Set();
    const processedTelegram = new Set();

    // Instagram
    const inboxResults = new Map();
    const pendingInstagram = new Set();
    const processedInstagram = new Set();
    const recentAttempts = new Map();
    const eventIdByElement = new WeakMap();

    console.log("BullyNet 2.0 Loaded:", hostname);

    // =========================================
    // CHROME EXTENSION COMMUNICATION
    // =========================================

    function sendBackgroundMessage(payload) {
        return new Promise((resolve, reject) => {
            if (
                typeof chrome === "undefined" ||
                !chrome.runtime ||
                !chrome.runtime.sendMessage
            ) {
                reject(new Error("Extension context unavailable"));
                return;
            }

            chrome.runtime.sendMessage(payload, response => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }

                resolve(response);
            });
        });
    }

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (
            areaName === "local" &&
            changes.monitoring_enabled
        ) {
            setMonitoringState(changes.monitoring_enabled.newValue === true);
        }
    });

    // =========================================
    // CONTROL PANEL
    // =========================================

    function createControl() {
        if (document.getElementById("bullynet-control")) return;

        const panel = document.createElement("div");
        panel.id = "bullynet-control";

        panel.style.cssText = `
            position:fixed;
            bottom:20px;
            right:20px;
            width:250px;
            padding:16px;
            background:#111827;
            color:white;
            border:1px solid #ff7917;
            border-radius:14px;
            z-index:999999;
            font-family:Arial,sans-serif;
            box-shadow:0 8px 30px #0008;
        `;

        const title = document.createElement("div");
        title.textContent = "🛡️ BullyNet 2.0";

        title.style.cssText = `
            font-size:18px;
            font-weight:bold;
            color:#ff7917;
            margin-bottom:8px;
        `;

        const description = document.createElement("div");

        if (isInstagram) {
            description.textContent = "Instagram Inbox AI Protection";
        } else if (isWhatsApp) {
            description.textContent = "WhatsApp AI + Unread Chat Protection";
        } else {
            description.textContent = "Telegram AI + Unread Chat Protection";
        }

        description.style.cssText = `
            font-size:12px;
            color:#cbd5e1;
            margin-bottom:12px;
        `;

        const status = document.createElement("div");
        status.id = "bullynet-auto-status";
        status.textContent = "Monitoring: OFF";

        status.style.cssText = `
            font-size:12px;
            margin-bottom:12px;
        `;

        const button = document.createElement("button");
        button.id = "bullynet-toggle-button";
        button.textContent = "ENABLE MONITORING";

        button.style.cssText = `
            width:100%;
            padding:11px;
            border:0;
            border-radius:8px;
            background:#ff7917;
            color:white;
            font-weight:bold;
            cursor:pointer;
        `;

        button.addEventListener("click", async () => {
            button.disabled = true;
            try {
                const response = await sendBackgroundMessage({
                    action: "SET_MONITORING",
                    enabled: !autoDetectionEnabled
                });

                if (!response?.success) {
                    updateStatus(response?.error || "Unable to update monitoring.");
                    return;
                }

                setMonitoringState(response.monitoringEnabled === true);
            } catch (error) {
                updateStatus("Extension error: " + error.message);
            } finally {
                button.disabled = false;
            }
        });

        panel.append(title, description, status, button);
        document.body.appendChild(panel);
    }

    function updateStatus(message) {
        const element = document.getElementById("bullynet-auto-status");
        if (element) element.textContent = message;
    }

    function setMonitoringState(enabled) {
        if (enabled === autoDetectionEnabled) return;

        autoDetectionEnabled = enabled;
        monitoringGeneration++;
        const button = document.getElementById("bullynet-toggle-button");

        if (enabled) {
            if (button) {
                button.textContent = "PAUSE MONITORING";
                button.style.background = "#dc3545";
            }
            updateStatus("Monitoring: ON");
            startObserver();
        } else {
            if (button) {
                button.textContent = "ENABLE MONITORING";
                button.style.background = "#ff7917";
            }
            updateStatus("Monitoring: OFF");
            stopObserver();
        }
    }

    function rememberProcessed(set, key) {
        set.add(key);
        if (set.size > MAX_PROCESSED_KEYS) {
            const oldest = set.values().next().value;
            set.delete(oldest);
        }
    }

    function shouldSkipAnalysis(processed, pending, key) {
        if (processed.has(key) || pending.has(key)) return true;

        const attemptedAt = recentAttempts.get(key);
        if (attemptedAt && Date.now() - attemptedAt < RETRY_COOLDOWN_MS) {
            return true;
        }

        recentAttempts.set(key, Date.now());
        if (recentAttempts.size > MAX_PROCESSED_KEYS) {
            recentAttempts.delete(recentAttempts.keys().next().value);
        }
        return false;
    }

    function createEventId(source, element, message) {
        const value = `${source}|${message}`;
        let first = 2166136261;
        let second = 5381;

        for (let index = 0; index < value.length; index++) {
            const code = value.charCodeAt(index);
            first = Math.imul(first ^ code, 16777619);
            second = Math.imul(second, 33) ^ code;
        }

        const signature =
            `${value.length}:${(first >>> 0).toString(16)}:${(second >>> 0).toString(16)}`;
        const existing = eventIdByElement.get(element);

        if (
            existing &&
            existing.source === source &&
            existing.signature === signature
        ) {
            return existing.eventId;
        }

        const eventId = `${source}:${crypto.randomUUID()}`;
        eventIdByElement.set(element, { source, signature, eventId });
        return eventId;
    }

    // =========================================
    // COMMON HELPERS
    // =========================================

    function cleanText(element) {
        if (!element) return "";

        const text = (element.innerText || "")
            .replace(/\s+/g, " ")
            .trim();

        if (
            text.length < MIN_LENGTH ||
            text.length > MAX_LENGTH ||
            containsCredentialLikeText(text)
        ) return "";

        return text;
    }

    function containsCredentialLikeText(text) {
        return (
            /\b(password|passcode|one[- ]time (?:password|code)|otp|verification code|security code|recovery code|access token|api key|secret key)\b/i.test(text) ||
            /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/.test(text)
        );
    }

    function isVisibleOnScreen(element) {
        if (!element?.isConnected) return false;

        const style = window.getComputedStyle(element);
        if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            Number(style.opacity) === 0
        ) return false;

        const rect = element.getBoundingClientRect();
        return (
            rect.width > 0 &&
            rect.height > 0 &&
            rect.bottom > 0 &&
            rect.right > 0 &&
            rect.top < window.innerHeight &&
            rect.left < window.innerWidth
        );
    }

    function getRisk(result) {
        return String(result?.risk_level || "Unknown").toLowerCase();
    }

    function getCategory(result) {
        return String(
            result?.category ||
            result?.detection_category ||
            "Unknown"
        );
    }

    function isHarmful(result) {
        const risk = getRisk(result);
        const category = getCategory(result).toLowerCase();

        return (
            risk === "high" ||
            risk === "medium" ||
            category === "offensive" ||
            category === "cyberbullying" ||
            category === "severe cyberbullying"
        );
    }

    function formatConfidence(value) {
        if (value === null || value === undefined) return "N/A";

        const number = Number(value);

        if (!Number.isFinite(number)) return String(value);

        return number <= 1
            ? Math.round(number * 100) + "%"
            : number + "%";
    }

    // =========================================
// RISK LABEL - TELEGRAM FOREGROUND FIX
// =========================================

function showInboxRiskLabel(item, result) {
    if (!item || !result) return;

    let label = item.querySelector(".bullynet-risk-label");

    if (!label) {
        label = document.createElement("span");
        label.className = "bullynet-risk-label";
        item.appendChild(label);
    }

    const isTelegram = location.hostname.includes("web.telegram.org");

    label.style.cssText = `
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: fit-content;
        padding: 4px 9px;
        margin: 5px 0;
        border-radius: 6px;
        font-size: 10px;
        font-weight: 800;
        line-height: 1.3;
        letter-spacing: 0.3px;
        white-space: nowrap;
        z-index: 2147483647;
        pointer-events: none;
        box-shadow: 0 2px 6px rgba(0,0,0,0.15);
        ${isTelegram ? `
            position: absolute;
            top: 5px;
            right: 55px;
            margin: 0;
        ` : `
            position: relative;
        `}
    `;

    if (isTelegram) {
        const parentPosition = getComputedStyle(item).position;
        if (parentPosition === "static") {
            item.style.position = "relative";
        }
    }

    const risk = String(getRisk(result) || "").toLowerCase();
    const category = String(getCategory(result) || "").toLowerCase();

    if (risk.includes("high") || category.includes("severe")) {
        label.textContent = "🔴 HIGH RISK";
        label.style.background = "#fee2e2";
        label.style.color = "#991b1b";
    } else if (risk.includes("medium")) {
        label.textContent = "🟠 MEDIUM RISK";
        label.style.background = "#ffedd5";
        label.style.color = "#9a3412";
    } else if (risk.includes("low")) {
        label.textContent = "🟢 LOW RISK";
        label.style.background = "#dcfce7";
        label.style.color = "#166534";
    } else if (risk.includes("safe")) {
        label.textContent = "🟢 SAFE";
        label.style.background = "#dcfce7";
        label.style.color = "#166534";
    } else {
        label.textContent = "⚪ " + risk.toUpperCase();
        label.style.background = "#e5e7eb";
        label.style.color = "#374151";
    }

    label.title = "Category: " + getCategory(result);
}

    // =========================================
    // DETAILED ALERT POPUP
    // =========================================

    function showAlert(result) {
        const old = document.getElementById("bullynet-result-popup");
        if (old) old.remove();

        const popup = document.createElement("div");
        popup.id = "bullynet-result-popup";

        popup.style.cssText = `
            position:fixed;
            top:20px;
            right:20px;
            width:340px;
            max-width:calc(100vw - 40px);
            max-height:80vh;
            overflow-y:auto;
            padding:18px;
            background:#111827;
            color:white;
            border:1px solid #ff5b6e;
            border-radius:14px;
            z-index:1000000;
            font-family:Arial,sans-serif;
            box-shadow:0 8px 30px #0008;
        `;

        const title = document.createElement("h3");
        title.textContent = "🚨 BullyNet Security Alert";
        title.style.cssText = "color:#ff5b6e;margin-top:0;";

        const details = document.createElement("div");

        details.style.cssText = `
            font-size:13px;
            line-height:1.7;
            white-space:pre-wrap;
            overflow-wrap:anywhere;
        `;

        const severity = result.severity_score != null
            ? result.severity_score + "/100"
            : "N/A";

        details.textContent =
            "Category: " + getCategory(result) +
            "\nRisk Level: " + (result.risk_level || "Unknown") +
            "\nRisk Score: " + (result.risk_score ?? "N/A") +
            "\nConfidence: " + formatConfidence(result.confidence) +
            "\nSeverity: " + severity +
            "\nSeverity Label: " + (result.severity_label || "N/A") +
            "\nLanguage: " + (result.language || "Unknown") +
            "\nExplanation: " +
            (result.explanation || "No explanation available") +
            "\nRecommendation: " +
            (result.recommendation || "Review the message carefully.");

        const close = document.createElement("button");
        close.textContent = "Close";

        close.style.cssText = `
            width:100%;
            margin-top:12px;
            padding:10px;
            border:0;
            border-radius:8px;
            background:#ff7917;
            color:white;
            font-weight:bold;
            cursor:pointer;
        `;

        close.onclick = () => popup.remove();

        popup.append(title, details, close);
        document.body.appendChild(popup);
    }

    // =========================================
    // INSTAGRAM PREVIEW FILTER
    // =========================================

    function isInstagramUIText(part) {
        const text = part.trim().toLowerCase();

        const ignored = [
            "active", "active now", "seen", "sent",
            "liked a message", "you sent", "you replied",
            "typing..."
        ];

        if (ignored.includes(text)) return true;

        const uiPatterns = [
            /^react to message\b/i,
            /^reply to message\b/i,
            /^see more options\b/i,
            /^more options for message\b/i,
            /^open conversation\b/i,
            /^send message\b/i,
            /^message options\b/i
        ];

        if (uiPatterns.some(pattern => pattern.test(part))) return true;
        if (/^\d+\s*[smhdw]$/i.test(part)) return true;
        if (/^\d{1,2}:\d{2}$/.test(part)) return true;
        if (/^(yesterday|today)$/i.test(part)) return true;
        if (/^\d+\s*(min|minutes|hours|days)$/i.test(part)) return true;

        return false;
    }

    // =========================================
    // INSTAGRAM INBOX DETECTION
    // =========================================

    function getInstagramInboxItems(root = document) {
        const selector = 'a[href^="/direct/t/"]';
        const items = [];

        if (root.matches && root.matches(selector)) items.push(root);

        if (root.querySelectorAll) {
            items.push(...root.querySelectorAll(selector));
        }

        return items;
    }

    function extractInboxPreview(item) {
        const parts = (item.innerText || "")
            .split("\n")
            .map(value => value.trim())
            .filter(Boolean);

        const candidates = parts.filter(part => {
            return (
                !isInstagramUIText(part) &&
                part.length >= 5 &&
                part.length <= MAX_LENGTH &&
                !containsCredentialLikeText(part)
            );
        });

        return candidates.length
            ? candidates[candidates.length - 1]
            : "";
    }

    function scanInstagramInbox(root = document) {
        if (!autoDetectionEnabled || !isInstagram) return;

        getInstagramInboxItems(root).forEach(item => {
            if (!isVisibleOnScreen(item)) return;
            const message = extractInboxPreview(item);
            if (!message) return;

            const key = createEventId("instagram", item, message);

            if (inboxResults.has(key)) {
                showInboxRiskLabel(item, inboxResults.get(key));
                return;
            }

            if (shouldSkipAnalysis(processedInstagram, pendingInstagram, key)) {
                return;
            }

            pendingInstagram.add(key);
            analyzeInboxPreview(item, message, key);
        });
    }

    async function analyzeInboxPreview(item, message, key) {
        const requestGeneration = monitoringGeneration;
        try {
            if (!autoDetectionEnabled) return;

            const response = await sendBackgroundMessage({
                action: API_ACTION,
                text: message,
                eventId: key
            });

            if (
                !autoDetectionEnabled ||
                requestGeneration !== monitoringGeneration
            ) return;

            if (!response?.success) {
                throw new Error(response?.error || "AI analysis failed");
            }

            const result = response.result;
            if (!result) throw new Error("No analysis result returned");

            inboxResults.set(key, result);
            if (inboxResults.size > MAX_PROCESSED_KEYS) {
                inboxResults.delete(inboxResults.keys().next().value);
            }
            rememberProcessed(processedInstagram, key);

            if (item.isConnected) showInboxRiskLabel(item, result);

            if (isHarmful(result)) {
                showAlert(result);
            }
        } catch (error) {
            console.error("BullyNet Instagram Analysis:", error);
            updateStatus("Analysis Error: " + error.message);
        } finally {
            pendingInstagram.delete(key);
        }
    }

    // =========================================
    // WHATSAPP UNREAD CHAT DETECTION
    // =========================================

    function getWhatsAppChatRows(root = document) {
        const selectors = [
            '[data-testid="cell-frame-container"]',
            '[role="listitem"]',
            '[role="row"]'
        ];

        const rows = new Set();

        selectors.forEach(selector => {
            if (root.matches && root.matches(selector)) rows.add(root);

            if (root.querySelectorAll) {
                root.querySelectorAll(selector).forEach(row => rows.add(row));
            }
        });

        return [...rows];
    }

    function isUnreadWhatsAppRow(row) {
        if (!row) return false;

        const unreadSelectors = [
            '[data-testid="icon-unread-count"]',
            '[data-testid*="unread"]',
            '[aria-label*="unread" i]',
            '[aria-label*="new message" i]'
        ];

        for (const selector of unreadSelectors) {
            try {
                if (row.querySelector(selector) || row.matches(selector)) {
                    return true;
                }
            } catch (error) {
                // Ignore invalid selectors.
            }
        }

        const ariaText = (row.getAttribute("aria-label") || "").toLowerCase();

        return (
            ariaText.includes("unread") ||
            ariaText.includes("new message")
        );
    }

    function isWhatsAppPreviewNoise(text) {
        const value = text.trim().toLowerCase();
        if (!value) return true;

        const ignored = [
            "typing...", "typing", "online", "last seen",
            "photo", "video", "gif", "sticker", "audio",
            "voice message", "document", "location", "contact",
            "missed voice call", "missed video call",
            "you deleted this message", "this message was deleted",
            "waiting for this message"
        ];

        if (ignored.includes(value)) return true;
        if (/^\d{1,2}:\d{2}\s*(am|pm)?$/i.test(value)) return true;
        if (/^\d+$/.test(value)) return true;
        if (/^\d+\s*unread messages?$/i.test(value)) return true;
        if (/^(yesterday|today)$/i.test(value)) return true;

        return false;
    }

    function extractWhatsAppUnreadPreview(row) {
        if (!row) return null;

        const candidates = [
            ...row.querySelectorAll('span[dir="auto"], span[dir="ltr"]')
        ];

        const validCandidates = candidates
            .map(element => ({
                element,
                text: (element.innerText || element.textContent || "")
                    .replace(/\s+/g, " ")
                    .trim()
            }))
            .filter(item => (
                item.text.length >= MIN_LENGTH &&
                item.text.length <= MAX_LENGTH &&
                !isWhatsAppPreviewNoise(item.text) &&
                !containsCredentialLikeText(item.text)
            ));

        if (validCandidates.length) {
            const candidate = validCandidates[validCandidates.length - 1];

            return {
                element: candidate.element,
                message: candidate.text
            };
        }

        const lines = (row.innerText || "")
            .split("\n")
            .map(value => value.trim())
            .filter(Boolean);

        const validLines = lines.filter(line => (
            line.length >= MIN_LENGTH &&
            line.length <= MAX_LENGTH &&
            !isWhatsAppPreviewNoise(line) &&
            !containsCredentialLikeText(line)
        ));

        if (!validLines.length) return null;

        return {
            element: row,
            message: validLines[validLines.length - 1]
        };
    }

    function scanWhatsAppUnreadChats(root = document) {
        if (!autoDetectionEnabled || !isWhatsApp) return;

        getWhatsAppChatRows(root).forEach(row => {
            if (!isVisibleOnScreen(row)) return;
            if (!isUnreadWhatsAppRow(row)) return;

            const preview = extractWhatsAppUnreadPreview(row);
            if (!preview?.message) return;

            const key = createEventId(
                "whatsapp-unread",
                row,
                preview.message
            );

            if (shouldSkipAnalysis(processedWhatsApp, pendingWhatsApp, key)) {
                return;
            }

            pendingWhatsApp.add(key);

            whatsappQueue.push({
                key,
                generation: monitoringGeneration,
                message: preview.message,
                element: preview.element,
                container: row,
                source: "unread-preview"
            });

            processWhatsAppQueue();
        });
    }

    // =========================================
    // WHATSAPP OPEN CHAT MESSAGE DETECTION
    // =========================================

    function scanWhatsApp(root = document) {
        if (!autoDetectionEnabled || !isWhatsApp) return;

        const selector = '[data-pre-plain-text] .selectable-text';
        const elements = [];

        if (root.matches && root.matches(selector)) elements.push(root);

        if (root.querySelectorAll) {
            elements.push(...root.querySelectorAll(selector));
        }

        elements.forEach(element => {
            if (!isVisibleOnScreen(element)) return;
            const container = element.closest("[data-pre-plain-text]");
            if (!container) return;

            const metadata = container.getAttribute("data-pre-plain-text") || "";
            const match = metadata.match(/\]\s*([^:]+):\s*$/);

            if (!match) return;

            const sender = match[1].trim().toLowerCase();
            if (sender === "you") return;

            const message = cleanText(element);
            if (!message) return;

            const key = createEventId("whatsapp-open", container, message);

            if (shouldSkipAnalysis(processedWhatsApp, pendingWhatsApp, key)) {
                return;
            }

            pendingWhatsApp.add(key);

            whatsappQueue.push({
                key,
                generation: monitoringGeneration,
                message,
                element,
                container,
                source: "open-chat"
            });

            processWhatsAppQueue();
        });

        scanWhatsAppUnreadChats(root);
    }

    // =========================================
    // WHATSAPP AI ANALYSIS QUEUE
    // =========================================

    async function processWhatsAppQueue() {
        if (analyzingWhatsApp) return;

        analyzingWhatsApp = true;

        try {
            while (whatsappQueue.length && autoDetectionEnabled) {
                const item = whatsappQueue.shift();

                try {
                    const response = await sendBackgroundMessage({
                        action: API_ACTION,
                        text: item.message,
                        eventId: item.key
                    });

                    if (!autoDetectionEnabled) continue;

                    if (!response?.success) {
                        throw new Error(response?.error || "Analysis failed");
                    }

                    if (
                        !autoDetectionEnabled ||
                        item.generation !== monitoringGeneration
                    ) continue;

                    const result = response.result;
                    if (!result) throw new Error("No analysis result returned");

                    rememberProcessed(processedWhatsApp, item.key);

                    const labelTarget = item.container?.isConnected
                        ? item.container
                        : item.element;

                    if (labelTarget?.isConnected) {
                        showInboxRiskLabel(labelTarget, result);
                    }

                    if (isHarmful(result)) {
                        showAlert(result);
                    }
                } catch (error) {
                    console.error("BullyNet WhatsApp:", error);
                    updateStatus("Analysis Error: " + error.message);
                } finally {
                    pendingWhatsApp.delete(item.key);
                }
            }
        } finally {
            analyzingWhatsApp = false;
        }
    }

    // =========================================
    // TELEGRAM HELPERS
    // =========================================

    function getTelegramChatRows(root = document) {
        const selector = ".ListItem.chat-item-clickable";
        const rows = [];

        if (root.matches && root.matches(selector)) {
            rows.push(root);
        }

        if (root.querySelectorAll) {
            rows.push(...root.querySelectorAll(selector));
        }

        return [...new Set(rows)];
    }

    function getTelegramUnreadBadge(row) {
        if (!row) return null;

        const badge = row.querySelector(".chat-badge-transition");
        if (!badge) return null;

        const badgeText = (
            badge.innerText ||
            badge.textContent ||
            ""
        ).trim();

        // Count-like badge only. Avoid treating arbitrary UI badges as unread.
        if (!/^\d+(?:\.\d+)?[kK]?$/.test(badgeText)) {
            return null;
        }

        return badge;
    }

    function extractTelegramPreview(row) {
        if (!row) return null;

        const previewElement = row.querySelector(".last-message-summary");
        if (!previewElement) return null;

        const message = (
            previewElement.innerText ||
            previewElement.textContent ||
            ""
        ).replace(/\s+/g, " ").trim();

        if (
            message.length < 5 ||
            message.length > MAX_LENGTH ||
            containsCredentialLikeText(message)
        ) {
            return null;
        }

        return {
            element: previewElement,
            message
        };
    }

    // =========================================
    // TELEGRAM UNREAD CHAT PREVIEW DETECTION
    // =========================================

    function scanTelegramUnreadChats(root = document) {
        if (!autoDetectionEnabled || !isTelegram) return;

        getTelegramChatRows(root).forEach(row => {
            if (!isVisibleOnScreen(row)) return;

            // Only analyze rows with a visible unread count badge.
            const badge = getTelegramUnreadBadge(row);
            if (!badge) return;

            const preview = extractTelegramPreview(row);
            if (!preview) return;

            const key = createEventId(
                "telegram-unread",
                row,
                preview.message
            );

            if (shouldSkipAnalysis(processedTelegram, pendingTelegram, key)) {
                return;
            }

            pendingTelegram.add(key);

            telegramQueue.push({
                key,
                generation: monitoringGeneration,
                message: preview.message,
                element: preview.element,
                container: row,
                source: "unread-preview"
            });

            processTelegramQueue();
        });
    }

    // =========================================
    // TELEGRAM OPEN CHAT MESSAGE DETECTION
    // =========================================

    function scanTelegramOpenChat(root = document) {
        if (!autoDetectionEnabled || !isTelegram) return;

        const selector = ".Message.message-list-item";
        const messages = [];

        if (root.matches && root.matches(selector)) {
            messages.push(root);
        }

        if (root.querySelectorAll) {
            messages.push(...root.querySelectorAll(selector));
        }

        messages.forEach(messageContainer => {
            if (!isVisibleOnScreen(messageContainer)) return;

            const textElement = messageContainer.querySelector(
                ".text-content.clearfix"
            );

            if (!textElement) return;

            const message = cleanText(textElement);
            if (!message) return;

            const key = createEventId(
                "telegram-open",
                messageContainer,
                message
            );

            if (shouldSkipAnalysis(processedTelegram, pendingTelegram, key)) {
                return;
            }

            pendingTelegram.add(key);

            telegramQueue.push({
                key,
                generation: monitoringGeneration,
                message,
                element: textElement,
                container: messageContainer,
                source: "open-chat"
            });

            processTelegramQueue();
        });
    }

    // =========================================
    // TELEGRAM AI ANALYSIS QUEUE
    // =========================================

    async function processTelegramQueue() {
        if (analyzingTelegram) return;

        analyzingTelegram = true;

        try {
            while (telegramQueue.length && autoDetectionEnabled) {
                const item = telegramQueue.shift();

                try {
                    const response = await sendBackgroundMessage({
                        action: API_ACTION,
                        text: item.message,
                        eventId: item.key
                    });

                    if (!autoDetectionEnabled) continue;

                    if (!response?.success) {
                        throw new Error(
                            response?.error || "Telegram analysis failed"
                        );
                    }

                    if (
                        !autoDetectionEnabled ||
                        item.generation !== monitoringGeneration
                    ) continue;

                    const result = response.result;

                    if (!result) {
                        throw new Error("No analysis result returned");
                    }

                    rememberProcessed(processedTelegram, item.key);

                    const labelTarget = item.container?.isConnected
                        ? item.container
                        : item.element;

                    if (labelTarget?.isConnected) {
                        showInboxRiskLabel(labelTarget, result);
                    }

                    // Medium / High risk: popup + desktop notification.
                    if (isHarmful(result)) {
                        showAlert(result);
                    }

                } catch (error) {
                    console.error("BullyNet Telegram:", error);
                    updateStatus("Telegram Analysis Error: " + error.message);
                } finally {
                    pendingTelegram.delete(item.key);
                }
            }
        } finally {
            analyzingTelegram = false;
        }
    }

    // =========================================
    // TELEGRAM PAGE SCANNER
    // =========================================

    function scanTelegram(root = document) {
        if (!autoDetectionEnabled || !isTelegram) return;

        scanTelegramUnreadChats(root);
        scanTelegramOpenChat(root);
    }

    // =========================================
    // PAGE SCANNER
    // =========================================

    function scanPage(root = document) {
        if (!autoDetectionEnabled) return;

        if (isInstagram) {
            scanInstagramInbox(root);
        }

        if (isWhatsApp) {
            scanWhatsApp(root);
        }

        if (isTelegram) {
            scanTelegram(root);
        }
    }

    // =========================================
    // MUTATION OBSERVER
    // =========================================

    function scheduleScan(root) {
        if (root === document) {
            pendingScanRoots.clear();
            pendingScanRoots.add(document);
        } else {
            if ([...pendingScanRoots].some(existing =>
                existing === document || existing === root || existing.contains?.(root)
            )) return;

            for (const existing of pendingScanRoots) {
                if (root.contains?.(existing)) pendingScanRoots.delete(existing);
            }

            pendingScanRoots.add(root);
            if (pendingScanRoots.size > 40) {
                pendingScanRoots.clear();
                pendingScanRoots.add(document);
            }
        }

        if (scanTimer) clearTimeout(scanTimer);

        scanTimer = setTimeout(() => {
            scanTimer = null;

            if (autoDetectionEnabled) {
                const roots = [...pendingScanRoots];
                pendingScanRoots.clear();
                roots.forEach(scanPage);
            }
        }, 500);
    }

    function isExtensionOwnedNode(node) {
        const element = node?.nodeType === Node.ELEMENT_NODE
            ? node
            : node?.parentElement;

        return Boolean(
            element?.closest(
                "#bullynet-control, #bullynet-result-popup, .bullynet-risk-label"
            )
        );
    }

    function getScanRoots(node) {
        if (isExtensionOwnedNode(node)) return [];

        const element = node?.nodeType === Node.ELEMENT_NODE
            ? node
            : node?.parentElement;
        if (!element) return [];

        const selector = isInstagram
            ? 'a[href^="/direct/t/"]'
            : isWhatsApp
                ? '[data-pre-plain-text], [data-testid="cell-frame-container"], [role="listitem"], [role="row"]'
                : ".Message.message-list-item, .ListItem.chat-item-clickable";

        let current = element;
        while (current && current !== document.documentElement) {
            if (current.matches?.(selector)) return [current];
            current = current.parentElement;
        }

        if (!element.querySelectorAll) return [];
        return [...element.querySelectorAll(selector)].slice(0, 40);
    }

    function startObserver() {
        if (observer) return;

        scanPage(document);

        observer = new MutationObserver(mutations => {
            if (!autoDetectionEnabled) return;

            mutations.forEach(mutation => {
                if (isExtensionOwnedNode(mutation.target)) return;

                if (
                    mutation.type === "characterData" ||
                    mutation.type === "attributes"
                ) {
                    getScanRoots(mutation.target).forEach(scheduleScan);
                    return;
                }

                mutation.addedNodes.forEach(node => {
                    getScanRoots(node).forEach(scheduleScan);
                });
            });
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ["aria-label", "data-testid"]
        });

        console.log("BullyNet automatic monitoring ON");
    }

    function stopObserver() {
        if (observer) {
            observer.disconnect();
            observer = null;
        }

        if (scanTimer) {
            clearTimeout(scanTimer);
            scanTimer = null;
        }
        pendingScanRoots.clear();

        whatsappQueue.length = 0;
        telegramQueue.length = 0;

        pendingWhatsApp.clear();
        pendingTelegram.clear();
        pendingInstagram.clear();

        console.log("BullyNet automatic monitoring OFF");
    }

    // =========================================
    // INITIALIZATION
    // =========================================

    function initialize() {
        if (!document.body) {
            setTimeout(initialize, 500);
            return;
        }

        createControl();

        sendBackgroundMessage({ action: "GET_STATUS" })
            .then(status => {
                setMonitoringState(status?.monitoringEnabled === true);
                if (!status?.loggedIn) {
                    updateStatus("Sign in to BullyNet to enable monitoring.");
                }
            })
            .catch(error => {
                updateStatus("Unable to read monitoring status: " + error.message);
            });

        console.log("BullyNet 2.0 Ready");
    }

    initialize();

})();
