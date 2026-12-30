"use strict";


/* =========================================================
   PATHOLOGY REPORT CREATOR

   FEATURES:
   - No database
   - Browser-only storage using localStorage
   - No server-side patient/report storage
   - Multiple report sections
   - Optional main heading
   - Optional sub-heading
   - Centered headings
   - Multiple investigations per section
   - Result order:
       TEST NAME
       FLAG
       UNIT
       VALUE
       REFERENCE RANGE
   - US Letter portrait print
========================================================= */


document.addEventListener("DOMContentLoaded", () => {


    /* =====================================================
       ELEMENTS
    ====================================================== */

    const sectionsEditor =
        document.getElementById("sectionsEditor");

    const previewSections =
        document.getElementById("previewSections");

    const addSectionBtn =
        document.getElementById("addSectionBtn");

    const clearSectionsBtn =
        document.getElementById("clearSectionsBtn");

    const generateBtn =
        document.getElementById("generateBtn");

    const printBtn =
        document.getElementById("printBtn");

    const printBtnBottom =
        document.getElementById("printBtnBottom");

    const newReportBtn =
        document.getElementById("newReportBtn");

    const resetBtn =
        document.getElementById("resetBtn");

    const previewBtn =
        document.getElementById("previewBtn");

    const previewModal =
        document.getElementById("previewModal");

    const closePreviewBtn =
        document.getElementById("closePreviewBtn");

    const closePreviewBtn2 =
        document.getElementById("closePreviewBtn2");

    const modalPrintBtn =
        document.getElementById("modalPrintBtn");

    const modalReportContainer =
        document.getElementById("modalReportContainer");



    /* =====================================================
       BROWSER STORAGE ONLY — LOCALSTORAGE
       No patient/report data is sent to the server.
    ====================================================== */

    /* LOCALSTORAGE-ONLY STORAGE */
    const STORAGE_KEY = "pathology-report-app-v1";
    const DRAFT_KEY = "current-draft";
    const LEGACY_DB_NAME = "blssnvj21-pathology-storage";
    let draftSaveTimer = null;

    function readStore() {
        try {
            const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
            return {
                reports: Array.isArray(value.reports) ? value.reports : [],
                draft: value.draft && typeof value.draft === "object" ? value.draft : null,
                nextId: Number.isSafeInteger(value.nextId) && value.nextId > 0 ? value.nextId : 1
            };
        } catch (error) {
            console.warn("Could not read local report storage:", error);
            return { reports: [], draft: null, nextId: 1 };
        }
    }

    function writeStore(store) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
            updateStorageStatus("Saved in this browser");
            return true;
        } catch (error) {
            console.error("LocalStorage write failed:", error);
            updateStorageStatus("Storage full/unavailable — export your data");
            showToast("Save failed: browser storage may be full");
            return false;
        }
    }

    function collectReportData() {
        const fields = ["patientName","patientId","sampleId","age","dateOfBirth","gender","mobile","refDoctor","department","collectionDate","collectionTime","reportDate","reportTime","specimen","clinicalHistory","method","remarks"];
        const data = { fields: {}, sections: getSectionsData() };
        fields.forEach(id => {
            const el = document.getElementById(id);
            data.fields[id] = el ? el.value : "";
        });
        return data;
    }

    function applyReportData(data) {
        if (!data || !data.fields) return;
        Object.entries(data.fields).forEach(([id, value]) => {
            const el = document.getElementById(id);
            if (el) el.value = value || "";
        });
        sectionsEditor.innerHTML = "";
        if (Array.isArray(data.sections) && data.sections.length) data.sections.forEach(section => addSection(section));
        else addSection();
        updateSectionNumbers();
        generateReport();
    }

    async function saveDraft(showMessage = true) {
        const store = readStore();
        store.draft = { updatedAt: Date.now(), data: collectReportData() };
        const saved = writeStore(store);
        if (saved) {
            updateStorageStatus("Draft saved locally");
            if (showMessage) showToast("Draft saved in this browser");
        }
        return saved;
    }

    async function loadDraft() {
        const draft = readStore().draft;
        if (!draft?.data) return false;
        applyReportData(draft.data);
        updateStorageStatus("Draft restored from localStorage");
        showToast("Previous draft restored");
        return true;
    }

    function scheduleDraftSave() {
        clearTimeout(draftSaveTimer);
        updateStorageStatus("Unsaved changes…");
        draftSaveTimer = setTimeout(() => saveDraft(false), 700);
    }

    function updateStorageStatus() {
        // Storage status messages are intentionally disabled; app actions remain unchanged.
    }

    async function saveReportToBrowser() {
        const patientName = getValue("patientName");
        if (!patientName) {
            alert("Please enter Patient Name before saving the report.");
            document.getElementById("patientName")?.focus();
            return false;
        }
        const store = readStore();
        store.reports.push({
            id: store.nextId++,
            patientName,
            sampleId: getValue("sampleId"),
            savedAt: Date.now(),
            data: collectReportData()
        });
        if (!writeStore(store)) {
            alert("Could not save. Export existing records and free browser storage space.");
            return false;
        }
        await renderSavedReports();
        showToast("Report saved locally");
        return true;
    }

    async function renderSavedReports() {
        const list = document.getElementById("savedReportsList");
        if (!list) return;
        const reports = readStore().reports.slice().sort((x, y) => (y.savedAt || 0) - (x.savedAt || 0));
        if (!reports.length) {
            list.innerHTML = '<div class="empty-storage">No saved reports in this browser.</div>';
            return;
        }
        list.innerHTML = reports.map(report => {
            const date = new Date(report.savedAt || Date.now()).toLocaleString("en-IN");
            return `
                <div class="saved-report-item">
                    <div><strong>${escapeHTML(report.patientName || "Unnamed Patient")}</strong>
                    <span>${escapeHTML(report.sampleId || "No Lab No.")}</span>
                    <small>${escapeHTML(date)}</small></div>
                    <div class="saved-report-actions">
                        <button type="button" class="btn btn-light load-saved-report" data-id="${report.id}">Load</button>
                        <button type="button" class="btn btn-danger-outline delete-saved-report" data-id="${report.id}">Delete</button>
                    </div>
                </div>`;
        }).join("");
        list.querySelectorAll(".load-saved-report").forEach(button => button.addEventListener("click", () => {
            const report = getSavedReport(Number(button.dataset.id));
            if (report?.data) {
                applyReportData(report.data);
                closeSavedReports();
                showToast("Saved report loaded");
            }
        }));
        list.querySelectorAll(".delete-saved-report").forEach(button => button.addEventListener("click", () => {
            if (!confirm("Delete this saved report from this browser?")) return;
            deleteSavedReport(Number(button.dataset.id));
            renderSavedReports();
        }));
    }

    function getSavedReport(id) {
        return readStore().reports.find(report => Number(report.id) === Number(id));
    }

    function deleteSavedReport(id) {
        const store = readStore();
        store.reports = store.reports.filter(report => Number(report.id) !== Number(id));
        writeStore(store);
    }

    async function clearSavedReports() {
        if (!confirm("Delete ALL saved reports from this browser?")) return;
        const store = readStore();
        store.reports = [];
        if (writeStore(store)) {
            await renderSavedReports();
            showToast("All saved reports deleted");
        }
    }

    function exportAllData() {
        const store = readStore();
        const backup = {
            app: "Pathology Report Creator",
            formatVersion: 1,
            exportedAt: new Date().toISOString(),
            reports: store.reports,
            draft: store.draft
        };
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "pathology-reports-backup-" + new Date().toISOString().slice(0, 10) + ".json";
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        showToast("Backup exported");
    }

    async function importAllData(file) {
        if (!file) return;
        try {
            const backup = JSON.parse(await file.text());
            if (!backup || backup.formatVersion !== 1 || !Array.isArray(backup.reports)) {
                throw new Error("Unsupported backup file.");
            }
            const valid = backup.reports.every(report =>
                report && report.data && report.data.fields &&
                typeof report.data.fields === "object" && Array.isArray(report.data.sections)
            );
            if (!valid || (backup.draft && (!backup.draft.data || !backup.draft.data.fields))) {
                throw new Error("Backup validation failed. No records were imported.");
            }
            if (!confirm("Import " + backup.reports.length + " report(s)? Existing reports will be kept and imported reports added.")) return;
            const store = readStore();
            const now = Date.now();
            backup.reports.forEach(report => store.reports.push({
                id: store.nextId++,
                patientName: String(report.patientName || ""),
                sampleId: String(report.sampleId || ""),
                savedAt: Number(report.savedAt) || now,
                data: report.data
            }));
            if (backup.draft) store.draft = backup.draft;
            if (!writeStore(store)) throw new Error("Import could not be saved. Export current data and free browser storage.");
            await renderSavedReports();
            showToast(backup.reports.length + " report(s) imported");
        } catch (error) {
            alert("Import failed: " + error.message);
        }
    }

    // Migrate prior IndexedDB records once, then remove the old database.
    async function migrateLegacyReportsOnce() {
        const marker = STORAGE_KEY + "-legacy-migrated";
        if (localStorage.getItem(marker) === "yes" || !("indexedDB" in window)) return;
        let db;
        try {
            // Modern browsers can check database names without opening (and accidentally
            // creating) a new database. This is the clean path for fresh installations.
            if (typeof indexedDB.databases === "function") {
                const knownDatabases = await indexedDB.databases();
                if (!knownDatabases.some(entry => entry.name === LEGACY_DB_NAME)) {
                    localStorage.setItem(marker, "yes");
                    return;
                }
            }
            db = await new Promise((resolve, reject) => {
                const request = indexedDB.open(LEGACY_DB_NAME);
                let databaseWasMissing = false;
                request.onupgradeneeded = () => {
                    // A brand-new database is created when no legacy database exists.
                    // Let the open complete normally, then close and remove this empty DB.
                    databaseWasMissing = true;
                };
                request.onsuccess = () => {
                    const openedDb = request.result;
                    if (databaseWasMissing) {
                        openedDb.close();
                        const deletion = indexedDB.deleteDatabase(LEGACY_DB_NAME);
                        deletion.onsuccess = () => resolve(null);
                        deletion.onerror = () => resolve(null);
                        deletion.onblocked = () => resolve(null);
                        return;
                    }
                    resolve(openedDb);
                };
                request.onerror = () => reject(request.error || new Error("Unable to open legacy database"));
            });
            if (!db) {
                // No old IndexedDB database exists; there is nothing to migrate.
                localStorage.setItem(marker, "yes");
                return;
            }
            if (!db.objectStoreNames.contains("reports")) {
                db.close();
                localStorage.setItem(marker, "yes");
                indexedDB.deleteDatabase(LEGACY_DB_NAME);
                return;
            }
            const legacy = await new Promise((resolve, reject) => {
                const tx = db.transaction(["reports", "drafts"], "readonly");
                const result = { reports: [], draft: null };
                const reportsRequest = tx.objectStore("reports").getAll();
                reportsRequest.onsuccess = () => { result.reports = reportsRequest.result || []; };
                reportsRequest.onerror = () => reject(reportsRequest.error);
                if (db.objectStoreNames.contains("drafts")) {
                    const draftRequest = tx.objectStore("drafts").get(DRAFT_KEY);
                    draftRequest.onsuccess = () => { result.draft = draftRequest.result || null; };
                    draftRequest.onerror = () => reject(draftRequest.error);
                }
                tx.oncomplete = () => resolve(result);
                tx.onerror = () => reject(tx.error);
            });
            const store = readStore();
            legacy.reports.forEach(report => store.reports.push({
                id: store.nextId++,
                patientName: String(report.patientName || ""),
                sampleId: String(report.sampleId || ""),
                savedAt: Number(report.savedAt) || Date.now(),
                data: report.data
            }));
            if (!store.draft && legacy.draft?.data) store.draft = legacy.draft;
            if (!writeStore(store)) {
                db.close();
                showToast("Old records were kept; export data and free storage to migrate");
                return;
            }
            db.close();
            localStorage.setItem(marker, "yes");
            indexedDB.deleteDatabase(LEGACY_DB_NAME);
            if (legacy.reports.length) showToast(legacy.reports.length + " previous report(s) migrated");
        } catch (error) {
            if (db) db.close();
            console.warn("Legacy local-data migration skipped:", error);
        }
    }

    function closeSavedReports() {
        document.getElementById("savedReportsModal")?.classList.remove("active");
    }

    async function openSavedReports() {
        document.getElementById("savedReportsModal")?.classList.add("active");
        await renderSavedReports();
        return true;
    }

    /* =====================================================
       UTILITY
    ====================================================== */

    function escapeHTML(value) {

        if (
            value === null ||
            value === undefined
        ) {
            return "";
        }

        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }


    function getValue(id) {

        const element =
            document.getElementById(id);

        if (!element) {
            return "";
        }

        return element.value.trim();
    }


    function setText(
        id,
        value,
        fallback = "—"
    ) {

        const element =
            document.getElementById(id);

        if (!element) {
            return;
        }

        element.textContent =
            value || fallback;
    }


    function calculateExactAge(dateString, referenceDate = new Date()) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString || "")) return null;

        const [birthYear, birthMonth, birthDay] = dateString.split("-").map(Number);
        const birthDate = new Date(Date.UTC(birthYear, birthMonth - 1, birthDay));
        if (
            birthDate.getUTCFullYear() !== birthYear ||
            birthDate.getUTCMonth() !== birthMonth - 1 ||
            birthDate.getUTCDate() !== birthDay
        ) return null;

        const today = new Date(Date.UTC(
            referenceDate.getFullYear(),
            referenceDate.getMonth(),
            referenceDate.getDate()
        ));
        if (birthDate > today) return null;

        let years = today.getUTCFullYear() - birthYear;
        let months = today.getUTCMonth() + 1 - birthMonth;
        let days = today.getUTCDate() - birthDay;

        if (days < 0) {
            months -= 1;
            days += new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0)).getUTCDate();
        }
        if (months < 0) {
            years -= 1;
            months += 12;
        }

        return { years, months, days };
    }

    function formatExactAge(age) {
        if (!age) return "";
        return `${age.years} years, ${age.months} months, ${age.days} days`;
    }

    function syncAgeFromDateOfBirth() {
        const dob = getValue("dateOfBirth");
        if (!dob) return getValue("age");

        const calculatedAge = calculateExactAge(dob);
        const ageInput = document.getElementById("age");
        if (!calculatedAge) {
            if (ageInput) ageInput.value = "";
            return "";
        }

        const formattedAge = formatExactAge(calculatedAge);
        if (ageInput) ageInput.value = formattedAge;
        return formattedAge;
    }


    function formatDate(dateString) {

        if (!dateString) {
            return "—";
        }

        const parts =
            dateString.split("-");

        if (parts.length !== 3) {
            return dateString;
        }

        return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }


    function formatTime(timeString) {

        if (!timeString) {
            return "";
        }

        const parts =
            timeString.split(":");

        if (parts.length < 2) {
            return timeString;
        }

        let hours =
            parseInt(parts[0], 10);

        const minutes =
            parts[1];

        const suffix =
            hours >= 12
                ? "PM"
                : "AM";

        hours =
            hours % 12 || 12;

        return `${hours}:${minutes} ${suffix}`;
    }


    function formatCollection() {

        const date =
            formatDate(
                getValue("collectionDate")
            );

        const time =
            formatTime(
                getValue("collectionTime")
            );

        if (date === "—") {
            return "—";
        }

        if (!time) {
            return date;
        }

        return `${date} ${time}`;
    }


    /* =====================================================
       CREATE SECTION
    ====================================================== */

    function addSection(sectionData = {}) {

        const section =
            document.createElement("div");

        section.className =
            "report-section-editor";


        section.innerHTML = `

            <div class="section-editor-header">

                <div>

                    <strong>
                        Report Section
                    </strong>

                    <span class="section-editor-number">
                        01
                    </span>

                </div>

                <div>
                    <button
                        type="button"
                        class="duplicate-section-btn"
                        title="Duplicate section"
                        aria-label="Duplicate section"
                    >
                        ⧉
                    </button>

                    <button
                        type="button"
                        class="remove-section-btn"
                        title="Remove section"
                    >
                        ×
                    </button>
                </div>

            </div>


            <div class="section-heading-fields">


                <div class="form-group">

                    <label>
                        Main Heading
                        <small>
                            Optional
                        </small>
                    </label>

                    <input
                        type="text"
                        class="section-heading-input"
                        placeholder="e.g. HAEMATOLOGY"
                        value="${escapeHTML(sectionData.heading || "")}"
                        autocomplete="off"
                    >

                </div>


                <div class="form-group">

                    <label>
                        Sub-Heading
                        <small>
                            Optional
                        </small>
                    </label>

                    <input
                        type="text"
                        class="section-subheading-input"
                        placeholder="e.g. HAEMOGLOBIN"
                        value="${escapeHTML(sectionData.subheading || "")}"
                        autocomplete="off"
                    >

                </div>


            </div>


            <div class="section-result-toolbar">

                <button
                    type="button"
                    class="btn btn-light add-investigation-btn"
                >
                    + Add Test
                </button>

            </div>


            <div class="section-results-wrapper">

                <table class="section-results-editor">

                    <thead>

                        <tr>

                            <th class="editor-test-no">
                                #
                            </th>

                            <th>
                                TEST NAME
                            </th>

                            <th>
                                FLAG
                            </th>

                            <th>
                                VALUE
                            </th>

                            <th>
                                UNIT
                            </th>

                            <th>
                                REFERENCE RANGE
                            </th>

                            <th>
                                INTERPRETATION & REMARKS
                            </th>

                            <th class="editor-action">
                                ACTION
                            </th>

                        </tr>

                    </thead>

                    <tbody class="section-results-body"></tbody>

                </table>

            </div>

            <div class="form-group section-template-remarks-group">
                <label>Template Interpretation &amp; Remarks <small>Appears directly below this template</small></label>
                <textarea class="section-template-remarks" rows="4" placeholder="Enter interpretation or remarks for this test template...">${escapeHTML(sectionData.remarks || "")}</textarea>
            </div>


        `;


        sectionsEditor.appendChild(section);


        const resultsBody =
            section.querySelector(
                ".section-results-body"
            );


        /* =================================================
           ADD INITIAL ROW
        ================================================= */

        if (
            sectionData.results &&
            sectionData.results.length
        ) {

            sectionData.results.forEach(
                result => {

                    addInvestigationRow(
                        resultsBody,
                        result
                    );

                }
            );

        } else {

            addInvestigationRow(
                resultsBody
            );

        }


        /* =================================================
           ADD TEST
        ================================================= */

        section
            .querySelector(
                ".add-investigation-btn"
            )
            .addEventListener(
                "click",
                () => {

                    addInvestigationRow(
                        resultsBody
                    );

                    updateSectionNumbers();

                    generateReport();

                }
            );


        /* =================================================
           REMOVE SECTION
        ================================================= */

        section
            .querySelector(
                ".remove-section-btn"
            )
            .addEventListener(
                "click",
                () => {

                    const sectionCount =
                        sectionsEditor.querySelectorAll(
                            ".report-section-editor"
                        ).length;

                    if (sectionCount <= 1) {

                        alert(
                            "At least one report section is required."
                        );

                        return;
                    }


                    section.remove();

                    updateSectionNumbers();

                    generateReport();

                }
            );


        /* =================================================
           HEADING INPUT EVENTS
        ================================================= */

        section
            .querySelectorAll("input")
            .forEach(input => {

                input.addEventListener(
                    "input",
                    generateReport
                );

            });

        section.querySelector(".section-template-remarks")?.addEventListener("input", generateReport);


        section.querySelector(".section-template-remarks")?.addEventListener("input", generateReport);

        updateSectionNumbers();

    }


    /* =====================================================
       ADD INVESTIGATION ROW
    ====================================================== */

    function addInvestigationRow(
        resultsBody,
        data = {}
    ) {

        const row =
            document.createElement("tr");

        const valueControl = Array.isArray(data.valueOptions)
            ? `<select class="value-input">
                <option value="">Select result</option>
                ${data.valueOptions.map(option => `<option value="${escapeHTML(option)}" ${data.value === option ? "selected" : ""}>${escapeHTML(option)}</option>`).join("")}
              </select>`
            : `<input
                    type="text"
                    class="value-input"
                    placeholder="Value"
                    value="${escapeHTML(data.value || "")}"
                    autocomplete="off"
                >`;

        row.innerHTML = `

            <td class="investigation-number">
                1
            </td>


            <td>

                <input
                    type="text"
                    class="investigation-input"
                    placeholder="Test name"
                    value="${escapeHTML(data.test || "")}"
                    autocomplete="off"
                >

            </td>


            <td>

                <select class="flag-input">

                    <option value="">
                        —
                    </option>

                    <option
                        value="Normal"
                        ${data.flag === "Normal" ? "selected" : ""}
                    >
                        Normal
                    </option>

                    <option
                        value="High"
                        ${data.flag === "High" ? "selected" : ""}
                    >
                        High
                    </option>

                    <option
                        value="Low"
                        ${data.flag === "Low" ? "selected" : ""}
                    >
                        Low
                    </option>

                    <option
                        value="Abnormal"
                        ${data.flag === "Abnormal" ? "selected" : ""}
                    >
                        Abnormal
                    </option>

                </select>

            </td>


            <td>
                ${valueControl}
            </td>


            <td>

                <input
                    type="text"
                    class="unit-input"
                    placeholder="Unit"
                    value="${escapeHTML(data.unit || "")}"
                    autocomplete="off"
                >

            </td>


            <td>

                <input
                    type="text"
                    class="range-input"
                    placeholder="Reference range"
                    value="${escapeHTML(data.range || "")}"
                    autocomplete="off"
                >

            </td>


            <td>
                <textarea
                    class="test-remarks-input"
                    rows="2"
                    placeholder="Optional interpretation / remarks"
                    aria-label="Interpretation and remarks for this test"
                >${escapeHTML(data.remarks || "")}</textarea>
            </td>

            <td>

                <div class="row-action-group">
                    <button type="button" class="row-move-btn move-up-btn" title="Move test up">↑</button>
                    <button type="button" class="row-move-btn move-down-btn" title="Move test down">↓</button>
                    <button type="button" class="remove-investigation-btn" title="Remove test">×</button>
                </div>

            </td>

        `;


        resultsBody.appendChild(row);


        updateInvestigationNumbers(
            resultsBody
        );


        /* =================================================
           REMOVE ROW
        ================================================= */

        row
            .querySelector(
                ".remove-investigation-btn"
            )
            .addEventListener(
                "click",
                () => {

                    const rows =
                        resultsBody.querySelectorAll(
                            "tr"
                        );

                    if (rows.length <= 1) {

                        row
                            .querySelectorAll("input")
                            .forEach(
                                input => {
                                    input.value = "";
                                }
                            );

                        const testRemarksInput = row.querySelector(".test-remarks-input");
                        if (testRemarksInput) testRemarksInput.value = "";

                        row
                            .querySelector(
                                ".flag-input"
                            )
                            .selectedIndex = 0;

                    } else {

                        row.remove();

                    }


                    updateInvestigationNumbers(
                        resultsBody
                    );

                    generateReport();

                }
            );


        /* =================================================
           INPUT EVENTS
        ================================================= */

        row
            .querySelectorAll(
                "input, select, textarea"
            )
            .forEach(element => {

                element.addEventListener(
                    "input",
                    generateReport
                );

                element.addEventListener(
                    "change",
                    generateReport
                );

            });

    }


    /* =====================================================
       UPDATE SECTION NUMBERS
    ====================================================== */

    function updateSectionNumbers() {

        const sections =
            sectionsEditor.querySelectorAll(
                ".report-section-editor"
            );


        sections.forEach(
            (section, index) => {

                const number =
                    section.querySelector(
                        ".section-editor-number"
                    );

                if (number) {

                    number.textContent =
                        String(index + 1)
                            .padStart(2, "0");

                }


                const body =
                    section.querySelector(
                        ".section-results-body"
                    );

                updateInvestigationNumbers(
                    body
                );

            }
        );

    }


    /* =====================================================
       UPDATE TEST NUMBERS
    ====================================================== */

    function updateInvestigationNumbers(
        resultsBody
    ) {

        if (!resultsBody) {
            return;
        }

        const rows =
            resultsBody.querySelectorAll("tr");


        rows.forEach(
            (row, index) => {

                const number =
                    row.querySelector(
                        ".investigation-number"
                    );

                if (number) {

                    number.textContent =
                        index + 1;

                }

            }
        );

    }


    /* =====================================================
       GET ALL SECTIONS
    ====================================================== */

    function getSectionsData() {

        const sections =
            sectionsEditor.querySelectorAll(
                ".report-section-editor"
            );


        const data = [];


        sections.forEach(section => {


            const heading =
                section
                    .querySelector(
                        ".section-heading-input"
                    )
                    ?.value
                    .trim() || "";


            const subheading =
                section
                    .querySelector(
                        ".section-subheading-input"
                    )
                    ?.value
                    .trim() || "";

            const sectionRemarks = section.querySelector(".section-template-remarks")?.value.trim() || "";

            const resultRows =
                section.querySelectorAll(
                    ".section-results-body tr"
                );


            const results = [];


            resultRows.forEach(row => {


                const test =
                    row
                        .querySelector(
                            ".investigation-input"
                        )
                        ?.value
                        .trim() || "";


                const flag =
                    row
                        .querySelector(
                            ".flag-input"
                        )
                        ?.value || "";


                const unit =
                    row
                        .querySelector(
                            ".unit-input"
                        )
                        ?.value
                        .trim() || "";


                const value =
                    row
                        .querySelector(
                            ".value-input"
                        )
                        ?.value
                        .trim() || "";


                const range =
                    row
                        .querySelector(
                            ".range-input"
                        )
                        ?.value
                        .trim() || "";

                const remarks = row.querySelector(".test-remarks-input")?.value.trim() || "";

                if (
                    test ||
                    flag ||
                    unit ||
                    value ||
                    range ||
                    remarks
                ) {

                    results.push({

                        test,
                        flag,
                        unit,
                        value,
                        range,
                        remarks

                    });

                }

            });


            const isVdrlSection = results.length > 0 &&
                results.every(item => /^VDRL$/i.test(String(item.test || "").trim()));
            const isViralScreenSection = results.length > 0 &&
                results.every(item => /^(HIV 1 & 2 Antibodies — Screening|Anti-HCV Antibodies — Screening|HBsAg — Screening)$/i.test(String(item.test || "").trim()));
            const isBloodGroupSection = results.length > 0 &&
                results.every(item => /^Blood Group \(ABO & Rh\)$/i.test(String(item.test || "").trim()));
            section.classList.toggle("vdrl-section", isVdrlSection);
            section.classList.toggle("viral-screen-section", isViralScreenSection);
            section.classList.toggle("blood-group-section", isBloodGroupSection);

            data.push({

                heading,
                subheading,
                remarks: sectionRemarks,
                results

            });

        });


        return data;

    }


    /* =====================================================
       GENERATE REPORT
    ====================================================== */

    function generateReport() {

        // Repair older drafts where the standard VDRL notes were saved in
        // the report-wide Remarks field instead of the VDRL template section.
        const generalRemarksField = document.getElementById("remarks");
        if (generalRemarksField && generalRemarksField.value.trim()) {
            const vdrlSection = Array.from(sectionsEditor.querySelectorAll(".report-section-editor"))
                .find(section => Array.from(section.querySelectorAll(".investigation-input"))
                    .some(input => /^VDRL$/i.test(String(input.value || "").trim())));
            const vdrlRemarksField = vdrlSection?.querySelector(".section-template-remarks");
            const legacyVdrlNotesPattern = /NOTES:\s*FALSE NEGATIVE results may be obtained[\s\S]*?FALSE POSITIVE results may be obtained[\s\S]*?rheumatoid arthritis\.?/i;
            const legacyMatch = generalRemarksField.value.match(legacyVdrlNotesPattern);
            if (vdrlRemarksField && legacyMatch) {
                const existingVdrlRemarks = vdrlRemarksField.value.trim();
                if (!existingVdrlRemarks) vdrlRemarksField.value = legacyMatch[0].trim();
                generalRemarksField.value = generalRemarksField.value
                    .replace(legacyVdrlNotesPattern, "")
                    .replace(/^\s+|\s+$/g, "");
            }
        }

        // Move legacy OGTT interpretation from report-wide Remarks into its test template.
        if (generalRemarksField && generalRemarksField.value.trim()) {
            const legacyOgttPattern = /^\s*INTERPRETATION\s*[\s\S]*Impaired fasting glucose[\s\S]*Impaired glucose tolerance[\s\S]*$/i;
            const legacyOgttMatch = generalRemarksField.value.match(legacyOgttPattern);
            if (legacyOgttMatch) {
                const ogttSection = Array.from(sectionsEditor.querySelectorAll(".report-section-editor"))
                    .find(section => Array.from(section.querySelectorAll(".investigation-input"))
                        .some(input => /^OGTT$/i.test(String(input.value || "").trim())));
                const ogttRemarksField = ogttSection?.querySelector(".section-template-remarks");
                if (ogttRemarksField) {
                    const current = ogttRemarksField.value.trim();
                    if (!current || !/Impaired fasting glucose/i.test(current)) {
                        ogttRemarksField.value = legacyOgttMatch[0].trim();
                    }
                    generalRemarksField.value = generalRemarksField.value
                        .replace(legacyOgttPattern, "")
                        .replace(/^\s+|\s+$/g, "");
                }
            }
        }

        /* =================================================
           PATIENT
        ================================================== */

        setText(
            "previewPatientName",
            getValue("patientName")
        );

        setText(
            "previewPatientId",
            getValue("patientId")
        );


        const calculatedAgeText = getValue("dateOfBirth")
            ? syncAgeFromDateOfBirth()
            : getValue("age");

        setText(
            "previewAgeGender",
            [
                calculatedAgeText,
                getValue("gender")
            ]
                .filter(Boolean)
                .join(" / ")
        );

        const dateOfBirth = getValue("dateOfBirth");
        setText(
            "previewDateOfBirth",
            formatDate(dateOfBirth)
        );

        const dateOfBirthPreview = document.getElementById("previewDateOfBirth");
        const dateOfBirthRow = dateOfBirthPreview?.closest(".patient-row");
        if (dateOfBirthRow) {
            dateOfBirthRow.style.display = dateOfBirth ? "" : "none";
        }


        setText(
            "previewMobile",
            getValue("mobile")
        );


        setText(
            "previewSampleId",
            getValue("sampleId")
        );


        setText(
            "previewDoctor",
            getValue("refDoctor")
        );


        setText(
            "previewDepartment",
            getValue("department")
        );


        setText(
            "previewReportDate",
            formatDate(
                getValue("reportDate")
            )
        );

        // Do not print patient-detail labels or placeholder dashes when a
        // corresponding optional field has not been entered.
        [
            "previewPatientName",
            "previewPatientId",
            "previewAgeGender",
            "previewDateOfBirth",
            "previewMobile",
            "previewSampleId",
            "previewDoctor",
            "previewDepartment",
            "previewReportDate"
        ].forEach(id => {
            const valueElement = document.getElementById(id);
            const row = valueElement?.closest(".patient-row");
            if (!row) return;
            const value = String(valueElement.textContent || "").trim();
            row.style.display = value && value !== "—" && value !== "-" ? "" : "none";
        });

        const patientDetailsBox = document.querySelector("#printArea > .patient-details-box");
        if (patientDetailsBox) {
            const hasPatientDetails = Array.from(patientDetailsBox.querySelectorAll(".patient-row"))
                .some(row => row.style.display !== "none");
            patientDetailsBox.style.display = hasPatientDetails ? "" : "none";
        }

        /* =================================================
           SPECIMEN
        ================================================== */

        const specimen =
            getValue("specimen");

        const clinicalHistory =
            getValue("clinicalHistory");

        setText(
            "previewSpecimen",
            specimen
        );


        setText(
            "previewCollection",
            formatCollection()
        );


        setText(
            "previewClinicalHistory",
            clinicalHistory
        );


        const clinicalBox =
            document.getElementById(
                "clinicalHistoryPreviewBox"
            );


        if (clinicalBox) {
            clinicalBox.style.display = clinicalHistory ? "" : "none";
        }

        // Hide empty specimen/collection rows and the whole specimen panel
        // when none of its optional details are supplied.
        const specimenBox = document.getElementById("specimenBox");
        if (specimenBox) {
            const specimenRows = Array.from(specimenBox.children);
            specimenRows.forEach(row => {
                const value = row.querySelector("span");
                const text = String(value?.textContent || "").trim();
                row.style.display = text && text !== "—" && text !== "-" ? "" : "none";
            });
            specimenBox.style.display = specimenRows.some(row => row.style.display !== "none") ? "" : "none";
        }

        /* =================================================
           METHOD
        ================================================== */

        const method =
            getValue("method");


        setText(
            "previewMethod",
            ""
        );


        const methodBox =
            document.getElementById(
                "methodPreviewBox"
            );


        if (methodBox) {
            methodBox.style.display = "none";
        }


        /* =================================================
           SECTIONS
        ================================================== */

        const sections =
            getSectionsData();

        // When a report contains exactly one test, keep its complete section
        // (test result plus its template interpretation/remarks) on one page.
        const reportTestCount = sections.reduce(
            (total, section) => total + (Array.isArray(section.results) ? section.results.length : 0),
            0
        );
        previewSections.classList.toggle("single-test-report", reportTestCount === 1);

        previewSections.innerHTML =
            "";


        sections.forEach(
            (section, sectionIndex) => {


                /*
                   Don't print completely empty sections.
                */

                if (
                    !section.heading &&
                    !section.subheading &&
                    section.results.length === 0
                ) {

                    return;

                }


                const sectionElement =
                    document.createElement("div");

                sectionElement.className =
                    "report-section";

                if (
                    section.results.length === 1 &&
                    /^VDRL$/i.test(String(section.results[0].test || "").trim()) &&
                    String(section.remarks || "").trim()
                ) {
                    // Keep VDRL result and its own interpretation together even
                    // when the report contains other investigations as well.
                    sectionElement.classList.add("vdrl-single-test-with-interpretation");
                }
                if (
                    section.results.some(result => /^OGTT$/i.test(String(result.test || "").trim())) &&
                    String(section.remarks || "").trim()
                ) {
                    // Keep OGTT results and the complete interpretation table together.
                    sectionElement.classList.add("ogtt-with-interpretation");
                }


                /* =========================================
                   MAIN HEADING
                   OPTIONAL
                ========================================== */

                if (section.heading) {

                    const heading =
                        document.createElement(
                            "div"
                        );

                    heading.className =
                        "report-main-heading";

                    heading.textContent =
                        section.heading.toUpperCase();

                    sectionElement.appendChild(
                        heading
                    );

                }


                /* =========================================
                   SUB HEADING
                   OPTIONAL
                ========================================== */

                if (section.subheading) {

                    const subheading =
                        document.createElement(
                            "div"
                        );

                    subheading.className =
                        "report-sub-heading";

                    subheading.textContent =
                        section.subheading.toUpperCase();

                    sectionElement.appendChild(
                        subheading
                    );

                }


                /* =========================================
                   RESULTS TABLE
                ========================================== */

                if (
                    section.results.length > 0
                ) {

                    const wrapper =
                        document.createElement(
                            "div"
                        );

                    wrapper.className =
                        "report-table-wrapper";


                    const table =
                        document.createElement(
                            "table"
                        );

                    table.className =
                        "report-table";

                    const isVdrlTable = section.results.length > 0 &&
                        section.results.every(item => /^VDRL$/i.test(String(item.test || "").trim()));
                    const isViralScreenTable = section.results.length > 0 &&
                        section.results.every(item => /^(HIV 1 & 2 Antibodies — Screening|Anti-HCV Antibodies — Screening|HBsAg — Screening)$/i.test(String(item.test || "").trim()));
                    const isBloodGroupTable = section.results.length > 0 &&
                        section.results.every(item => /^Blood Group \(ABO & Rh\)$/i.test(String(item.test || "").trim()));
                    if (isVdrlTable) table.classList.add("vdrl-report-table");
                    if (isViralScreenTable) table.classList.add("viral-screen-report-table", "vdrl-report-table");
                    if (isBloodGroupTable) table.classList.add("blood-group-report-table");


                    // Show the FLAG column only when at least one result has a flag.
                    const showFlagColumn = section.results.some(
                        item => String(item.flag || "").trim() !== ""
                    );

                    const reportColumnWidths = showFlagColumn
                        ? ["5%", "31%", "9%", "16%", "13%", "26%"]
                        : ["5%", "36%", "16%", "15%", "28%"];
                    const reportColumnClasses = showFlagColumn
                        ? ["report-col-number", "report-col-name", "report-col-flag", "report-col-value", "report-col-unit", "report-col-range"]
                        : ["report-col-number", "report-col-name", "report-col-value", "report-col-unit", "report-col-range"];

                    table.innerHTML = `

                        <colgroup>
                            ${reportColumnClasses.map((className, index) =>
                                '<col class="' + className + '" style="width:' + reportColumnWidths[index] + '">'
                            ).join("")}
                        </colgroup>

                        <thead>

                            <tr>

                                <th class="report-no">
                                    #
                                </th>

                                <th class="report-name">
                                    TEST NAME
                                </th>

                                ${showFlagColumn ? '<th class="report-flag">FLAG</th>' : ""}

                                <th class="report-result">
                                    VALUE
                                </th>

                                <th class="report-unit">
                                    UNIT
                                </th>

                                <th class="report-range">
                                    REFERENCE RANGE
                                </th>

                            </tr>

                        </thead>

                        <tbody></tbody>

                    `;


                    const tbody =
                        table.querySelector(
                            "tbody"
                        );


                    section.results.forEach(
                        (item, index) => {

                            const row =
                                document.createElement(
                                    "tr"
                                );


                            let flagClass =
                                "";


                            if (
                                item.flag ===
                                "Normal"
                            ) {

                                flagClass =
                                    "flag-normal";

                            }


                            if (
                                item.flag ===
                                "High"
                            ) {

                                flagClass =
                                    "flag-high";

                            }


                            if (
                                item.flag ===
                                "Low"
                            ) {

                                flagClass =
                                    "flag-low";

                            }


                            if (
                                item.flag ===
                                "Abnormal"
                            ) {

                                flagClass =
                                    "flag-abnormal";

                            }


                            row.innerHTML = `

                                <td class="report-number-cell">
                                    ${index + 1}
                                </td>

                                <td class="test-name-cell">
                                    ${escapeHTML(item.test)}
                                </td>

                                ${showFlagColumn ? `<td class="${flagClass} report-flag-cell">${escapeHTML(item.flag)}</td>` : ""}

                                <td class="result-value">
                                    ${escapeHTML(item.value)}
                                </td>

                                <td class="report-unit-cell">
                                    ${escapeHTML(item.unit)}
                                </td>

                                <td class="report-range-cell">
                                    ${escapeHTML(item.range)}
                                </td>

                            `;


                            tbody.appendChild(row);

                            const testRemarks = String(item.remarks || "")
                                .replace(/\r\n?/g, "\n")
                                .replace(/\n[\t ]*\n+/g, "\n")
                                .trim();
                            if (testRemarks && !isVdrlTable) {
                                const remarksRow = document.createElement("tr");
                                remarksRow.className = "test-remarks-report-row";
                                const columnCount = showFlagColumn ? 6 : 5;
                                remarksRow.innerHTML = '<td colspan="' + columnCount + '" class="test-remarks-report-cell"><strong>Interpretation &amp; Remarks:</strong> ' + escapeHTML(testRemarks).replace(/\\n/g, "<br>") + "</td>";
                                tbody.appendChild(remarksRow);
                            }

                            // Add the Vitamin B12 interpretation guide directly below this test only.
                            if (/vitamin\s*b\s*12|cyanocobalamin/i.test(String(item.test || ""))) {
                                const guideRow = document.createElement("tr");
                                guideRow.className = "b12-interpretation-row";
                                const guideColspan = showFlagColumn ? 6 : 5;
                                guideRow.innerHTML = `
                                    <td colspan="${guideColspan}" class="b12-interpretation-cell">
                                        <div class="b12-guide-title">INTERPRETATION</div>
                                        <div class="b12-guide-intro">
                                            <strong>Vitamin B12</strong>, also known as Cyanocobalamin in its synthetic form, is an essential water-soluble vitamin that plays a key role in:
                                            <ul>
                                                <li>Red blood cell production — helps prevent megaloblastic anemia</li>
                                                <li>Nervous system health — maintains the myelin sheath around nerves</li>
                                                <li>DNA synthesis — vital for cell division</li>
                                                <li>Energy metabolism — helps convert food into energy</li>
                                            </ul>
                                        </div>
                                        <div class="b12-guide-columns">
                                            <div>
                                                <strong>Deficiency symptoms</strong>
                                                <ul>
                                                    <li>Fatigue and weakness</li>
                                                    <li>Numbness or tingling in hands/feet</li>
                                                    <li>Memory issues or confusion</li>
                                                    <li>Glossitis (inflamed tongue)</li>
                                                    <li>Megaloblastic anemia</li>
                                                </ul>
                                            </div>
                                            <div>
                                                <strong>Sources</strong>
                                                <ul>
                                                    <li>Animal-based foods: meat (especially liver), fish, eggs, dairy</li>
                                                    <li>Fortified foods: cereals, plant milks, nutritional yeast</li>
                                                    <li>Supplements: tablets, injections, sublingual drops</li>
                                                </ul>
                                            </div>
                                        </div>
                                        <table class="b12-level-table">
                                            <thead><tr><th>Level (pg/mL)</th><th>Status</th><th>Possible effects / clinical significance</th></tr></thead>
                                            <tbody>
                                                <tr class="b12-level-deficient"><td>&lt;145</td><td>Deficient</td><td>Below the supplied laboratory reference interval.</td></tr>
                                                <tr class="b12-level-borderline"><td>145–179</td><td>Indeterminate</td><td>Indeterminate range according to the supplied laboratory reference interval.</td></tr>
                                                <tr class="b12-level-lownormal"><td>180–914</td><td>Normal</td><td>Within the supplied laboratory reference interval.</td></tr>
                                                <tr class="b12-level-high"><td>&gt;914</td><td>Hypercobalaminemia</td><td>Elevated Vitamin B12; interpret with clinical context and supplementation history.</td></tr>
                                            </tbody>
                                        </table>
                                        <div class="b12-guide-note">Interpret results alongside the laboratory reference interval, symptoms, and clinical context. This guide is informational and does not replace clinical assessment.</div>
                                    </td>
                                `;
                                tbody.appendChild(guideRow);
                            }

                        }
                    );


                    wrapper.appendChild(
                        table
                    );


                    sectionElement.appendChild(
                        wrapper
                    );

                }

                if (section.remarks) {
                    const interpretation = document.createElement("div");
                    interpretation.className = "template-interpretation";
                    const isOgttSection = section.results.some(result =>
                        /^OGTT$/i.test(String(result.test || "").trim())
                    );
                    if (isOgttSection) {
                        const noteText = (section.remarks.split(/\bNOTE:\s*/i)[1] || "")
                            .trim()
                            .replace(/\n{2,}/g, "\n\n");
                        const rows = [
                            ["Normal", "70–100", "70–140"],
                            ["Impaired fasting glucose", "101–125", "70–140"],
                            ["Impaired glucose tolerance", "70–100", "141–199"],
                            ["Pre-diabetes", "101–125", "141–199"],
                            ["Diabetes mellitus", "≥126", "≥200"]
                        ];
                        interpretation.innerHTML = `
                            <div class="ogtt-interpretation">
                                <div class="ogtt-interpretation-title">INTERPRETATION</div>
                                <div class="ogtt-table-wrap">
                                    <table class="ogtt-interpretation-table">
                                        <thead><tr>
                                            <th scope="col">STATUS</th>
                                            <th scope="col">FASTING PLASMA GLUCOSE<br>(mg/dL)</th>
                                            <th scope="col">2-HOUR POST-75 g GLUCOSE LOAD<br>(mg/dL)</th>
                                        </tr></thead>
                                        <tbody>${rows.map(row => `
                                            <tr><td>${escapeHTML(row[0])}</td><td>${escapeHTML(row[1])}</td><td>${escapeHTML(row[2])}</td></tr>
                                        `).join("")}</tbody>
                                    </table>
                                </div>
                                <div class="ogtt-note"><strong>NOTE:</strong> ${escapeHTML(noteText.replace(/\s*\n\s*/g, " ").replace(/\s{2,}/g, " ").trim())}</div>
                            </div>`;
                    } else {
                        const body = document.createElement("div");
                        body.className = "template-interpretation-content";
                        body.textContent = section.remarks;
                        interpretation.appendChild(body);
                    }
                    sectionElement.appendChild(interpretation);
                }


                previewSections.appendChild(
                    sectionElement
                );

            }
        );


        /* =================================================
           REMARKS
        ================================================== */

        const remarks =
            getValue("remarks");


        const remarksBox =
            document.getElementById(
                "previewRemarksBox"
            );


        if (remarks) {

            remarksBox.style.display = "";

            const previewRemarks = document.getElementById("previewRemarks");
            const isOgttInterpretation =
                /^\s*INTERPRETATION\s*$/im.test(remarks) &&
                /Impaired fasting glucose/i.test(remarks) &&
                /Impaired glucose tolerance/i.test(remarks);

            if (previewRemarks && isOgttInterpretation) {
                // Keep both OGTT notes, including the non-pregnant-adult qualification.
                const noteText = (remarks.split(/\bNOTE:\s*/i)[1] || "")
                    .trim()
                    .replace(/\n{2,}/g, "\n\n");

                const rows = [
                    ["Normal", "70–100", "70–140"],
                    ["Impaired fasting glucose", "101–125", "70–140"],
                    ["Impaired glucose tolerance", "70–100", "141–199"],
                    ["Pre-diabetes", "101–125", "141–199"],
                    ["Diabetes mellitus", "≥126", "≥200"]
                ];

                previewRemarks.innerHTML = `
                    <div class="ogtt-interpretation">
                        <div class="ogtt-interpretation-title">INTERPRETATION</div>
                        <div class="ogtt-table-wrap">
                            <table class="ogtt-interpretation-table">
                                <thead>
                                    <tr>
                                        <th scope="col">STATUS</th>
                                        <th scope="col">FASTING PLASMA GLUCOSE<br>(mg/dL)</th>
                                        <th scope="col">2-HOUR POST-75 g GLUCOSE LOAD<br>(mg/dL)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${rows.map(row => `
                                        <tr>
                                            <td>${escapeHTML(row[0])}</td>
                                            <td>${escapeHTML(row[1])}</td>
                                            <td>${escapeHTML(row[2])}</td>
                                        </tr>
                                    `).join("")}
                                </tbody>
                            </table>
                        </div>
                        <div class="ogtt-note"><strong>NOTE:</strong> ${escapeHTML(noteText.replace(/\s*\n\s*/g, " ").replace(/\s{2,}/g, " ").trim())}</div>
                    </div>
                `;
            } else {
                setText("previewRemarks", remarks.replace(/\r\n/g, "\n").replace(/\n[\t ]*\n+/g, "\n"));
            }

        } else {

            remarksBox.style.display =
                "none";

        }

    }


    /* =====================================================
       CBC TEMPLATE — 19 PARAMETERS
       Reference intervals supplied for the user's report format.
    ====================================================== */

    function loadCBCTemplate() {
        sectionsEditor.innerHTML = "";

        addSection({
            heading: "HAEMATOLOGY",
            subheading: "COMPLETE BLOOD COUNT (CBC)",
            results: [
                { test: "WBC", value: "", flag: "", unit: "×10³/µL", range: "4.0–10.0 ×10³/µL" },
                { test: "Lymph#", value: "", flag: "", unit: "×10³/µL", range: "1.0–4.0 ×10³/µL" },
                { test: "Mid#", value: "", flag: "", unit: "×10³/µL", range: "0.1–1.2 ×10³/µL" },
                { test: "Gran#", value: "", flag: "", unit: "×10³/µL", range: "1.5–7.0 ×10³/µL" },
                { test: "Lymph%", value: "", flag: "", unit: "%", range: "20.0–40.0 %" },
                { test: "Mid%", value: "", flag: "", unit: "%", range: "3.0–14.0 %" },
                { test: "Gran%", value: "", flag: "", unit: "%", range: "50.0–70.0 %" },
                { test: "HGB", value: "", flag: "", unit: "g/dL", range: "11.0–15.0 g/dL" },
                { test: "RBC", value: "", flag: "", unit: "million/µL", range: "3.50–5.0 million/µL" },
                { test: "HCT", value: "", flag: "", unit: "%", range: "37.0–47.0 %" },
                { test: "MCV", value: "", flag: "", unit: "fL", range: "80.0–100.0 fL" },
                { test: "MCH", value: "", flag: "", unit: "pg", range: "27.0–34.0 pg" },
                { test: "MCHC", value: "", flag: "", unit: "g/dL", range: "32.0–36.0 g/dL" },
                { test: "RDW-CV", value: "", flag: "", unit: "%", range: "11.0–16.0 %" },
                { test: "RDW-SD", value: "", flag: "", unit: "fL", range: "35.0–56.0 fL" },
                { test: "PLT", value: "", flag: "", unit: "×10³/µL", range: "150–450 ×10³/µL" },
                { test: "MPV", value: "", flag: "", unit: "fL", range: "6.5–12.0 fL" },
                { test: "PDW", value: "", flag: "", unit: "%", range: "9.0–17.0 %" },
                { test: "PCT", value: "", flag: "", unit: "%", range: "0.108–0.282 %" }
            ]
        });

        generateReport();
        showToast("CBC template loaded — 19 parameters");
    }


    /* =====================================================
       QUICK TEMPLATE LIBRARY
    ====================================================== */

    function loadQuickTemplate(type) {

        // Add selected templates to the current report without removing existing sections.
        if (Array.isArray(type)) {
            const selectedTypes = [...new Set(type)].filter(Boolean);
            if (!selectedTypes.length) {
                showToast("Select at least one template");
                return;
            }

            // Preserve meaningful existing sections, but discard the untouched blank starter section.
            const hasExistingContent = getSectionsData().some(section =>
                section.heading || section.subheading || section.results.length > 0
            );
            const combinedSections = [];
            if (hasExistingContent) {
                while (sectionsEditor.firstElementChild) {
                    combinedSections.push(sectionsEditor.removeChild(sectionsEditor.firstElementChild));
                }
            } else {
                sectionsEditor.innerHTML = "";
            }

            selectedTypes.forEach(selectedType => {
                loadQuickTemplate(selectedType);

                // Detach each newly created section so the next template can be loaded safely.
                while (sectionsEditor.firstElementChild) {
                    combinedSections.push(sectionsEditor.removeChild(sectionsEditor.firstElementChild));
                }
            });

            combinedSections.forEach(section => sectionsEditor.appendChild(section));
            updateSectionNumbers();
            generateReport();
            showToast(selectedTypes.length + " template(s) added");
            return;
        }

        const templates = {

            lft: {
                heading: "BIOCHEMISTRY",
                subheading: "LIVER FUNCTION TEST",
                results: [
                    {test:"Total Bilirubin",unit:"mg/dL",range:"0.2–1.2"},
                    {test:"Direct Bilirubin",unit:"mg/dL",range:"0.0–0.3"},
                    {test:"Indirect Bilirubin",unit:"mg/dL",range:"0.2–0.9"},
                    {test:"AST (SGOT)",unit:"U/L",range:"5–40"},
                    {test:"ALT (SGPT)",unit:"U/L",range:"7–56"},
                    {test:"Alkaline Phosphatase",unit:"U/L",range:"44–147"},
                    {test:"Total Protein",unit:"g/dL",range:"6.0–8.3"},
                    {test:"Albumin",unit:"g/dL",range:"3.5–5.0"},
                    {test:"Globulin",unit:"g/dL",range:"2.0–3.5"}
                ]
            },

            kft: {
                heading: "BIOCHEMISTRY",
                subheading: "KIDNEY FUNCTION TEST",
                results: [
                    {test:"Blood Urea",unit:"mg/dL",range:"15–45"},
                    {test:"Serum Creatinine",unit:"mg/dL",range:"0.6–1.3"},
                    {test:"Uric Acid",unit:"mg/dL",range:"3.5–7.2"},
                    {test:"Sodium",unit:"mmol/L",range:"135–145"},
                    {test:"Potassium",unit:"mmol/L",range:"3.5–5.1"},
                    {test:"Chloride",unit:"mmol/L",range:"98–106"}
                ]
            },

            lipid: {
                heading: "BIOCHEMISTRY",
                subheading: "LIPID PROFILE",
                results: [
                    {test:"Total Cholesterol",unit:"mg/dL",range:"Desirable: <200"},
                    {test:"Triglycerides",unit:"mg/dL",range:"Normal: <150"},
                    {test:"HDL Cholesterol",unit:"mg/dL",range:">40"},
                    {test:"LDL Cholesterol",unit:"mg/dL",range:"Optimal: <100"},
                    {test:"VLDL Cholesterol",unit:"mg/dL",range:"5–40"},
                    {test:"TC / HDL Ratio",unit:"Ratio",range:"<5.0"}
                ]
            },

            thyroid: {
                heading: "ENDOCRINOLOGY",
                subheading: "THYROID PROFILE",
                results: [
                    {test:"T3",unit:"ng/mL",range:"0.8–2.0"},
                    {test:"T4",unit:"µg/dL",range:"5.0–12.0"},
                    {test:"TSH",unit:"µIU/mL",range:"0.4–4.0"}
                ]
            },

            urine: {
                heading: "CLINICAL PATHOLOGY",
                subheading: "URINE ROUTINE / MICROSCOPY",
                results: [
                    {test:"Colour",unit:"",range:"Pale yellow"},
                    {test:"Appearance",unit:"",range:"Clear"},
                    {test:"Specific Gravity",unit:"",range:"1.005–1.030"},
                    {test:"pH",unit:"",range:"4.5–8.0"},
                    {test:"Protein",unit:"",range:"Negative"},
                    {test:"Glucose",unit:"",range:"Negative"},
                    {test:"Ketone",unit:"",range:"Negative"},
                    {test:"Bilirubin",unit:"",range:"Negative"},
                    {test:"Urobilinogen",unit:"",range:"Normal"},
                    {test:"RBC",unit:"/HPF",range:"0–2"},
                    {test:"Pus Cells",unit:"/HPF",range:"0–5"},
                    {test:"Epithelial Cells",unit:"/HPF",range:"Few"},
                    {test:"Casts",unit:"/LPF",range:"Nil"},
                    {test:"Crystals",unit:"",range:"Nil"},
                    {test:"Bacteria",unit:"",range:"Nil"}
                ]
            },

            fpg: {
                heading: "BIOCHEMISTRY",
                subheading: "FASTING PLASMA GLUCOSE",
                results: [
                    {
                        test: "Fasting Plasma Glucose",
                        value: "",
                        unit: "mg/dL",
                        range: "70–99: Normal; 100–125: Prediabetes; ≥126: Diabetes*"
                    }
                ]
            },

            ppg: {
                heading: "BIOCHEMISTRY",
                subheading: "POST-PRANDIAL PLASMA GLUCOSE (2 HOURS)",
                results: [
                    {test: "Plasma Glucose — 2 Hours Post-Prandial", value: "", unit: "mg/dL", range: "Use the laboratory-validated reference interval"}
                ]
            },

            rbs: {
                heading: "BIOCHEMISTRY",
                subheading: "RANDOM BLOOD GLUCOSE",
                results: [
                    {test: "Random Plasma Glucose", value: "", unit: "mg/dL", range: "Interpret with symptoms and clinical context; use laboratory-validated decision limits"}
                ]
            },

            ogtt: {
                heading: "BIOCHEMISTRY",
                subheading: "GLUCOSE TOLERANCE TEST, ORAL (OGTT)",
                results: [
                    {
                        test: "Glucose Fasting",
                        value: "",
                        unit: "mg/dL",
                        range: "70–100"
                    },
                    {
                        test: "Glucose 2 hrs Post Load (75 g)",
                        value: "",
                        unit: "mg/dL",
                        range: "70–140"
                    }
                ]
            },

            calcium: {
                heading: "BIOCHEMISTRY",
                subheading: "SERUM CALCIUM",
                results: [
                    {
                        test: "Calcium, Serum (Method: Arsenazo)",
                        value: "",
                        unit: "mg/dL",
                        range: "8.8–10.6"
                    }
                ]
            },

            b12: {
                heading: "BIOCHEMISTRY",
                subheading: "VITAMIN B12 (CYANOCOBALAMIN)",
                results: [
                    {
                        test: "Vitamin B12 (Cyanocobalamin)",
                        value: "",
                        unit: "pg/mL",
                        range: "< 145 - Deficient\\n> 914 - Hypercobalaminemia\\n180–914: Normal\\n145–179: Indeterminate"
                    }
                ]
            },

            bloodGroup: {
                heading: "SEROLOGY",
                subheading: "BLOOD GROUP (ABO & Rh TYPING)",
                results: [
                    {
                        test: "Blood Group (ABO & Rh)",
                        value: "",
                        valueOptions: ["A RH Positive", "A RH Negative", "B RH Positive", "B RH Negative", "AB RH Positive", "AB RH Negative", "O RH Positive", "O RH Negative"],
                        unit: "",
                        range: ""
                    }
                ]
            },

            widal: {
                heading: "SEROLOGY",
                subheading: "WIDAL TEST",
                results: [
                    {test: "Salmonella typhi O (TO)", value: "", unit: "Titre", range: "Use laboratory-validated reference titre"},
                    {test: "Salmonella typhi H (TH)", value: "", unit: "Titre", range: "Use laboratory-validated reference titre"},
                    {test: "Salmonella paratyphi A (AH)", value: "", unit: "Titre", range: "Use laboratory-validated reference titre"},
                    {test: "Salmonella paratyphi B (BH)", value: "", unit: "Titre", range: "Use laboratory-validated reference titre"}
                ],
                remarks: "Widal test results must be interpreted with clinical findings, local background titres, vaccination and exposure history, and the laboratory's validated cut-off. A single titre is not sufficient by itself to establish or exclude enteric fever. Paired sera demonstrating a significant rise in titre may be more informative. Correlate clinically and consider culture or other recommended diagnostic testing."
            },

            vdrl: {
                heading: "SEROLOGY",
                subheading: "VDRL (VENEREAL DISEASE RESEARCH LABORATORY)",
                results: [
                    {
                        test: "VDRL",
                        value: "",
                        valueOptions: ["Non-reactive", "Reactive"],
                        unit: "",
                        range: ""
                    }
                ]
            },

            hiv: {
                heading: "SEROLOGY",
                subheading: "HIV 1 & 2 ANTIBODY SCREENING",
                results: [
                    {test: "HIV 1 & 2 Antibodies — Screening", value: "", valueOptions: ["Non-reactive", "Reactive"], unit: "", range: ""}
                ],
                remarks: "Screening test only. A reactive screening result must be evaluated using the current national HIV testing algorithm and the required additional tests before a diagnosis is made. A non-reactive result may not exclude very recent infection during the window period; repeat testing may be advised according to exposure history and clinical guidance."
            },

            hcv: {
                heading: "SEROLOGY",
                subheading: "ANTI-HCV (HEPATITIS C VIRUS) SCREENING",
                results: [
                    {test: "Anti-HCV Antibodies — Screening", value: "", valueOptions: ["Non-reactive", "Reactive"], unit: "", range: ""}
                ],
                remarks: "A reactive anti-HCV screening result indicates antibody detection and does not by itself establish current active infection. Confirm current infection with HCV RNA testing as clinically indicated. A non-reactive result may not exclude very recent infection; interpret with exposure history and clinical findings."
            },

            hbsag: {
                heading: "SEROLOGY",
                subheading: "HEPATITIS B SURFACE ANTIGEN (HBsAg) SCREENING",
                results: [
                    {test: "HBsAg — Screening", value: "", valueOptions: ["Non-reactive", "Reactive"], unit: "", range: ""}
                ],
                remarks: "A reactive screening result requires confirmation or supplemental testing according to the assay manufacturer's instructions and the laboratory's validated procedure. Interpret with clinical findings and other hepatitis B markers. A non-reactive result does not exclude very early infection during the window period."
            },


            esr: {
                heading: "HAEMATOLOGY", subheading: "ERYTHROCYTE SEDIMENTATION RATE (ESR)",
                results: [{test:"ESR (1st Hour)",value:"",unit:"mm/hr",range:"Use age-, sex- and method-specific laboratory reference interval"}]
            },
            hba1c: {
                heading: "BIOCHEMISTRY", subheading: "GLYCATED HAEMOGLOBIN (HbA1c)",
                results: [{test:"HbA1c",value:"",unit:"%",range:"Use NGSP/IFCC-aligned laboratory interpretation"}]
            },
            peripheralSmear: {
                heading: "HAEMATOLOGY", subheading: "PERIPHERAL BLOOD SMEAR (PBS)",
                results: [
                    {test:"RBC Morphology",value:"",unit:"",range:""},
                    {test:"WBC Morphology",value:"",unit:"",range:""},
                    {test:"Platelets",value:"",unit:"",range:""},
                    {test:"Haemoparasites",value:"",unit:"",range:""},
                    {test:"Impression",value:"",unit:"",range:""}
                ]
            },
            reticulocyte: {
                heading: "HAEMATOLOGY", subheading: "RETICULOCYTE COUNT",
                results: [{test:"Reticulocyte Count",value:"",unit:"%",range:"Use age-specific laboratory reference interval"}]
            },
            coagulation: {
                heading: "HAEMATOLOGY", subheading: "COAGULATION PROFILE",
                results: [
                    {test:"Prothrombin Time (PT)",value:"",unit:"seconds",range:"Use reagent/instrument-specific interval"},
                    {test:"Control PT",value:"",unit:"seconds",range:""},
                    {test:"INR",value:"",unit:"",range:""},
                    {test:"APTT",value:"",unit:"seconds",range:"Use reagent/instrument-specific interval"},
                    {test:"Control APTT",value:"",unit:"seconds",range:""}
                ]
            },
            bloodFilm: {
                heading: "HAEMATOLOGY", subheading: "MALARIAL PARASITE / BLOOD FILM",
                results: [
                    {test:"Thick Film",value:"",unit:"",range:""},
                    {test:"Thin Film",value:"",unit:"",range:""},
                    {test:"Species / Parasite Identification",value:"",unit:"",range:""},
                    {test:"Parasite Density",value:"",unit:"",range:""}
                ]
            },
            ironProfile: {
                heading: "BIOCHEMISTRY", subheading: "IRON PROFILE",
                results: [
                    {test:"Serum Iron",value:"",unit:"µg/dL",range:"Use laboratory-validated interval"},
                    {test:"TIBC",value:"",unit:"µg/dL",range:"Use laboratory-validated interval"},
                    {test:"Transferrin Saturation",value:"",unit:"%",range:""},
                    {test:"Ferritin",value:"",unit:"ng/mL",range:"Use age- and sex-specific interval"}
                ]
            },
            ferritin: {
                heading: "BIOCHEMISTRY", subheading: "SERUM FERRITIN",
                results: [{test:"Ferritin",value:"",unit:"ng/mL",range:"Use age- and sex-specific laboratory reference interval"}]
            },
            electrolytes: {
                heading: "BIOCHEMISTRY", subheading: "SERUM ELECTROLYTES",
                results: [
                    {test:"Sodium",value:"",unit:"mmol/L",range:"Use laboratory-validated interval"},
                    {test:"Potassium",value:"",unit:"mmol/L",range:"Use laboratory-validated interval"},
                    {test:"Chloride",value:"",unit:"mmol/L",range:"Use laboratory-validated interval"},
                    {test:"Bicarbonate / Total CO₂",value:"",unit:"mmol/L",range:"Use laboratory-validated interval"}
                ]
            },
            magnesium: {
                heading: "BIOCHEMISTRY", subheading: "SERUM MAGNESIUM",
                results: [{test:"Magnesium",value:"",unit:"mg/dL",range:"Use laboratory-validated interval"}]
            },
            phosphorus: {
                heading: "BIOCHEMISTRY", subheading: "SERUM PHOSPHORUS",
                results: [{test:"Inorganic Phosphorus",value:"",unit:"mg/dL",range:"Use age-specific laboratory reference interval"}]
            },
            amylase: {
                heading: "BIOCHEMISTRY", subheading: "SERUM AMYLASE",
                results: [{test:"Amylase",value:"",unit:"U/L",range:"Use method-specific laboratory reference interval"}]
            },
            lipase: {
                heading: "BIOCHEMISTRY", subheading: "SERUM LIPASE",
                results: [{test:"Lipase",value:"",unit:"U/L",range:"Use method-specific laboratory reference interval"}]
            },
            crp: {
                heading: "IMMUNOLOGY", subheading: "C-REACTIVE PROTEIN (CRP)",
                results: [{test:"C-Reactive Protein",value:"",unit:"mg/L",range:"Use assay-specific laboratory reference interval"}]
            },
            hsCrp: {
                heading: "IMMUNOLOGY", subheading: "HIGH-SENSITIVITY C-REACTIVE PROTEIN (hs-CRP)",
                results: [{test:"hs-CRP",value:"",unit:"mg/L",range:"Use validated cardiovascular risk guidance and assay interval"}]
            },
            aso: {
                heading: "IMMUNOLOGY", subheading: "ASO (ANTI-STREPTOLYSIN O) titre",
                results: [{test:"ASO titre",value:"",unit:"IU/mL",range:"Use age- and population-specific laboratory cut-off"}]
            },
            raFactor: {
                heading: "IMMUNOLOGY", subheading: "RHEUMATOID FACTOR (RA FACTOR)",
                results: [{test:"Rheumatoid Factor",value:"",unit:"IU/mL",range:"Use assay-specific laboratory cut-off"}]
            },
            dengue: {
                heading: "SEROLOGY", subheading: "DENGUE PROFILE",
                results: [
                    {test:"Dengue NS1 Antigen",value:"",valueOptions:["Negative","Positive"],unit:"",range:""},
                    {test:"Dengue IgM Antibody",value:"",valueOptions:["Negative","Positive"],unit:"",range:""},
                    {test:"Dengue IgG Antibody",value:"",valueOptions:["Negative","Positive"],unit:"",range:""}
                ],
                remarks:"Interpret according to illness day, assay instructions and clinical findings. A negative result does not always exclude dengue. Correlate with appropriate repeat or confirmatory testing where indicated."
            },
            malariaRapid: {
                heading: "SEROLOGY", subheading: "MALARIA ANTIGEN (RAPID TEST)",
                results: [
                    {test:"Plasmodium falciparum Antigen",value:"",valueOptions:["Negative","Positive"],unit:"",range:""},
                    {test:"Plasmodium vivax Antigen",value:"",valueOptions:["Negative","Positive"],unit:"",range:""}
                ],
                remarks:"A negative rapid antigen result does not fully exclude malaria. Correlate with thick and thin blood film microscopy and clinical findings when suspicion persists."
            },
            pregnancy: {
                heading: "SEROLOGY", subheading: "URINE PREGNANCY TEST (UPT)",
                results: [{test:"Urine hCG",value:"",valueOptions:["Negative","Positive"],unit:"",range:""}],
                remarks:"A negative urine result may occur in very early pregnancy or with dilute urine. If clinically indicated, repeat testing or quantitative serum beta-hCG may be considered."
            },
            betaHcg: {
                heading: "IMMUNOLOGY", subheading: "SERUM BETA-hCG (QUANTITATIVE)",
                results: [{test:"Beta-hCG",value:"",unit:"mIU/mL",range:"Interpret using gestational-age and assay-specific reference data"}]
            },
            stool: {
                heading: "CLINICAL PATHOLOGY", subheading: "STOOL ROUTINE & MICROSCOPY",
                results: [
                    {test:"Colour",value:"",unit:"",range:""},
                    {test:"Consistency",value:"",unit:"",range:""},
                    {test:"Mucus",value:"",unit:"",range:""},
                    {test:"Blood",value:"",unit:"",range:""},
                    {test:"Ova",value:"",unit:"",range:""},
                    {test:"Cyst",value:"",unit:"",range:""},
                    {test:"Trophozoites",value:"",unit:"",range:""},
                    {test:"Pus Cells",value:"",unit:"/HPF",range:""},
                    {test:"RBC",value:"",unit:"/HPF",range:""},
                    {test:"Occult Blood",value:"",unit:"",range:""}
                ]
            },
            semen: {
                heading: "CLINICAL PATHOLOGY", subheading: "SEMEN ANALYSIS",
                results: [
                    {test:"Volume",value:"",unit:"mL",range:"Use current WHO manual and laboratory SOP"},
                    {test:"Liquefaction Time",value:"",unit:"minutes",range:""},
                    {test:"Viscosity",value:"",unit:"",range:""},
                    {test:"pH",value:"",unit:"",range:""},
                    {test:"Sperm Concentration",value:"",unit:"million/mL",range:""},
                    {test:"Total Sperm Number",value:"",unit:"million/ejaculate",range:""},
                    {test:"Progressive Motility",value:"",unit:"%",range:""},
                    {test:"Total Motility",value:"",unit:"%",range:""},
                    {test:"Vitality",value:"",unit:"%",range:""},
                    {test:"Normal Morphology",value:"",unit:"%",range:""},
                    {test:"Pus Cells",value:"",unit:"/HPF",range:""}
                ],
                remarks:"Collect and process the specimen according to the laboratory's current SOP and WHO semen examination guidance. Record abstinence period and collection completeness."
            },
            csf: {
                heading: "CLINICAL PATHOLOGY", subheading: "CSF ANALYSIS",
                results: [
                    {test:"Appearance",value:"",unit:"",range:""},
                    {test:"Colour",value:"",unit:"",range:""},
                    {test:"Total Cell Count",value:"",unit:"cells/µL",range:""},
                    {test:"Differential Count",value:"",unit:"",range:""},
                    {test:"RBC Count",value:"",unit:"cells/µL",range:""},
                    {test:"Protein",value:"",unit:"mg/dL",range:""},
                    {test:"Glucose",value:"",unit:"mg/dL",range:""},
                    {test:"Gram Stain",value:"",unit:"",range:""},
                    {test:"India Ink / Other Microscopy",value:"",unit:"",range:""}
                ],
                remarks:"CSF findings require urgent correlation with clinical presentation, paired blood glucose where appropriate, microbiology and laboratory critical-result procedures."
            },
            urineMicroalbumin: {
                heading: "BIOCHEMISTRY", subheading: "URINE MICROALBUMIN / ALBUMIN-CREATININE RATIO",
                results: [
                    {test:"Urine Albumin",value:"",unit:"mg/L",range:""},
                    {test:"Urine Creatinine",value:"",unit:"mg/dL",range:""},
                    {test:"Albumin / Creatinine Ratio (ACR)",value:"",unit:"mg/g",range:"Use current guideline and laboratory-validated categories"}
                ]
            },
            urineCulture: {
                heading: "MICROBIOLOGY", subheading: "URINE CULTURE & SENSITIVITY",
                results: [
                    {test:"Culture Result",value:"",unit:"",range:""},
                    {test:"Organism Isolated",value:"",unit:"",range:""},
                    {test:"Colony Count",value:"",unit:"CFU/mL",range:""},
                    {test:"Antibiotic Sensitivity",value:"",unit:"",range:""}
                ],
                remarks:"Report organism identification and antimicrobial susceptibility according to current CLSI/EUCAST standards adopted by the laboratory. Include specimen quality and interpretive comments where relevant."
            },
            bloodCulture: {
                heading: "MICROBIOLOGY", subheading: "BLOOD CULTURE",
                results: [
                    {test:"Culture Result",value:"",unit:"",range:""},
                    {test:"Organism Isolated",value:"",unit:"",range:""},
                    {test:"Time to Positivity",value:"",unit:"hours",range:""},
                    {test:"Antibiotic Sensitivity",value:"",unit:"",range:""}
                ]
            },
            hPylori: {
                heading: "SEROLOGY", subheading: "HELICOBACTER PYLORI ANTIBODY",
                results: [{test:"H. pylori IgG Antibody",value:"",valueOptions:["Negative","Positive"],unit:"",range:""}],
                remarks:"H. pylori antibody may remain positive after past infection and does not reliably establish active infection. Use an appropriate test for active infection when clinically indicated."
            },
            psa: {
                heading: "IMMUNOLOGY", subheading: "PROSTATE-SPECIFIC ANTIGEN (PSA)",
                results: [
                    {test:"Total PSA",value:"",unit:"ng/mL",range:"Use age- and assay-specific clinical reference guidance"},
                    {test:"Free PSA",value:"",unit:"ng/mL",range:""},
                    {test:"Free / Total PSA Ratio",value:"",unit:"%",range:""}
                ]
            },
            prolactin: {
                heading: "ENDOCRINOLOGY", subheading: "SERUM PROLACTIN",
                results: [{test:"Prolactin",value:"",unit:"ng/mL",range:"Use sex-, pregnancy- and assay-specific reference interval"}]
            },
            fshLh: {
                heading: "ENDOCRINOLOGY", subheading: "FSH & LH",
                results: [
                    {test:"Follicle Stimulating Hormone (FSH)",value:"",unit:"mIU/mL",range:"Use sex-, age- and cycle-specific interval"},
                    {test:"Luteinizing Hormone (LH)",value:"",unit:"mIU/mL",range:"Use sex-, age- and cycle-specific interval"}
                ]
            },
            reproductiveHormones: {
                heading: "ENDOCRINOLOGY", subheading: "REPRODUCTIVE HORMONE PROFILE",
                results: [
                    {test:"FSH",value:"",unit:"mIU/mL",range:"Use sex-, age- and cycle-specific interval"},
                    {test:"LH",value:"",unit:"mIU/mL",range:"Use sex-, age- and cycle-specific interval"},
                    {test:"Prolactin",value:"",unit:"ng/mL",range:"Use assay-specific interval"},
                    {test:"Estradiol (E2)",value:"",unit:"pg/mL",range:"Use sex-, age- and cycle-specific interval"},
                    {test:"Progesterone",value:"",unit:"ng/mL",range:"Use sex-, age- and cycle-specific interval"},
                    {test:"Testosterone",value:"",unit:"ng/dL",range:"Use sex- and age-specific interval"}
                ]
            },
            cortisol: {
                heading: "ENDOCRINOLOGY", subheading: "SERUM CORTISOL",
                results: [{test:"Cortisol",value:"",unit:"µg/dL",range:"Specify collection time; use time- and assay-specific interval"}]
            },
            tft: {
                heading: "ENDOCRINOLOGY", subheading: "THYROID STIMULATING HORMONE (TSH)",
                results: [{test:"TSH",value:"",unit:"µIU/mL",range:"Use age-, pregnancy- and assay-specific interval"}]
            },
            cardiac: {
                heading: "BIOCHEMISTRY", subheading: "CARDIAC MARKERS",
                results: [
                    {test:"Troponin I / T (specify assay)",value:"",unit:"ng/L",range:"Use assay-specific 99th percentile decision limit"},
                    {test:"CK-MB",value:"",unit:"ng/mL",range:"Use assay-specific interval"}
                ],
                remarks:"Cardiac biomarkers must be interpreted with symptoms, ECG, timing and serial measurements under the applicable clinical pathway. Do not interpret a single result in isolation."
            },
            dDimer: {
                heading: "HAEMATOLOGY", subheading: "D-DIMER",
                results: [{test:"D-Dimer",value:"",unit:"",range:"Record assay units (FEU/DDU) and assay-specific cut-off; age-adjust where applicable"}]
            },
            lipidDirect: {
                heading: "BIOCHEMISTRY", subheading: "DIRECT LDL CHOLESTEROL",
                results: [{test:"LDL Cholesterol (Direct)",value:"",unit:"mg/dL",range:"Use laboratory-validated interval and current risk-based guidance"}]
            },
            ggt: {
                heading: "BIOCHEMISTRY", subheading: "GAMMA GLUTAMYL TRANSFERASE (GGT)",
                results: [{test:"GGT",value:"",unit:"U/L",range:"Use age- and sex-specific laboratory reference interval"}]
            },
            alkalinePhosphatase: {
                heading: "BIOCHEMISTRY", subheading: "ALKALINE PHOSPHATASE (ALP)",
                results: [{test:"Alkaline Phosphatase",value:"",unit:"U/L",range:"Use age- and sex-specific laboratory reference interval"}]
            },
            uricAcid: {
                heading: "BIOCHEMISTRY", subheading: "SERUM URIC ACID",
                results: [{test:"Uric Acid",value:"",unit:"mg/dL",range:"Use age- and sex-specific laboratory reference interval"}]
            },
            hdl: {
                heading: "BIOCHEMISTRY", subheading: "HDL CHOLESTEROL",
                results: [{test:"HDL Cholesterol",value:"",unit:"mg/dL",range:"Use current cardiovascular risk guidance"}]
            },
            ldh: {
                heading: "BIOCHEMISTRY", subheading: "LACTATE DEHYDROGENASE (LDH)",
                results: [{test:"LDH",value:"",unit:"U/L",range:"Use method-specific laboratory reference interval"}]
            },
            directBilirubin: {
                heading: "BIOCHEMISTRY", subheading: "BILIRUBIN PROFILE",
                results: [
                    {test:"Total Bilirubin",value:"",unit:"mg/dL",range:"Use age-specific interval, especially in neonates"},
                    {test:"Direct Bilirubin",value:"",unit:"mg/dL",range:""},
                    {test:"Indirect Bilirubin",value:"",unit:"mg/dL",range:""}
                ]
            },
            vitaminD: {
                heading: "BIOCHEMISTRY",
                subheading: "VITAMIN D TOTAL (D2+D3 FRACTIONATED)",
                results: [
                    {
                        test: "Vitamin D Total (D2+D3 Fractionated)",
                        value: "",
                        unit: "ng/mL",
                        range: "Deficiency : < 20\\nInsufficiency : 20-29\\nOptimum Level : 30-80\\nPossible Toxicity : > 150"
                    },
                    {
                        test: "(Method: Chemiluminescence)",
                        value: "",
                        unit: "",
                        range: ""
                    }
                ]
            }
        };


        // Extended common and specialist pathology templates. All reference intervals
        // are intentionally left blank unless universally appropriate; configure locally.
        const extendedTemplateCatalog = [["aec","Absolute Eosinophil Count","HAEMATOLOGY","Absolute Eosinophil Count","cells/µL"],["platelet","Platelet Count","HAEMATOLOGY","Platelet Count","10³/µL"],["pcv","Packed Cell Volume (PCV / Haematocrit)","HAEMATOLOGY","Haematocrit","%"],["reticAbsolute","Absolute Reticulocyte Count","HAEMATOLOGY","Absolute Reticulocyte Count","10⁹/L"],["bleedingTime","Bleeding Time","HAEMATOLOGY","Bleeding Time","minutes"],["clottingTime","Clotting Time","HAEMATOLOGY","Clotting Time","minutes"],["thrombinTime","Thrombin Time","HAEMATOLOGY","Thrombin Time","seconds"],["fibrinogen","Plasma Fibrinogen","HAEMATOLOGY","Fibrinogen","mg/dL"],["factorVIII","Factor VIII Assay","HAEMATOLOGY","Factor VIII Activity","%"],["factorIX","Factor IX Assay","HAEMATOLOGY","Factor IX Activity","%"],["g6pd","G6PD Quantitative","HAEMATOLOGY","G6PD Activity","U/g Hb"],["sickling","Sickle Cell Screening","HAEMATOLOGY","Sickle Cell Screen",""],["hbElectrophoresis","Haemoglobin Electrophoresis","HAEMATOLOGY","Haemoglobin Fractions / Pattern",""],["coombsDirect","Direct Coombs Test (DAT)","HAEMATOLOGY","Direct Antiglobulin Test",""],["coombsIndirect","Indirect Coombs Test (IAT)","HAEMATOLOGY","Indirect Antiglobulin Test",""],["folate","Serum Folate","BIOCHEMISTRY","Folate","ng/mL"],["rbcFolate","RBC Folate","BIOCHEMISTRY","RBC Folate","ng/mL"],["transferrin","Transferrin","BIOCHEMISTRY","Transferrin","mg/dL"],["tibc","Total Iron Binding Capacity (TIBC)","BIOCHEMISTRY","TIBC","µg/dL"],["transferrinSat","Transferrin Saturation","BIOCHEMISTRY","Transferrin Saturation","%"],["fastingInsulin","Fasting Insulin","BIOCHEMISTRY","Insulin","µIU/mL"],["cPeptide","C-Peptide","BIOCHEMISTRY","C-Peptide","ng/mL"],["fructosamine","Fructosamine","BIOCHEMISTRY","Fructosamine","µmol/L"],["urineGlucose","Urine Glucose","CLINICAL PATHOLOGY","Urine Glucose",""],["urineKetone","Urine Ketones","CLINICAL PATHOLOGY","Urine Ketones",""],["egfr","Estimated GFR","BIOCHEMISTRY","eGFR","mL/min/1.73m²"],["creatinineClearance","Creatinine Clearance","BIOCHEMISTRY","Creatinine Clearance","mL/min"],["urineProtein24h","24-Hour Urine Protein","BIOCHEMISTRY","24-Hour Urine Protein","mg/24 h"],["urinePcr","Urine Protein / Creatinine Ratio","BIOCHEMISTRY","Urine Protein/Creatinine Ratio","mg/g"],["urineCalcium24h","24-Hour Urine Calcium","BIOCHEMISTRY","Urine Calcium","mg/24 h"],["urineUricAcid24h","24-Hour Urine Uric Acid","BIOCHEMISTRY","Urine Uric Acid","mg/24 h"],["urineSodium","Urine Sodium","BIOCHEMISTRY","Urine Sodium","mmol/L"],["urinePotassium","Urine Potassium","BIOCHEMISTRY","Urine Potassium","mmol/L"],["urineOsmolality","Urine Osmolality","BIOCHEMISTRY","Urine Osmolality","mOsm/kg"],["serumOsmolality","Serum Osmolality","BIOCHEMISTRY","Serum Osmolality","mOsm/kg"],["bileAcids","Serum Bile Acids","BIOCHEMISTRY","Total Bile Acids","µmol/L"],["ammonia","Plasma Ammonia","BIOCHEMISTRY","Ammonia","µmol/L"],["globulin","Serum Globulin","BIOCHEMISTRY","Globulin","g/dL"],["agRatio","Albumin / Globulin Ratio","BIOCHEMISTRY","A/G Ratio",""],["freeT3","Free T3 (FT3)","ENDOCRINOLOGY","Free T3","pg/mL"],["freeT4","Free T4 (FT4)","ENDOCRINOLOGY","Free T4","ng/dL"],["antiTpo","Anti-TPO Antibody","ENDOCRINOLOGY","Anti-TPO Antibody","IU/mL"],["antiTg","Anti-Thyroglobulin Antibody","ENDOCRINOLOGY","Anti-Thyroglobulin Antibody","IU/mL"],["amh","Anti-Müllerian Hormone (AMH)","ENDOCRINOLOGY","AMH","ng/mL"],["dheaS","DHEA-S","ENDOCRINOLOGY","DHEA-S","µg/dL"],["estradiol","Estradiol (E2)","ENDOCRINOLOGY","Estradiol","pg/mL"],["progesterone","Progesterone","ENDOCRINOLOGY","Progesterone","ng/mL"],["testosterone","Testosterone","ENDOCRINOLOGY","Testosterone","ng/dL"],["acth","ACTH","ENDOCRINOLOGY","ACTH","pg/mL"],["growthHormone","Growth Hormone","ENDOCRINOLOGY","Growth Hormone","ng/mL"],["igf1","IGF-1","ENDOCRINOLOGY","IGF-1","ng/mL"],["aldosterone","Aldosterone","ENDOCRINOLOGY","Aldosterone","ng/dL"],["renin","Plasma Renin","ENDOCRINOLOGY","Renin",""],["pTH","Parathyroid Hormone (PTH)","ENDOCRINOLOGY","Intact PTH","pg/mL"],["calcitonin","Calcitonin","ENDOCRINOLOGY","Calcitonin","pg/mL"],["ntProbnp","NT-proBNP","BIOCHEMISTRY","NT-proBNP","pg/mL"],["bnp","BNP","BIOCHEMISTRY","BNP","pg/mL"],["ckTotal","Creatine Kinase (Total CK)","BIOCHEMISTRY","Total CK","U/L"],["ckmbMass","CK-MB Mass","BIOCHEMISTRY","CK-MB Mass","ng/mL"],["myoglobin","Myoglobin","BIOCHEMISTRY","Myoglobin","ng/mL"],["troponinHs","High-Sensitivity Troponin","BIOCHEMISTRY","hs-Troponin (specify I/T)","ng/L"],["ana","ANA Screen","IMMUNOLOGY","ANA",""],["antiDsdna","Anti-dsDNA Antibody","IMMUNOLOGY","Anti-dsDNA","IU/mL"],["ena","ENA Profile","IMMUNOLOGY","ENA Profile / Individual Antibodies",""],["anca","ANCA Profile","IMMUNOLOGY","c-ANCA / p-ANCA",""],["antiCcp","Anti-CCP Antibody","IMMUNOLOGY","Anti-CCP","U/mL"],["c3","Complement C3","IMMUNOLOGY","Complement C3","mg/dL"],["c4","Complement C4","IMMUNOLOGY","Complement C4","mg/dL"],["iga","Immunoglobulin A","IMMUNOLOGY","IgA","mg/dL"],["igg","Immunoglobulin G","IMMUNOLOGY","IgG","mg/dL"],["igm","Immunoglobulin M","IMMUNOLOGY","IgM","mg/dL"],["ige","Total IgE","IMMUNOLOGY","Total IgE","IU/mL"],["chikungunya","Chikungunya IgM / IgG","SEROLOGY","Chikungunya IgM / IgG",""],["leptospira","Leptospira Antibody","SEROLOGY","Leptospira IgM",""],["scrubTyphus","Scrub Typhus Antibody","SEROLOGY","Scrub Typhus IgM",""],["torch","TORCH Profile","SEROLOGY","Toxoplasma / Rubella / CMV / HSV antibodies",""],["antiHbc","Anti-HBc Total / IgM","SEROLOGY","Anti-HBc",""],["antiHbs","Anti-HBs","SEROLOGY","Anti-HBs","mIU/mL"],["hbeag","HBeAg","SEROLOGY","HBeAg",""],["antiHbe","Anti-HBe","SEROLOGY","Anti-HBe",""],["hcvRna","HCV RNA (Molecular)","MOLECULAR DIAGNOSTICS","HCV RNA","IU/mL"],["hbvDna","HBV DNA (Molecular)","MOLECULAR DIAGNOSTICS","HBV DNA","IU/mL"],["tbGeneXpert","Mycobacterium tuberculosis NAAT / CBNAAT","MOLECULAR DIAGNOSTICS","MTB detected / not detected",""],["cea","CEA","TUMOUR MARKERS","Carcinoembryonic Antigen (CEA)","ng/mL"],["ca125","CA-125","TUMOUR MARKERS","CA-125","U/mL"],["ca199","CA 19-9","TUMOUR MARKERS","CA 19-9","U/mL"],["ca153","CA 15-3","TUMOUR MARKERS","CA 15-3","U/mL"],["afp","Alpha-Fetoprotein (AFP)","TUMOUR MARKERS","AFP","ng/mL"],["calcitoninMarker","Calcitonin Tumour Marker","TUMOUR MARKERS","Calcitonin","pg/mL"],["sputumCulture","Sputum Culture & Sensitivity","MICROBIOLOGY","Culture / Organism / Colony significance / Sensitivity",""],["pusCulture","Pus Culture & Sensitivity","MICROBIOLOGY","Culture / Organism / Colony significance / Sensitivity",""],["throatCulture","Throat Swab Culture","MICROBIOLOGY","Culture / Organism / Sensitivity",""],["vaginalCulture","High Vaginal Swab Culture","MICROBIOLOGY","Culture / Organism / Sensitivity",""],["stoolCulture","Stool Culture","MICROBIOLOGY","Culture / Organism / Sensitivity",""],["fungalCulture","Fungal Culture","MICROBIOLOGY","Fungal Culture / Identification",""],["afbSmear","AFB Smear","MICROBIOLOGY","Acid-Fast Bacilli Smear",""],["gramStain","Gram Stain","MICROBIOLOGY","Gram Stain Findings",""],["kOH","KOH Mount","MICROBIOLOGY","KOH Microscopy Findings",""],["synovialFluid","Synovial Fluid Analysis","BODY FLUID ANALYSIS","Appearance / Cell Count / Differential / Crystals / Gram Stain",""],["pleuralFluid","Pleural Fluid Analysis","BODY FLUID ANALYSIS","Appearance / Cell Count / Protein / LDH / Glucose / Cytology",""],["asciticFluid","Ascitic Fluid Analysis","BODY FLUID ANALYSIS","Appearance / Cell Count / Differential / Albumin / Protein",""],["peritonealFluid","Peritoneal Fluid Analysis","BODY FLUID ANALYSIS","Appearance / Cell Count / Differential / Chemistry",""],["bodyFluidCytology","Body Fluid Cytology","CYTOPATHOLOGY","Specimen Adequacy / Microscopy / Impression",""],["fnac","FNAC Report","CYTOPATHOLOGY","Site / Specimen Adequacy / Microscopy / Impression",""],["papSmear","Cervical Cytology (Pap Smear)","CYTOPATHOLOGY","Specimen Adequacy / Epithelial Findings / Organisms / Interpretation",""],["histopathology","Histopathology / Biopsy Report","HISTOPATHOLOGY","Specimen / Gross Description / Microscopy / Diagnosis",""],["surgicalPathology","Surgical Pathology Report","HISTOPATHOLOGY","Specimen / Gross / Microscopy / Margins / Final Diagnosis",""],["ihc","Immunohistochemistry Panel","HISTOPATHOLOGY","Marker / Clone / Result / Intensity / Percentage / Interpretation",""],["flowCytometry","Flow Cytometry","SPECIAL HAEMATOLOGY","Cell Population / Marker / Percentage / Interpretation",""],["serumElectrophoresis","Serum Protein Electrophoresis","SPECIAL CHEMISTRY","Albumin / Alpha-1 / Alpha-2 / Beta / Gamma / M-spike",""],["immunofixation","Immunofixation Electrophoresis","SPECIAL CHEMISTRY","Heavy Chain / Light Chain / Interpretation",""],["bloodGroupingCrossmatch","Blood Grouping & Crossmatch","BLOOD BANK","ABO / RhD / Antibody Screen / Crossmatch Compatibility",""],["antibodyScreen","Red Cell Antibody Screen","BLOOD BANK","Antibody Screen / Identification",""],["reticulocyteHb","Reticulocyte Haemoglobin","HAEMATOLOGY","Reticulocyte Haemoglobin Content","pg"],["microalbumin","Urine Albumin (Microalbumin)","BIOCHEMISTRY","Urine Albumin","mg/L"],["urineCotinine","Urine Cotinine","TOXICOLOGY","Cotinine","ng/mL"],["therapeuticDrug","Therapeutic Drug Monitoring","TOXICOLOGY","Drug / Concentration / Collection Time",""],["heavyMetals","Heavy Metals Panel","TOXICOLOGY","Analyte / Result / Unit",""],["vitaminA","Vitamin A","SPECIAL CHEMISTRY","Retinol","µg/dL"],["vitaminE","Vitamin E","SPECIAL CHEMISTRY","Alpha-Tocopherol","mg/L"],["zinc","Serum Zinc","SPECIAL CHEMISTRY","Zinc","µg/dL"],["copper","Serum Copper","SPECIAL CHEMISTRY","Copper","µg/dL"],["selenium","Serum Selenium","SPECIAL CHEMISTRY","Selenium","µg/L"],["lactate","Lactate","SPECIAL CHEMISTRY","Lactate","mmol/L"],["procalcitonin","Procalcitonin","IMMUNOLOGY","Procalcitonin","ng/mL"],["beta2Microglobulin","Beta-2 Microglobulin","SPECIAL CHEMISTRY","Beta-2 Microglobulin","mg/L"],["serumKetones","Serum Ketones / Beta-Hydroxybutyrate","BIOCHEMISTRY","Beta-Hydroxybutyrate","mmol/L"],["urineElectrophoresis","Urine Protein Electrophoresis","SPECIAL CHEMISTRY","Protein Fractions / M-band / Interpretation",""],["bloodGas","Arterial Blood Gas (ABG)","CLINICAL PATHOLOGY","pH / pCO₂ / pO₂ / HCO₃ / Base Excess / O₂ Saturation",""],["venousBloodGas","Venous Blood Gas (VBG)","CLINICAL PATHOLOGY","pH / pCO₂ / pO₂ / HCO₃ / Base Excess",""],["osmoticFragility","Osmotic Fragility Test","HAEMATOLOGY","Osmotic Fragility",""],["plateletFunction","Platelet Function Assay","HAEMATOLOGY","Platelet Function / Closure Time","seconds"],["lupusAnticoagulant","Lupus Anticoagulant","HAEMATOLOGY","Screen / Mixing Study / Confirm",""],["proteinC","Protein C Activity","HAEMATOLOGY","Protein C Activity","%"],["proteinS","Protein S Activity","HAEMATOLOGY","Protein S Activity","%"],["antithrombin","Antithrombin III","HAEMATOLOGY","Antithrombin Activity","%"],["factorVLeiden","Factor V Leiden","MOLECULAR DIAGNOSTICS","Factor V Leiden Genotype",""],["bcrAbl","BCR-ABL1 Quantitative","MOLECULAR DIAGNOSTICS","BCR-ABL1 Transcript / IS%","%"],["jAK2","JAK2 Mutation","MOLECULAR DIAGNOSTICS","JAK2 Mutation Result",""],["hpv","HPV DNA Test","MOLECULAR DIAGNOSTICS","High-Risk HPV DNA",""],["chlamydiaGonorrhea","Chlamydia / Gonorrhoea NAAT","MOLECULAR DIAGNOSTICS","Chlamydia trachomatis / Neisseria gonorrhoeae",""],["hivViralLoad","HIV-1 Viral Load","MOLECULAR DIAGNOSTICS","HIV-1 RNA","copies/mL"],["rubellaIgG","Rubella IgG","SEROLOGY","Rubella IgG","IU/mL"],["toxoplasma","Toxoplasma IgG / IgM","SEROLOGY","Toxoplasma IgG / IgM",""],["cmv","CMV IgG / IgM","SEROLOGY","CMV IgG / IgM",""],["ebv","EBV Profile","SEROLOGY","VCA IgM / VCA IgG / EBNA",""],["hivCombo","HIV 1/2 Ag-Ab Combo","SEROLOGY","HIV-1/2 Antigen / Antibody",""],["syphilisTPHA","TPHA / TPPA","SEROLOGY","Treponemal Antibody",""],["malariaQuant","Malaria Parasite Quantification","HAEMATOLOGY","Species / Parasitaemia","%"],["urinePregnancySerum","Serum Pregnancy Test (Qualitative)","SEROLOGY","Serum hCG",""],["urineAlbuminCreatinine","Urine Albumin Creatinine Ratio","BIOCHEMISTRY","Urine ACR","mg/g"],["stoolOccultBlood","Stool Occult Blood","CLINICAL PATHOLOGY","Faecal Occult Blood",""],["stoolCalprotectin","Faecal Calprotectin","SPECIAL CHEMISTRY","Calprotectin","µg/g"],["faecalElastase","Faecal Elastase","SPECIAL CHEMISTRY","Pancreatic Elastase","µg/g"],["reducingSubstances","Stool Reducing Substances","CLINICAL PATHOLOGY","Reducing Substances",""],["urineDrugScreen","Urine Drug Screen","TOXICOLOGY","Drug Class / Screen Result / Confirmatory Result",""],["bloodAlcohol","Blood Alcohol","TOXICOLOGY","Ethanol","mg/dL"]];
        extendedTemplateCatalog.forEach(([id, label, department, analyte, unit]) => {
            templates[id] = {
                heading: department,
                subheading: label.toUpperCase(),
                results: [{ test: analyte, value: "", unit: unit || "", range: "" }]
            };
        });

        // Narrative layouts for disciplines that do not use routine numeric result rows.
        Object.assign(templates, {
            bloodBankIssue: {
                heading: "BLOOD BANK", subheading: "COMPONENT ISSUE / TRANSFUSION RECORD",
                results: [
                    {test:"Component / Unit Number",value:"",unit:"",range:""},
                    {test:"ABO / RhD",value:"",unit:"",range:""},
                    {test:"Compatibility",value:"",unit:"",range:""},
                    {test:"Issue Date / Time",value:"",unit:"",range:""},
                    {test:"Expiry",value:"",unit:"",range:""},
                    {test:"Reaction / Transfusion Notes",value:"",unit:"",range:""}
                ]
            },
            boneMarrow: {
                heading: "HAEMATOPATHOLOGY", subheading: "BONE MARROW ASPIRATION / BIOPSY",
                results: [
                    {test:"Specimen Adequacy",value:"",unit:"",range:""},
                    {test:"Cellularity",value:"",unit:"",range:""},
                    {test:"Myeloid : Erythroid Ratio",value:"",unit:"",range:""},
                    {test:"Erythroid Series",value:"",unit:"",range:""},
                    {test:"Myeloid Series",value:"",unit:"",range:""},
                    {test:"Megakaryocytes",value:"",unit:"",range:""},
                    {test:"Iron Stores",value:"",unit:"",range:""},
                    {test:"Blasts",value:"",unit:"",range:""},
                    {test:"Impression",value:"",unit:"",range:""}
                ]
            },
            renalBiopsy: {
                heading: "HISTOPATHOLOGY", subheading: "RENAL BIOPSY REPORT",
                results: [
                    {test:"Specimen Adequacy",value:"",unit:"",range:""},
                    {test:"Light Microscopy",value:"",unit:"",range:""},
                    {test:"Immunofluorescence",value:"",unit:"",range:""},
                    {test:"Electron Microscopy",value:"",unit:"",range:""},
                    {test:"Final Diagnosis",value:"",unit:"",range:""}
                ]
            },
            frozenSection: {
                heading: "HISTOPATHOLOGY", subheading: "FROZEN SECTION REPORT",
                results: [
                    {test:"Specimen / Site",value:"",unit:"",range:""},
                    {test:"Intraoperative Findings",value:"",unit:"",range:""},
                    {test:"Frozen Section Diagnosis",value:"",unit:"",range:""},
                    {test:"Final Paraffin Section Correlation",value:"",unit:"",range:""}
                ]
            },
            histochemistry: {
                heading: "HISTOPATHOLOGY", subheading: "HISTOCHEMISTRY",
                results: [
                    {test:"Stain / Method",value:"",unit:"",range:""},
                    {test:"Result",value:"",unit:"",range:""},
                    {test:"Interpretation",value:"",unit:"",range:""}
                ]
            },
            bloodComponent: {
                heading: "TRANSFUSION MEDICINE", subheading: "BLOOD COMPONENT QUALITY CONTROL",
                results: [
                    {test:"Component Type / Unit ID",value:"",unit:"",range:""},
                    {test:"Volume",value:"",unit:"mL",range:""},
                    {test:"Haemoglobin / Haematocrit",value:"",unit:"",range:""},
                    {test:"Platelet Count (if applicable)",value:"",unit:"",range:""},
                    {test:"Sterility / QC Result",value:"",unit:"",range:""}
                ]
            },
            cervicalBiopsy: {
                heading: "HISTOPATHOLOGY", subheading: "CERVICAL BIOPSY REPORT",
                results: [
                    {test:"Specimen",value:"",unit:"",range:""},
                    {test:"Transformation Zone Represented",value:"",unit:"",range:""},
                    {test:"Microscopy",value:"",unit:"",range:""},
                    {test:"Final Diagnosis",value:"",unit:"",range:""}
                ]
            },
            thyroidFnac: {
                heading: "CYTOPATHOLOGY", subheading: "THYROID FNAC (BETHESDA REPORT)",
                results: [
                    {test:"Specimen Adequacy",value:"",unit:"",range:""},
                    {test:"Bethesda Category",value:"",unit:"",range:""},
                    {test:"Microscopic Description",value:"",unit:"",range:""},
                    {test:"Diagnostic Category / Impression",value:"",unit:"",range:""}
                ]
            },
            bodyFluid: {
                heading: "BODY FLUID ANALYSIS", subheading: "GENERAL BODY FLUID EXAMINATION",
                results: [
                    {test:"Specimen Type",value:"",unit:"",range:""},
                    {test:"Colour / Appearance",value:"",unit:"",range:""},
                    {test:"Total Nucleated Cell Count",value:"",unit:"cells/µL",range:""},
                    {test:"Differential Count",value:"",unit:"%",range:""},
                    {test:"RBC Count",value:"",unit:"cells/µL",range:""},
                    {test:"Protein",value:"",unit:"g/dL",range:""},
                    {test:"Glucose",value:"",unit:"mg/dL",range:""},
                    {test:"LDH",value:"",unit:"U/L",range:""},
                    {test:"Microscopy / Cytology",value:"",unit:"",range:""},
                    {test:"Impression",value:"",unit:"",range:""}
                ]
            },
            semenCulture: {
                heading: "MICROBIOLOGY", subheading: "SEMEN CULTURE & SENSITIVITY",
                results: [
                    {test:"Culture Result",value:"",unit:"",range:""},
                    {test:"Organism Isolated",value:"",unit:"",range:""},
                    {test:"Antibiotic Susceptibility",value:"",unit:"",range:""}
                ]
            }
        });

        if (type === "cbc") {
            loadCBCTemplate();
            return;
        }

        const template = templates[type];
        if (!template) return;

        sectionsEditor.innerHTML = "";
        addSection(template);
        if (type === "bloodGroup") {
            const bloodGroupSection = sectionsEditor.querySelector(".report-section-editor");
            if (bloodGroupSection) bloodGroupSection.classList.add("blood-group-section");
        }

        if (["fpg", "ppg", "rbs"].includes(type)) {
            const specimen = document.getElementById("specimen");
            const method = document.getElementById("method");
            if (specimen) specimen.value = "Fluoride Plasma";
            if (method) method.value = "Hexokinase";
        } else if (["hiv", "hcv", "hbsag"].includes(type)) {
            const specimen = document.getElementById("specimen");
            const method = document.getElementById("method");
            if (specimen) specimen.value = "Serum";
            if (method) method.value = "Enter validated assay method";
        } else if (type === "ogtt") {
            const specimen = document.getElementById("specimen");
            const method = document.getElementById("method");
            const sectionRemarks = sectionsEditor.querySelector(".report-section-editor .section-template-remarks");
            if (specimen) specimen.value = "Fluoride Plasma";
            if (method) method.value = "Hexokinase";
            if (sectionRemarks && !sectionRemarks.value.trim()) {
                sectionRemarks.value = `INTERPRETATION

STATUS                              FASTING PLASMA GLUCOSE       2-HOUR POST-75 g GLUCOSE LOAD
                                    (mg/dL)                      (mg/dL)
Normal                              70–100                       70–140
Impaired fasting glucose            101–125                      70–140
Impaired glucose tolerance           70–100                       141–199
Pre-diabetes                        101–125                      141–199
Diabetes mellitus                   ≥126                         ≥200

NOTE:
Diabetes mellitus is diagnosed using a fasting plasma glucose of ≥126 mg/dL or a 2-hour post-glucose load / random plasma glucose of ≥200 mg/dL. In an asymptomatic person, an abnormal result should be confirmed on a separate day.

These reference categories are for non-pregnant adults. Pregnancy requires pregnancy-specific diagnostic criteria. Interpret results with clinical findings and the laboratory's validated reference intervals.`;
            }
        } else if (type === "calcium") {
            const specimen = document.getElementById("specimen");
            const method = document.getElementById("method");
            const sectionRemarks = sectionsEditor.querySelector(".report-section-editor .section-template-remarks");
            if (specimen) specimen.value = "Serum";
            if (method) method.value = "Arsenazo";
            if (remarks) sectionRemarks.value = "Calcium is useful to help diagnose and monitor many types of medical conditions, including conditions\nthat affect your bones, kidneys, digestive system, thyroid, and parathyroid glands.\nIncreased levels of calcium may cause Osteopor0esis, kidney stones, renal failure, dementia, abnormal heart rhythm.";
        } else if (type === "bloodGroup") {
            const specimen = document.getElementById("specimen");
            const method = document.getElementById("method");
            if (specimen) specimen.value = "EDTA Whole Blood";
            if (method) method.value = "";
        } else if (type === "widal") {
            const specimen = document.getElementById("specimen");
            const method = document.getElementById("method");
            if (specimen) specimen.value = "Serum";
            if (method) method.value = "Widal tube agglutination (enter method actually performed)";
        } else if (type === "vdrl") {
            const specimen = document.getElementById("specimen");
            const method = document.getElementById("method");
            const sectionRemarks = sectionsEditor.querySelector(".report-section-editor .section-template-remarks");
            if (specimen) specimen.value = "Serum";
            if (method) method.value = "Flocculation";
            const vdrlNotes = `NOTES:
FALSE NEGATIVE results may be obtained in the early and latent stages of syphilis.
FALSE POSITIVE results may be obtained in acute or chronic infections and inflammatory conditions such as viral pneumonia, infectious mononucleosis, leprosy, lupus erythematosus and rheumatoid arthritis.`;
            if (sectionRemarks) sectionRemarks.value = vdrlNotes;

            // Move legacy VDRL template notes out of the global remarks field.
            const generalRemarks = document.getElementById("remarks");
            if (generalRemarks && /^\s*NOTES:\s*[\s\S]*FALSE NEGATIVE results may be obtained[\s\S]*FALSE POSITIVE results may be obtained/i.test(generalRemarks.value.trim())) {
                generalRemarks.value = "";
            }
        } else if (type === "vitaminD") {
            const specimen = document.getElementById("specimen");
            const method = document.getElementById("method");
            const sectionRemarks = sectionsEditor.querySelector(".report-section-editor .section-template-remarks");
            if (specimen) specimen.value = "Serum";
            if (method) method.value = "Chemiluminescence";
            if (sectionRemarks) {
                const currentRemarks = sectionRemarks.value.trim();
                const containsLegacyVitaminDText =
                    /IN REMARKS|INTERPRETATION CHART|\\?\\?\\*?LEVEL\\*?|svg\\s*svg/i.test(currentRemarks) ||
                    (currentRemarks.includes("\\\\#") && currentRemarks.toUpperCase().includes("INTERPRETATION")) ||
                    currentRemarks.includes("\\\\**Note");
                if (!currentRemarks || containsLegacyVitaminDText) {
                    sectionRemarks.value = vitaminDInterpretationRemarks;
                }
            }
        }

        generateReport();
        showToast(
            type === "fpg" ? "Fasting glucose template loaded" :
            type === "ppg" ? "Post-prandial glucose template loaded" :
            type === "rbs" ? "Random glucose template loaded" :
            type === "hiv" ? "HIV screening template loaded" :
            type === "hcv" ? "HCV screening template loaded" :
            type === "hbsag" ? "HBsAg screening template loaded" :
            type === "ogtt" ? "Oral Glucose Tolerance Test template loaded" :
            type === "calcium" ? "Serum Calcium template loaded" :
            type === "bloodGroup" ? "Blood Group template loaded" :
            type === "vdrl" ? "VDRL template loaded" :
            type === "widal" ? "Widal test template loaded" :
            "Template loaded"
        );
    }


    function showToast() {
        // Transient action and status notifications are intentionally disabled.
    }


    /* =====================================================
       CLEAR SECTIONS
    ====================================================== */

    function clearSections() {

        sectionsEditor.innerHTML =
            "";

        addSection();

        generateReport();

    }


    /* =====================================================
       RESET FORM
    ====================================================== */

    function resetForm(skipConfirmation = false) {


        if (!skipConfirmation) {
            const confirmed =
                window.confirm(
                    "Clear the complete pathology report?"
                );

            if (!confirmed) {
                return;
            }
        }


        document
            .querySelectorAll(
                "input, textarea, select"
            )
            .forEach(element => {

                if (
                    element.tagName ===
                    "SELECT"
                ) {

                    element.selectedIndex =
                        0;

                } else {

                    element.value =
                        "";

                }

            });


        const today =
            new Date();


        const dateString =
            today.getFullYear() +
            "-" +
            String(today.getMonth() + 1).padStart(2, "0") +
            "-" +
            String(today.getDate()).padStart(2, "0");


        document.getElementById(
            "reportDate"
        ).value =
            dateString;


        sectionsEditor.innerHTML =
            "";


        addSection();


        generateReport();
        const store = readStore();
        store.draft = null;
        writeStore(store);
        updateStorageStatus("New report");
    }


    /* =====================================================
       NEW REPORT
    ====================================================== */

    function newReport() {


        const confirmed =
            window.confirm(
                "Start a new report? Current unsaved data will be cleared."
            );


        if (!confirmed) {
            return false;
        }


        resetForm(true);
        return true;

    }


    /* =====================================================
       PRINT
    ====================================================== */

    /* =====================================================
       PRINT
    ====================================================== */

    let printLayoutSnapshot = null;

    function prepareRepeatingPrintPatientHeader() {
        const printArea = document.getElementById("printArea");
        if (!printArea || printLayoutSnapshot) return;
        const originalNodes = Array.from(printArea.childNodes);
        const patientDetails = printArea.querySelector(":scope > .patient-details-box");
        if (!patientDetails) return;

        const table = document.createElement("table");
        table.className = "print-page-table";
        const thead = document.createElement("thead");
        const headerRow = document.createElement("tr");
        const headerCell = document.createElement("th");
        headerCell.setAttribute("scope", "col");
        headerCell.appendChild(patientDetails);
        headerRow.appendChild(headerCell);
        thead.appendChild(headerRow);

        const tbody = document.createElement("tbody");
        originalNodes.forEach(node => {
            if (node === patientDetails || node.nodeType !== Node.ELEMENT_NODE) return;
            if (node.classList.contains("empty-print-header") || node.classList.contains("empty-print-footer")) return;
            const row = document.createElement("tr");
            const cell = document.createElement("td");
            cell.appendChild(node);
            row.appendChild(cell);
            tbody.appendChild(row);
        });
        table.append(thead, tbody);
        printLayoutSnapshot = { printArea, originalNodes };
        printArea.replaceChildren(table);
    }

    function cleanupRepeatingPrintPatientHeader() {
        if (!printLayoutSnapshot) return;
        const { printArea, originalNodes } = printLayoutSnapshot;
        printArea.replaceChildren(...originalNodes);
        printLayoutSnapshot = null;
    }

    window.addEventListener("beforeprint", prepareRepeatingPrintPatientHeader);
    window.addEventListener("afterprint", cleanupRepeatingPrintPatientHeader);

    function printReport() {
        const patientName = getValue("patientName");
        if (!patientName) {
            alert("Please enter Patient Name before printing the report.");
            document.getElementById("patientName")?.focus();
            return false;
        }
        generateReport();
        prepareRepeatingPrintPatientHeader();
        // Keep the temporary print structure in place until the browser closes
        // the print dialog. The afterprint event restores the original report.
        window.print();
        return true;
    }


    /* =====================================================
       OPEN PREVIEW
    ====================================================== */

    function openPreview() {

        generateReport();


        modalReportContainer.innerHTML =
            "";


        const clone =
            document
                .getElementById(
                    "printArea"
                )
                .cloneNode(true);


        clone.classList.remove(
            "print-area"
        );


        modalReportContainer.appendChild(
            clone
        );


        previewModal
            .classList
            .add("active");
        return true;

    }


    /* =====================================================
       CLOSE PREVIEW
    ====================================================== */

    function closePreview() {

        previewModal
            .classList
            .remove("active");

    }


    /* =====================================================
       SPLIT ACTION MENU
    ====================================================== */

    const reportActionsSplit = document.getElementById("reportActionsSplit");
    const reportActionsToggle = document.getElementById("reportActionsToggle");
    const reportActionsMenu = document.getElementById("reportActionsMenu");
    const reportActionsMain = document.getElementById("newReportBtn");

    function setReportActionsMenu(open) {
        if (!reportActionsMenu || !reportActionsToggle || !reportActionsMain) return;
        reportActionsMenu.hidden = !open;
        reportActionsToggle.setAttribute("aria-expanded", String(open));
        reportActionsMain.setAttribute("aria-expanded", String(open));
        reportActionsToggle.setAttribute("aria-label", open ? "Hide report actions" : "Show report actions");
    }

    reportActionsToggle?.addEventListener("click", () => {
        setReportActionsMenu(reportActionsMenu?.hidden !== false);
    });

    reportActionsMenu?.addEventListener("click", event => {
        if (event.target.closest("button")) setReportActionsMenu(false);
    });

    document.addEventListener("click", event => {
        if (reportActionsSplit && !reportActionsSplit.contains(event.target)) setReportActionsMenu(false);
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && reportActionsMenu && !reportActionsMenu.hidden) {
            setReportActionsMenu(false);
            reportActionsToggle?.focus();
        }
    });

    /* =====================================================
       EVENT LISTENERS
    ====================================================== */

    document.getElementById("saveDraftBtn")?.addEventListener("click", () => saveDraft(false));
    document.getElementById("saveReportBtn")?.addEventListener("click", saveReportToBrowser);
    document.getElementById("savedReportsBtn")?.addEventListener("click", openSavedReports);

    document.getElementById("closeSavedReportsBtn")?.addEventListener(
        "click",
        closeSavedReports
    );

    document.querySelector("#savedReportsModal .modal-backdrop")?.addEventListener(
        "click",
        closeSavedReports
    );

    document.getElementById("clearSavedReportsBtn")?.addEventListener(
        "click",
        clearSavedReports
    );
    document.getElementById("exportDataBtn")?.addEventListener("click", exportAllData);
    const importDataBtn = document.getElementById("importDataBtn");
    const importDataFile = document.getElementById("importDataFile");
    importDataBtn?.addEventListener("click", () => importDataFile?.click());
    importDataFile?.addEventListener("change", async () => {
        await importAllData(importDataFile.files?.[0]);
        importDataFile.value = "";
    });

    addSectionBtn.addEventListener(
        "click",
        () => {

            addSection();

            generateReport();

        }
    );


    const quickTemplateSelect = document.getElementById("quickTemplateSelect");
    const loadSelectedTemplatesBtn = document.getElementById("loadSelectedTemplatesBtn");
    const templateSearchInput = document.getElementById("templateSearchInput");
    const templateSelectionCount = document.getElementById("templateSelectionCount");
    const selectVisibleTemplatesBtn = document.getElementById("selectVisibleTemplatesBtn");
    const clearTemplateSelectionBtn = document.getElementById("clearTemplateSelectionBtn");
    const templateDropdown = document.getElementById("templateDropdown");
    const templateDropdownToggle = document.getElementById("templateDropdownToggle");
    const templateDropdownPanel = document.getElementById("templateDropdownPanel");
    const templateOptionsList = document.getElementById("templateOptionsList");

    if (quickTemplateSelect) {
        // The native select remains the source of truth for the existing template loader.
        const placeholder = Array.from(quickTemplateSelect.options).find(option => !option.value);
        const options = Array.from(quickTemplateSelect.options).filter(option => option.value);
        const groups = new Map();
        const inferDepartment = option => {
            const suffix = option.textContent.match(/\s+—\s+(.+)$/);
            if (suffix) return suffix[1].trim();
            const label = option.textContent.toLowerCase();
            if (/cbc|blood|platelet|reticul|smear|sickl|coombs|haemoglobin|hemoglobin|marrow|coag|factor|malaria blood/.test(label)) return "Haematology & Coagulation";
            if (/urine|stool|semen|csf|fluid|pregnancy/.test(label)) return "Clinical Pathology";
            if (/hiv|hcv|hbs|widal|vdrl|dengue|hepatitis|rubella|toxoplasma|cmv|ebv|syphilis|chikungunya|leptospira|scrub/.test(label)) return "Serology & Infectious Disease";
            if (/fnac|pap|cyto|biopsy|histopath|frozen|immunohistochemistry/.test(label)) return "Histopathology & Cytopathology";
            if (/culture|gram|afb|fungal|k[oO]h|sputum|throat|pus/.test(label)) return "Microbiology";
            if (/tsh|thyroid|hormone|prolactin|fsh|lh|cortisol|testosterone|estradiol|progesterone|amh|acth/.test(label)) return "Endocrinology";
            if (/ana|autoimmune|rheumatoid|complement|immunoglobulin|anca|dsdna|ccp/.test(label)) return "Immunology";
            if (/cea|ca[- ]?125|ca[- ]?19|ca[- ]?15|afp|psa|tumou?r/.test(label)) return "Tumour Markers";
            if (/blood group|crossmatch|transfusion|antibody screen|component/.test(label)) return "Blood Bank";
            return "Biochemistry & Core Panels";
        };
        options.forEach(option => {
            const department = inferDepartment(option);
            if (!groups.has(department)) groups.set(department, []);
            groups.get(department).push(option);
        });
        quickTemplateSelect.replaceChildren();
        if (placeholder) {
            placeholder.textContent = "Select one or more templates...";
            placeholder.disabled = true;
            placeholder.hidden = true;
            quickTemplateSelect.appendChild(placeholder);
        }
        groups.forEach((groupOptions, department) => {
            const group = document.createElement("optgroup");
            group.label = department;
            groupOptions.forEach(option => group.appendChild(option));
            quickTemplateSelect.appendChild(group);
        });

        const syncTemplateCheckboxes = () => {
            templateOptionsList?.querySelectorAll("[data-template-value]").forEach(input => {
                const option = Array.from(quickTemplateSelect.options).find(item => item.value === input.dataset.templateValue);
                input.checked = Boolean(option?.selected);
            });
        };
        const updateTemplateSelectionCount = () => {
            const count = Array.from(quickTemplateSelect.selectedOptions).filter(option => option.value).length;
            if (templateSelectionCount) templateSelectionCount.textContent = count + " selected";
            syncTemplateCheckboxes();
        };

        if (templateOptionsList) {
            templateOptionsList.replaceChildren();
            groups.forEach((groupOptions, department) => {
                const groupElement = document.createElement("section");
                groupElement.className = "template-option-group";
                groupElement.dataset.department = department.toLowerCase();
                const heading = document.createElement("h4");
                heading.className = "template-option-group-title";
                heading.textContent = department;
                groupElement.appendChild(heading);
                groupOptions.forEach(option => {
                    const label = document.createElement("label");
                    label.className = "template-option-row";
                    label.dataset.searchText = (option.textContent + " " + department).toLowerCase();
                    const checkbox = document.createElement("input");
                    checkbox.type = "checkbox";
                    checkbox.value = option.value;
                    checkbox.dataset.templateValue = option.value;
                    checkbox.checked = option.selected;
                    checkbox.setAttribute("aria-label", option.textContent.trim());
                    const name = document.createElement("span");
                    name.className = "template-option-name";
                    name.textContent = option.textContent.trim();
                    label.append(checkbox, name);
                    groupElement.appendChild(label);
                });
                templateOptionsList.appendChild(groupElement);
            });
        }

        const filterTemplateOptions = () => {
            const query = (templateSearchInput?.value || "").trim().toLowerCase();
            quickTemplateSelect.querySelectorAll("option").forEach(option => {
                if (option.value) {
                    const group = option.parentElement;
                    option.hidden = Boolean(query) && !(option.textContent + " " + (group.label || "")).toLowerCase().includes(query);
                }
            });
            templateOptionsList?.querySelectorAll(".template-option-group").forEach(group => {
                let visible = 0;
                group.querySelectorAll(".template-option-row").forEach(row => {
                    const matches = !query || row.dataset.searchText.includes(query);
                    row.hidden = !matches;
                    if (matches) visible++;
                });
                group.hidden = visible === 0;
            });
            if (templateOptionsList) {
                let empty = templateOptionsList.querySelector(".template-empty");
                const any = Array.from(templateOptionsList.querySelectorAll(".template-option-group")).some(group => !group.hidden);
                if (!empty) { empty = document.createElement("p"); empty.className = "template-empty"; empty.textContent = "No matching tests found."; templateOptionsList.appendChild(empty); }
                empty.hidden = any;
            }
        };

        const setTemplateDropdownOpen = open => {
            if (!templateDropdownPanel || !templateDropdownToggle) return;
            templateDropdownPanel.hidden = !open;
            templateDropdownToggle.setAttribute("aria-expanded", String(open));
            templateDropdown?.classList.toggle("is-open", open);
            if (open) {
                filterTemplateOptions();
                window.setTimeout(() => templateSearchInput?.focus(), 0);
            }
        };
        templateDropdownToggle?.addEventListener("click", () => {
            setTemplateDropdownOpen(templateDropdownPanel?.hidden !== false);
        });
        templateOptionsList?.addEventListener("change", event => {
            const checkbox = event.target.closest("[data-template-value]");
            if (!checkbox) return;
            const option = Array.from(quickTemplateSelect.options).find(item => item.value === checkbox.dataset.templateValue);
            if (option) option.selected = checkbox.checked;
            updateTemplateSelectionCount();
        });
        templateSearchInput?.addEventListener("input", filterTemplateOptions);
        quickTemplateSelect.addEventListener("change", updateTemplateSelectionCount);
        selectVisibleTemplatesBtn?.addEventListener("click", () => {
            Array.from(quickTemplateSelect.options).forEach(option => {
                if (option.value && !option.hidden && !option.disabled) option.selected = true;
            });
            updateTemplateSelectionCount();
        });
        clearTemplateSelectionBtn?.addEventListener("click", () => {
            Array.from(quickTemplateSelect.options).forEach(option => { option.selected = false; });
            updateTemplateSelectionCount();
        });
        document.addEventListener("click", event => {
            if (templateDropdown && !templateDropdown.contains(event.target)) setTemplateDropdownOpen(false);
        });
        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && templateDropdownPanel && !templateDropdownPanel.hidden) {
                setTemplateDropdownOpen(false);
                templateDropdownToggle?.focus();
            }
        });
        updateTemplateSelectionCount();
    }

    if (quickTemplateSelect && loadSelectedTemplatesBtn) {
        loadSelectedTemplatesBtn.addEventListener("click", () => {
            const selectedTypes = Array.from(quickTemplateSelect.selectedOptions).map(option => option.value).filter(Boolean);
            if (selectedTypes.length) loadQuickTemplate(selectedTypes);
            if (templateDropdownPanel) templateDropdownPanel.hidden = true;
            templateDropdownToggle?.setAttribute("aria-expanded", "false");
            templateDropdown?.classList.remove("is-open");
        });
    }


    clearSectionsBtn.addEventListener(
        "click",
        clearSections
    );


    generateBtn.addEventListener(
        "click",
        generateReport
    );


    printBtn.addEventListener(
        "click",
        printReport
    );


    printBtnBottom.addEventListener(
        "click",
        printReport
    );


    newReportBtn.addEventListener(
        "click",
        newReport
    );


    resetBtn.addEventListener(
        "click",
        resetForm
    );


    previewBtn.addEventListener(
        "click",
        openPreview
    );


    closePreviewBtn.addEventListener(
        "click",
        closePreview
    );


    closePreviewBtn2.addEventListener(
        "click",
        closePreview
    );


    modalPrintBtn.addEventListener(
        "click",
        () => {

            closePreview();

            setTimeout(
                printReport,
                150
            );

        }
    );


    previewModal
        .querySelector(
            ".modal-backdrop"
        )
        .addEventListener(
            "click",
            closePreview
        );


    /* =====================================================
       VITAMIN D DEFAULT REMARKS
    ====================================================== */

    const vitaminDInterpretationRemarks = `INTERPRETATION

LEVEL — REFERENCE RANGE (ng/mL) — COMMENTS

Severe deficiency — < 10
Could be associated with osteomalacia or rickets.

Mild to moderate deficiency — 10–19
May be associated with increased risk of osteoporosis or secondary hyperparathyroidism.

Optimum levels — 20–50
Optimum levels in the healthy population; patients with bone disease may benefit from higher levels within this range.

Increased risk of hypercalciuria — 51–80
Sustained levels 25OH–VitD along with prolonged calcium supplementation may lead to hypercalciuria and decreased renal function.

Toxicity possible — > 80
High risk for toxic effects.

NOTE
- The assay measures both D2 (Ergocalciferol) and D3 (Cholecalciferol) metabolites of vitamin D.
- 25 (OH) D is influenced by sunlight, latitude, skin pigmentation, sunscreen use and hepatic function.
- Optimal calcium absorption requires vitamin D 25 (OH) levels exceeding 50 ng/mL.
- It shows seasonal variation, with values being 40–50% lower in winter than in summer.
- Levels vary with age and are increased in pregnancy.

DECREASED LEVELS
- Inadequate exposure to sunlight
- Dietary deficiency
- Vitamin D malabsorption
- Severe Hepatocellular disease
- Drugs like Anticonvulsants
- Nephrotic syndrome

INCREASED LEVELS
- Vitamin D intoxication

This is a clinical interpretation chart for vitamin D (25OH–VitD) levels, detailing deficiency, optimal ranges, and toxicity thresholds, along with influencing factors and associated conditions.`;

    // Vitamin D interpretation is loaded when the Vitamin D template is selected.


    /* =====================================================
       GENERAL FORM INPUT EVENTS
    ====================================================== */

    document
        .querySelectorAll(
            "#patientName, #patientId, #sampleId, #age, #dateOfBirth, #gender, #mobile, #refDoctor, #department, #collectionDate, #collectionTime, #reportDate, #reportTime, #specimen, #clinicalHistory, #method, #remarks"
        )
        .forEach(element => {

            element.addEventListener(
                "input",
                generateReport
            );

            element.addEventListener(
                "change",
                generateReport
            );

        });




    const dateOfBirthInput = document.getElementById("dateOfBirth");
    if (dateOfBirthInput) {
        const today = new Date();
        dateOfBirthInput.max = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    }

    document.addEventListener("input", event => {
        if (event.target.matches("input, textarea, select")) {
            scheduleDraftSave();
        }
    });

    document.addEventListener("change", event => {
        if (event.target.matches("input, textarea, select")) {
            scheduleDraftSave();
        }
    });

    /* =====================================================
       PWA / OFFLINE SUPPORT
    ====================================================== */

    let deferredInstallPrompt = null;
    const installAppBtn = document.getElementById("installAppBtn");

    window.addEventListener("beforeinstallprompt", event => {
        event.preventDefault();
        deferredInstallPrompt = event;
        if (installAppBtn) {
        installAppBtn.addEventListener("click", async () => {
            if (!deferredInstallPrompt) return;
            const installPrompt = deferredInstallPrompt;
            installPrompt.prompt();
            await installPrompt.userChoice;
            deferredInstallPrompt = null;
            installAppBtn.hidden = true;
        });
        }
    });

    window.addEventListener("appinstalled", () => {
        deferredInstallPrompt = null;
        if (installAppBtn) installAppBtn.hidden = true;
        if (typeof showToast === "function") showToast("BLSSNVJ21 installed");
    });

    if ("serviceWorker" in navigator) {
        window.addEventListener("load", () => {
            navigator.serviceWorker.register(new URL("./sw.js", document.baseURI), { scope: new URL("./", document.baseURI).pathname })
                .then(registration => {
                    registration.update();

                    registration.addEventListener("updatefound", () => {
                        const newWorker = registration.installing;
                        if (!newWorker) return;

                        newWorker.addEventListener("statechange", () => {
                            if (
                                newWorker.state === "installed" &&
                                navigator.serviceWorker.controller
                            ) {
                                showToast("New version available — reload the app");
                            }
                        });
                    });
                })
                .catch(error => {
                    console.warn("PWA service worker registration failed:", error);
                });
        });
    }

    /* =====================================================
       ONLINE / OFFLINE STATUS
    ====================================================== */

    function updateConnectionStatus() {
        if (navigator.onLine) {
            showToast("Online — latest app version connected");
        } else {
            showToast("Offline — app remains available");
        }
    }

    window.addEventListener("online", updateConnectionStatus);
    window.addEventListener("offline", updateConnectionStatus);


    /* =====================================================
       KEYBOARD SHORTCUTS
    ====================================================== */

    document.addEventListener("keydown", event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "p") {
            event.preventDefault();
            printReport();
        }

        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            generateReport();
            showToast("Report refreshed");
        }

        if (event.key === "Escape" && previewModal.classList.contains("active")) {
            closePreview();
        }
    });


    /* =====================================================
       INITIALIZATION
    ====================================================== */

    const today = new Date();

    const dateString =
        today.getFullYear() +
        "-" +
        String(today.getMonth() + 1).padStart(2, "0") +
        "-" +
        String(today.getDate()).padStart(2, "0");


    document.getElementById(
        "reportDate"
    ).value =
        dateString;


    addSection();

    generateReport();

    migrateLegacyReportsOnce().then(async () => {
        // Every fresh visit to the report creator starts with a blank report.
        // Keep saved reports intact; discard only the automatically saved working draft.
        clearTimeout(draftSaveTimer);
        const store = readStore();
        if (store.draft) {
            store.draft = null;
            writeStore(store);
        }
        updateStorageStatus("Ready for a new report");
        await renderSavedReports();
    });

    // Browsers may restore this page from the back-forward cache without reloading it.
    // Treat that as a page revisit too, so an old patient's unsaved data is not shown.
    window.addEventListener("pageshow", event => {
        if (event.persisted) {
            clearTimeout(draftSaveTimer);
            resetForm(true);
        }
    });
});


/* Fit the complete print DOM after the repeating patient header is prepared.
   The beforeprint listeners run in registration order: prepare first, fit second. */
let reportPrintZoomBefore = null;

function fitReportOnSinglePrintedPage() {
    const printArea = document.getElementById("printArea");
    if (!printArea) return;

    if (reportPrintZoomBefore === null) {
        reportPrintZoomBefore = printArea.style.getPropertyValue("zoom");
    }

    // Force layout after the print DOM has been restructured.
    printArea.style.setProperty("zoom", "1");
    const measuredHeight = Math.max(
        printArea.scrollHeight || 0,
        printArea.getBoundingClientRect().height || 0
    );

    // A4 at 96 CSS px/in, less 25 mm header and 20 mm footer areas.
    // 297 mm page height - 45 mm reserved = about 952 CSS pixels.
    const printableHeight = 952;
    const scale = measuredHeight > printableHeight
        ? printableHeight / measuredHeight
        : 1;

    printArea.style.setProperty("zoom", String(scale));
}

function restoreReportPrintZoom() {
    const printArea = document.getElementById("printArea");
    if (printArea) {
        if (reportPrintZoomBefore) {
            printArea.style.setProperty("zoom", reportPrintZoomBefore);
        } else {
            printArea.style.removeProperty("zoom");
        }
    }
    reportPrintZoomBefore = null;
}

window.addEventListener("beforeprint", fitReportOnSinglePrintedPage);
window.addEventListener("afterprint", restoreReportPrintZoom);
