/***********************************************************************
  Shared Application Logic (script.js)
  Covers:
  - Student login / logout with username (Jsmith format)
  - Session management via sessionStorage
  - Course search with live backend data
  - Session registration with prerequisite & capacity enforcement
  - Enrollment page: view & drop sessions, credit hour summary
  - Instructor login / schedule view
  - Mobile hamburger menu
  - Toast notifications
************************************************************************/


/***********************************************************************
  1) API + Live Data Layer
************************************************************************/

const API_BASE = "http://localhost:3001";

let students = [];
let instructors = [];
let courses = [];
let sessions = [];
let enrollments = {};
let waitlistData = {};

async function apiGet(path){
  const res = await fetch(`${API_BASE}${path}`);
  let data = null;

  try {
    data = await res.json();
  } catch (e) {
    data = null;
  }

  if(!res.ok){
    throw new Error(data?.error || `GET ${path} failed`);
  }

  return data;
}

async function apiPost(path, body){
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  let data = null;

  try {
    data = await res.json();
  } catch (e) {
    data = null;
  }

  if(!res.ok){
    throw new Error(data?.error || `POST ${path} failed`);
  }

  return data;
}

async function loadInitialData(){
  try {
    const [
      studentsData,
      instructorsData,
      coursesData,
      sessionsData,
      enrollmentsData,
      waitlistRaw
    ] = await Promise.all([
      apiGet("/students"),
      apiGet("/instructors"),
      apiGet("/courses"),
      apiGet("/sessions"),
      apiGet("/enrollments/by-session"),
      apiGet("/waitlist/by-session")
    ]);

    students = studentsData.map(s => ({
      username: s.username,
      password: s.password,
      studentId: s.student_id,
      firstName: s.first_name,
      lastName: s.last_name,
      completedCourses: []
    }));

    instructors = instructorsData.map(i => ({
      id: i.instructor_id,
      name: i.name
    }));

    courses = coursesData.map(c => ({
      id: c.course_id,
      dept: c.dept,
      number: c.course_number,
      title: c.title,
      credits: c.credits,
      prereq: c.prereq_id || "None",
      prereqId: c.prereq_id,
      modality: c.modality,
      max: c.max_capacity
    }));

    sessions = sessionsData.map(s => ({
      sessionId: s.session_id,
      courseId: s.course_id,
      instructorId: s.instructor_id,
      day: s.day,
      time: s.time,
      room: s.room,
      modality: s.modality,
      instructorName: s.instructor_name || "TBA",
      courseTitle: s.course_title || "",
      credits: s.credits || 0,
      maxCapacity: s.max_capacity || 0
    }));

    enrollments  = enrollmentsData || {};
    waitlistData = waitlistRaw     || {};
  } catch (error) {
    console.error("Error loading initial data:", error);
    showToast("Failed to load data from backend.", "error");
  }
}


/***********************************************************************
  2) Utility Helpers
************************************************************************/

function $(id){ return document.getElementById(id); }

function courseById(courseId){
  return courses.find(c => c.id === courseId);
}

function instructorById(instructorId){
  return instructors.find(i => i.id === instructorId);
}

function studentByUsername(username){
  return students.find(s => s.username.toLowerCase() === username.toLowerCase());
}

function studentById(studentId){
  return students.find(s => s.studentId === studentId);
}

function renderTableRows(tbody, rowsHtml){
  tbody.innerHTML = rowsHtml;
}

function modalityBadge(modality){
  const map = { "In-Person":"badge-green", "Hybrid":"badge-blue", "Online":"badge-gold" };
  return `<span class="badge ${map[modality] || 'badge-gold'}">${modality}</span>`;
}

function capBar(current, max){
  const pct = max > 0 ? Math.min(100, Math.round((current / max) * 100)) : 0;
  const cls = pct >= 90 ? "danger" : pct >= 70 ? "warn" : "";
  return `
    <div style="white-space:nowrap;">
      <span class="cap-bar"><span class="cap-bar-fill ${cls}" style="width:${pct}%"></span></span>
      <small>${current} / ${max}</small>
    </div>`;
}

function showToast(message, type = "success"){
  const existing = document.querySelector(".toast");
  if(existing) existing.remove();

  const toast = document.createElement("div");
  toast.className = `toast alert alert-${type}`;
  toast.style.cssText = `
    position:fixed; bottom:24px; right:24px; z-index:9999;
    min-width:280px; max-width:420px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.15);
    animation: slideIn 0.25s ease;
  `;
  toast.innerHTML = `
    <style>@keyframes slideIn{from{transform:translateX(40px);opacity:0}to{transform:none;opacity:1}}</style>
    ${message}
  `;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transition = "opacity 0.3s";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}


/***********************************************************************
  3) Student Session Management
************************************************************************/

function getLoggedInStudent(){
  const data = sessionStorage.getItem("studentSession");
  if(!data) return null;
  try { return JSON.parse(data); } catch(e) { return null; }
}

function setStudentSession(student){
  sessionStorage.setItem("studentSession", JSON.stringify({
    studentId: student.studentId,
    username: student.username,
    firstName: student.firstName,
    lastName: student.lastName,
    completedCourses: student.completedCourses,
  }));
}

function clearStudentSession(){
  sessionStorage.removeItem("studentSession");
}

function requireStudentLogin(){
  if(!getLoggedInStudent()){
    window.location.href = "student-login.html";
  }
}

function redirectIfLoggedIn(){
  if(getLoggedInStudent()){
    window.location.href = "index.html";
  }
}


/***********************************************************************
  4) Navbar
************************************************************************/

function renderNavUser(){
  const student = getLoggedInStudent();
  const nav = document.getElementById("mainNav");
  if(!nav) return;

  const existing = document.getElementById("navUserWidget");
  if(existing) existing.remove();

  if(student){
    const widget = document.createElement("div");
    widget.id = "navUserWidget";
    widget.className = "nav-user";
    widget.innerHTML = `
      <span class="nav-user-name">👤 ${student.firstName} ${student.lastName}</span>
      <button class="btn-nav-logout" id="btnNavLogout">Log Out</button>
    `;
    nav.appendChild(widget);

    document.getElementById("btnNavLogout").addEventListener("click", () => {
      clearInactivityTimers();
      clearStudentSession();
      window.location.href = "student-login.html";
    });
  } else {
    const widget = document.createElement("div");
    widget.id = "navUserWidget";
    widget.className = "nav-user";
    widget.innerHTML = `<a href="student-login.html" class="btn-nav-login">Student Login</a>`;
    nav.appendChild(widget);
  }
}


/***********************************************************************
  5) Mobile Hamburger Menu
************************************************************************/

function initHamburger(){
  const btn = $("hamburgerBtn");
  const nav = $("mainNav");
  if(!btn || !nav) return;

  btn.addEventListener("click", () => {
    const open = nav.classList.toggle("nav-open");
    btn.classList.toggle("is-open", open);
    btn.setAttribute("aria-expanded", open);
  });

  nav.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      nav.classList.remove("nav-open");
      btn.classList.remove("is-open");
      btn.setAttribute("aria-expanded", false);
    });
  });
}


/***********************************************************************
  6) Student Login Page Logic
************************************************************************/

function fillDemo(username, password){
  const u = $("loginUsername");
  const p = $("loginPassword");
  if(u) u.value = username;
  if(p) p.value = password;
  if(u) u.focus();
}

async function handleStudentLogin(){
  const username = $("loginUsername")?.value?.trim();
  const password = $("loginPassword")?.value?.trim();

  if(!username || !password){
    showLoginError("Please enter your username and password.");
    return;
  }

  try {
    const data = await apiPost("/login", { username, password });
    const student = data.student;

    const completed = await apiGet(`/students/${student.student_id}/completed-courses`);

    const sessionStudent = {
      studentId: student.student_id,
      username: student.username,
      firstName: student.first_name,
      lastName: student.last_name,
      completedCourses: completed.map(c => c.course_id)
    };

    setStudentSession(sessionStudent);
    window.location.href = "index.html";
  } catch (error) {
    showLoginError(error.message || "Incorrect username or password. Please try again.");
    if($("loginPassword")){
      $("loginPassword").value = "";
      $("loginPassword").focus();
    }
  }
}

function showLoginError(msg){
  const el = $("loginError");
  if(!el) return;
  el.textContent = msg;
  el.style.display = "block";
}


/***********************************************************************
  7) Prerequisite Validation
************************************************************************/

function checkPrerequisite(courseId, completedCourses){
  const course = courseById(courseId);
  if(!course || !course.prereqId) return { ok: true, msg: "" };

  if(!completedCourses.includes(course.prereqId)){
    return {
      ok: false,
      msg: `Missing prerequisite: ${course.prereq} must be completed before enrolling in ${course.id}.`
    };
  }
  return { ok: true, msg: "" };
}


/***********************************************************************
  8) Registration Validation
************************************************************************/

async function registerStudentForSession(studentId, sessionId){
  try {
    const result = await apiPost("/register", { studentId, sessionId });
    enrollments = await apiGet("/enrollments/by-session");
    return { ok: true, msg: result.message };
  } catch (error) {
    return { ok: false, msg: error.message };
  }
}


/***********************************************************************
  9) Drop Course
************************************************************************/

async function dropStudentFromSession(studentId, sessionId){
  try {
    const result = await apiPost("/drop", { studentId, sessionId });
    enrollments = await apiGet("/enrollments/by-session");
    return { ok: true, msg: result.message };
  } catch (error) {
    return { ok: false, msg: error.message };
  }
}


/***********************************************************************
  10) Waitlist Actions  (US#6)
************************************************************************/

async function executeWaitlist(sessId){
  const student = getLoggedInStudent();
  if(!student){ window.location.href = "student-login.html"; return; }

  try {
    const result = await apiPost("/waitlist", { studentId: student.studentId, sessionId: sessId });
    waitlistData = await apiGet("/waitlist/by-session");
    showToast(result.message, "success");
  } catch(e) {
    showToast(e.message, "error");
  }
  loadRegistrationDisplay();
}

async function executeLeaveWaitlist(sessId){
  const student = getLoggedInStudent();
  if(!student) return;

  try {
    const result = await apiPost("/waitlist/leave", { studentId: student.studentId, sessionId: sessId });
    waitlistData = await apiGet("/waitlist/by-session");
    showToast(result.message, "success");
  } catch(e) {
    showToast(e.message, "error");
  }

  if($("registrationTableBody")) loadRegistrationDisplay();
  if($("enrollmentTableBody"))   loadEnrollmentPage();
}


/***********************************************************************
  11) Course Search Page
************************************************************************/

function searchCourses(){
  const query  = $("courseInput")?.value?.trim()?.toLowerCase() || "";
  const dept   = $("deptFilter")?.value?.trim()?.toUpperCase() || "";
  const num    = $("courseNumberFilter")?.value?.trim() || "";
  const instr  = $("instructorFilter")?.value?.trim()?.toUpperCase() || "";
  const credit = $("creditFilter")?.value || "";
  const tod    = $("timeFilter")?.value || "";   // US#8 time-of-day

  const matches = courses.filter(c => {
    const deptOk   = !dept   || c.dept === dept;
    const numOk    = !num    || c.number === num;
    const queryOk  = !query  || c.id.toLowerCase().includes(query) || c.title.toLowerCase().includes(query);
    const instrOk  = !instr  || sessions.some(s => s.courseId === c.id && s.instructorId === instr);
    const creditOk = !credit || c.credits === parseInt(credit);

    // US#8 — time-of-day: pass if any session for this course matches the window
    const todOk = !tod || sessions.some(s => {
      if (s.courseId !== c.id) return false;
      const startMin = calParseTimeToMinutes((s.time || "").split("-")[0].trim());
      if (startMin === null) return false;
      if (tod === "morning")   return startMin < 12 * 60;
      if (tod === "afternoon") return startMin >= 12 * 60 && startMin < 17 * 60;
      if (tod === "evening")   return startMin >= 17 * 60;
      return true;
    });

    return deptOk && numOk && queryOk && instrOk && creditOk && todOk;
  });

  const resultsEl = $("courseResults");
  const noResults = $("noResultsMessage");
  if(!resultsEl) return;

  if(matches.length === 0){
    resultsEl.innerHTML = "";
    if(noResults) noResults.style.display = "block";
    return;
  }

  if(noResults) noResults.style.display = "none";

  const tableHtml = `
    <div class="table-wrapper">
      <table class="table">
        <thead>
          <tr>
            <th>Course</th>
            <th>Credits</th>
            <th>Professor</th>
            <th>Prerequisite</th>
            <th>Modality</th>
            <th>Capacity</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody>
          ${matches.map(c => {
            const sess    = sessions.find(s => s.courseId === c.id);
            const instrObj = sess ? instructorById(sess.instructorId) : null;
            const prof    = instrObj ? instrObj.name : (sess?.instructorName || "TBA");
            return `
              <tr>
                <td><strong>${c.id}</strong><br><small style="color:var(--muted)">${c.title}</small></td>
                <td>${c.credits}</td>
                <td>${prof}</td>
                <td>${c.prereq || "None"}</td>
                <td>${modalityBadge(c.modality)}</td>
                <td>${c.max}</td>
                <td><button class="btn btn-secondary" style="padding:6px 12px;font-size:0.78rem;min-height:36px;"
                      onclick="openCourseModal('${c.id}')">View</button></td>
              </tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>`;

  resultsEl.innerHTML = tableHtml;
}

function filterCourses(){ searchCourses(); }


/***********************************************************************
  US#4 — Course Detail Modal
************************************************************************/

async function openCourseModal(courseId){
  const modal   = $("courseModal");
  const content = $("modalContent");
  if(!modal || !content) return;

  content.innerHTML = `<p style="color:var(--muted);padding:20px 0;">Loading…</p>`;
  modal.style.display = "flex";
  document.body.style.overflow = "hidden";

  let detail;
  try {
    detail = await apiGet(`/courses/${courseId}`);
  } catch(e) {
    content.innerHTML = `<p style="color:#c0392b;">Failed to load course details.</p>`;
    return;
  }

  const { course, sessions: courseSessions } = detail;

  const descHtml = course.description
    ? `<p class="modal-section-label">Description</p>
       <p class="modal-description">${course.description}</p>`
    : "";

  const syllabusHtml = course.syllabus_url
    ? `<p class="modal-section-label">Syllabus</p>
       <a class="modal-syllabus" href="${course.syllabus_url}" target="_blank" rel="noopener">📄 View Syllabus</a>`
    : "";

  const sessRows = courseSessions.map(s => {
    const cap   = course.max_capacity || 0;
    const enrl  = parseInt(s.enrolled_count) || 0;
    return `
      <tr>
        <td>${s.session_id}</td>
        <td>${s.instructor_name}</td>
        <td>${s.day} ${s.time}</td>
        <td>${s.room}</td>
        <td>${modalityBadge(s.modality)}</td>
        <td>${capBar(enrl, cap)}</td>
      </tr>`;
  }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:20px;">No sessions scheduled.</td></tr>`;

  content.innerHTML = `
    <div class="modal-header">
      <h3 id="modalCourseTitle">${course.course_id} — ${course.title}</h3>
      <div class="modal-meta">
        <span class="badge badge-gold">${course.credits} cr.</span>
        ${modalityBadge(course.modality)}
        <span style="font-size:0.85rem;">Prereq: <strong>${course.prereq_id || "None"}</strong></span>
      </div>
    </div>
    ${descHtml}
    ${syllabusHtml}
    <p class="modal-section-label">Available Sessions</p>
    <div class="table-wrapper">
      <table class="table">
        <thead>
          <tr><th>Session</th><th>Instructor</th><th>Schedule</th><th>Room</th><th>Modality</th><th>Capacity</th></tr>
        </thead>
        <tbody>${sessRows}</tbody>
      </table>
    </div>`;
}

function closeCourseModal(){
  const modal = $("courseModal");
  if(modal) modal.style.display = "none";
  document.body.style.overflow = "";
}


/***********************************************************************
  12) Registration Page
************************************************************************/

function loadRegistrationDisplay(){
  const dept  = $("regDeptFilter")?.value || "All";
  const num   = $("regNumFilter")?.value?.trim() || "";
  const tbody = $("registrationTableBody");
  if(!tbody) return;

  const student = getLoggedInStudent();
  if(!student) return;

  const available = sessions.filter(s => {
    const c = courseById(s.courseId);
    if(!c) return false;
    return (dept === "All" || c.dept === dept) && (!num || c.number === num);
  });

  if(available.length === 0){
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--muted);">No sessions match your filters.</td></tr>`;
    return;
  }

  const html = available.map(s => {
    const c = courseById(s.courseId);
    const instr = instructorById(s.instructorId);
    const profName = instr ? instr.name : (s.instructorName || "TBA");
    const currentCount  = (enrollments[s.sessionId]  || []).length;
    const waitQueue     = waitlistData[s.sessionId]  || [];
    const waitlistCount = waitQueue.length;
    const isFull        = currentCount >= c.max;
    const isEnrolled    = (enrollments[s.sessionId]  || []).includes(student.studentId);
    const isWaitlisted  = waitQueue.includes(student.studentId);
    const waitPos       = isWaitlisted ? waitQueue.indexOf(student.studentId) + 1 : 0;

    const dot = isFull
      ? `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#e74c3c;margin-right:5px;" title="Full"></span>`
      : `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#27ae60;margin-right:5px;" title="Open"></span>`;

    // US#6 — waitlist button states
    const btn = isEnrolled
      ? `<span class="badge badge-green">✓ Enrolled</span>`
      : isWaitlisted
        ? `<button class="btn btn-secondary" onclick="executeLeaveWaitlist('${s.sessionId}')">
             <span class="badge badge-orange" style="margin-right:5px;">#${waitPos}</span>Leave Waitlist
           </button>`
        : isFull
          ? `<button class="btn btn-primary" onclick="executeWaitlist('${s.sessionId}')">Join Waitlist</button>`
          : `<button class="btn btn-primary" onclick="executeRegistration('${s.sessionId}')">Register</button>`;

    return `
      <tr>
        <td><strong>${c.dept} ${c.number}</strong><br><small style="color:var(--muted)">${c.title}</small></td>
        <td>${s.sessionId}</td>
        <td>${profName}</td>
        <td>${s.day} ${s.time}<br><small style="color:var(--muted)">${s.room}</small></td>
        <td>${c.prereq || "None"}</td>
        <td>
          ${dot}${capBar(currentCount, c.max)}
          ${waitlistCount > 0 ? `<br><small style="color:var(--muted)">${waitlistCount} waiting</small>` : ""}
        </td>
        <td>${btn}</td>
      </tr>`;
  }).join("");

  renderTableRows(tbody, html);
}

async function executeRegistration(sessId){
  const student = getLoggedInStudent();
  if(!student){
    window.location.href = "student-login.html";
    return;
  }

  // Fast client-side prereq check before hitting the backend
  const sess = sessions.find(s => s.sessionId === sessId);
  if(sess){
    const prereqCheck = checkPrerequisite(sess.courseId, student.completedCourses);
    if(!prereqCheck.ok){
      showToast(prereqCheck.msg, "error");
      return;
    }
  }

  const result = await registerStudentForSession(student.studentId, sessId);
  showToast(result.msg, result.ok ? "success" : "error");
  loadRegistrationDisplay();
}


/***********************************************************************
  12) Enrollment Page — Weekly Calendar Helpers
************************************************************************/

function calParseTimeToMinutes(timeStr) {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hours = parseInt(match[1]);
  const mins = parseInt(match[2]);
  const period = match[3].toUpperCase();
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return hours * 60 + mins;
}

function calParseSessionWindow(timeStr) {
  const parts = timeStr.split("-").map(p => p.trim());
  const start = calParseTimeToMinutes(parts[0]);
  const end = parts[1] ? calParseTimeToMinutes(parts[1]) : (start !== null ? start + 60 : null);
  return { start, end };
}

function calParseDays(dayStr) {
  if (!dayStr) return [];
  if (dayStr.includes("/")) return dayStr.split("/").map(d => d.trim());
  const abbr = { M:"Monday", T:"Tuesday", W:"Wednesday", R:"Thursday", F:"Friday", S:"Saturday", U:"Sunday" };
  if (/^[MTWRFSU]+$/.test(dayStr)) return [...dayStr].map(c => abbr[c]).filter(Boolean);
  return [dayStr.trim()];
}

function formatCalHour(hours) {
  const period = hours >= 12 ? "PM" : "AM";
  const h = hours > 12 ? hours - 12 : (hours === 0 ? 12 : hours);
  return `${h} ${period}`;
}

function renderWeeklyCalendar(myEnrollments) {
  const calEl = $("weeklyCalendar");
  if (!calEl) return;

  if (myEnrollments.length === 0) {
    calEl.innerHTML = "";
    return;
  }

  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  const START_MIN = 7 * 60;   // 7:00 AM
  const END_MIN   = 21 * 60;  // 9:00 PM
  const SLOT_MIN  = 30;
  const TOTAL_SLOTS = (END_MIN - START_MIN) / SLOT_MIN; // 28 slots

  const COLORS = ["#1a4db5","#16a085","#7d3c98","#b04e0f","#1a5276","#7b241c","#1a6b3c","#5d4037"];

  let html = `<div class="weekly-cal">`;

  // Header row
  html += `<div class="cal-header-cell cal-time-col"></div>`;
  DAYS.forEach(day => {
    html += `<div class="cal-header-cell">${day}</div>`;
  });

  // Background cells
  for (let slot = 0; slot < TOTAL_SLOTS; slot++) {
    const totalMins = START_MIN + slot * SLOT_MIN;
    const hrs  = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const isHour = mins === 0;
    const row = slot + 2;

    html += `<div class="cal-time-label${isHour ? " cal-time-label--hour" : ""}" style="grid-row:${row};grid-column:1">${isHour ? formatCalHour(hrs) : ""}</div>`;
    DAYS.forEach((_, di) => {
      html += `<div class="cal-bg-cell${isHour ? " cal-bg-cell--hour" : ""}" style="grid-row:${row};grid-column:${di + 2}"></div>`;
    });
  }

  // Course blocks
  myEnrollments.forEach((enr, idx) => {
    const days = calParseDays(enr.day);
    const { start, end } = calParseSessionWindow(enr.time || "");
    if (start === null || end === null) return;

    const startSlot = (start - START_MIN) / SLOT_MIN;
    const endSlot   = (end   - START_MIN) / SLOT_MIN;
    if (startSlot < 0 || endSlot > TOTAL_SLOTS || endSlot <= startSlot) return;

    const rowStart = Math.floor(startSlot) + 2;
    const rowEnd   = Math.ceil(endSlot)    + 2;
    const color    = COLORS[idx % COLORS.length];

    days.forEach(day => {
      const colIdx = DAYS.indexOf(day);
      if (colIdx === -1) return;

      html += `<div class="cal-course-block" style="grid-row:${rowStart}/${rowEnd};grid-column:${colIdx + 2};--course-color:${color}">
        <div class="cal-course-id">${enr.course_id}</div>
        <div class="cal-course-title">${enr.title}</div>
        <div class="cal-course-room">${enr.room}</div>
      </div>`;
    });
  });

  html += `</div>`;
  calEl.innerHTML = html;
}

let _enrollmentView = "list";

function setEnrollmentView(view) {
  _enrollmentView = view;
  const listEl = $("enrollmentListSection");
  const calEl  = $("weeklyCalendar");
  const btnList = $("btnListView");
  const btnCal  = $("btnCalView");
  if (!listEl || !calEl) return;

  if (view === "calendar") {
    listEl.style.display = "none";
    calEl.style.display  = "";
    if (btnList) { btnList.className = "btn btn-secondary"; }
    if (btnCal)  { btnCal.className  = "btn btn-primary";   }
  } else {
    listEl.style.display = "";
    calEl.style.display  = "none";
    if (btnList) { btnList.className = "btn btn-primary";   }
    if (btnCal)  { btnCal.className  = "btn btn-secondary"; }
  }
}

async function loadEnrollmentPage(){
  const tbody = $("enrollmentTableBody");
  if(!tbody) return;

  const student = getLoggedInStudent();
  if(!student) return;

  const subtitle = document.querySelector(".page-subtitle");
  if(subtitle){
    subtitle.innerHTML = `Viewing schedule for <strong>${student.firstName} ${student.lastName}</strong> (${student.username}) — Spring 2026`;
  }

  try {
    const [myEnrollments, myWaitlist] = await Promise.all([
      apiGet(`/students/${student.studentId}/enrollments`),
      apiGet(`/students/${student.studentId}/waitlist`)
    ]);

    const emptyEl   = $("enrollmentEmpty");
    const summaryEl = $("enrollmentSummary");

    if(myEnrollments.length === 0){
      tbody.innerHTML = "";
      if(emptyEl) emptyEl.style.display = "block";
      if(summaryEl) summaryEl.style.display = "none";
    } else {
      if(emptyEl) emptyEl.style.display = "none";
      if(summaryEl) summaryEl.style.display = "flex";

      const viewToggle = $("viewToggle");
      if(viewToggle) viewToggle.style.display = "flex";

      let totalCredits = 0;

      const rows = myEnrollments.map(row => {
        totalCredits += row.credits;
        return `
          <tr>
            <td><strong>${row.course_id}</strong><br><small style="color:var(--muted)">${row.title}</small></td>
            <td>${row.session_id}</td>
            <td>${row.instructor_name}</td>
            <td>${row.day} ${row.time}</td>
            <td>${row.room}</td>
            <td>${row.credits}</td>
            <td><button class="btn btn-danger" onclick="executeDrop('${row.session_id}')">Drop</button></td>
          </tr>`;
      }).join("");

      renderTableRows(tbody, rows);
      renderWeeklyCalendar(myEnrollments);

      if($("totalCourses")) $("totalCourses").textContent = myEnrollments.length;
      if($("totalCredits")) $("totalCredits").textContent = totalCredits;
    }

    // US#6 — waitlist section
    const waitlistSection = $("waitlistSection");
    const waitlistBody    = $("waitlistTableBody");
    if(waitlistSection && waitlistBody){
      if(myWaitlist.length > 0){
        waitlistSection.style.display = "";
        waitlistBody.innerHTML = myWaitlist.map(w => `
          <tr>
            <td><strong>${w.course_id}</strong><br><small style="color:var(--muted)">${w.title}</small></td>
            <td>${w.session_id}</td>
            <td>${w.instructor_name}</td>
            <td>${w.day} ${w.time}</td>
            <td><span class="badge badge-orange">#${w.position} of ${w.total_waiting}</span></td>
            <td><button class="btn btn-secondary" onclick="executeLeaveWaitlist('${w.session_id}')">Leave Waitlist</button></td>
          </tr>`).join("");
      } else {
        waitlistSection.style.display = "none";
      }
    }
  } catch (error) {
    console.error("Error loading enrollments:", error);
    showToast("Failed to load enrollments.", "error");
  }
}

async function executeDrop(sessId){
  const student = getLoggedInStudent();
  if(!student) return;

  const result = await dropStudentFromSession(student.studentId, sessId);
  showToast(result.msg, result.ok ? "success" : "error");
  loadEnrollmentPage();
}


/***********************************************************************
  13) Instructor Login & Schedule
************************************************************************/

function instructorLogin(){
  const id  = $("instructorId")?.value?.trim();
  const pwd = $("instructorPassword")?.value?.trim();

  if(!id || !pwd){
    if($("instructorLoginMsg")) $("instructorLoginMsg").textContent = "Please enter both ID and password.";
    return;
  }

  const exists = sessions.some(s => s.instructorId === id);
  if(!exists){
    if($("instructorLoginMsg")) $("instructorLoginMsg").textContent = "Instructor not found.";
    return;
  }

  localStorage.setItem("instructorId", id);
  if($("instructorLoginMsg")) $("instructorLoginMsg").textContent = `Logged in as ${id}.`;
  loadInstructorSchedule();
}

function instructorLogout(){
  localStorage.removeItem("instructorId");
  if($("scheduleCard")) $("scheduleCard").hidden = true;
  if($("btnInstructorLogout")) $("btnInstructorLogout").hidden = true;
  if($("instructorLoginMsg")) $("instructorLoginMsg").textContent = "Logged out.";
}

function loadInstructorSchedule(){
  const id = localStorage.getItem("instructorId");
  if(!id) return;

  const assigned = sessions.filter(s => s.instructorId === id);

  if($("scheduleCard")) $("scheduleCard").hidden = false;
  if($("btnInstructorLogout")) $("btnInstructorLogout").hidden = false;

  const tbody = $("instructorScheduleBody");
  if(!tbody) return;

  if(assigned.length === 0){
    if($("scheduleEmptyMsg")) $("scheduleEmptyMsg").hidden = false;
    renderTableRows(tbody, "");
    return;
  }

  if($("scheduleEmptyMsg")) $("scheduleEmptyMsg").hidden = true;

  const html = assigned.map(s => {
    const c = courseById(s.courseId);
    return `
      <tr>
        <td><strong>${c.id}</strong> — ${c.title}</td>
        <td>${s.sessionId}</td>
        <td>${s.day}</td>
        <td>${s.time}</td>
        <td>${s.room}</td>
        <td>${modalityBadge(s.modality)}</td>
      </tr>`;
  }).join("");

  renderTableRows(tbody, html);
}

function loadSessionEnrollment(sessionId){
  const listEl = $("enrollmentList");
  if(!listEl) return;

  const studs = enrollments[sessionId] || [];
  listEl.innerHTML = studs.length
    ? studs.map(s => `<li>${s}</li>`).join("")
    : "<li>No students enrolled.</li>";
}


/***********************************************************************
  14) Inactivity Timeout (15-minute session protection)
************************************************************************/

const INACTIVITY_LIMIT_MS = 15 * 60 * 1000;
const INACTIVITY_WARN_MS  = 14 * 60 * 1000;

let _idleTimer     = null;
let _idleWarnTimer = null;
let _idleWarnEl    = null;

function _removeIdleWarning(){
  if(_idleWarnEl){ _idleWarnEl.remove(); _idleWarnEl = null; }
}

function clearInactivityTimers(){
  clearTimeout(_idleTimer);
  clearTimeout(_idleWarnTimer);
  _removeIdleWarning();
}

function resetInactivityTimer(){
  clearInactivityTimers();

  _idleWarnTimer = setTimeout(() => {
    _idleWarnEl = document.createElement("div");
    _idleWarnEl.className = "toast alert alert-error";
    _idleWarnEl.style.cssText = `
      position:fixed; bottom:24px; right:24px; z-index:9999;
      min-width:280px; max-width:420px;
      background:#f39c12; border-color:#e67e22; color:#fff;
      box-shadow:0 4px 20px rgba(0,0,0,0.15); padding:14px 18px; border-radius:8px;
    `;
    _idleWarnEl.textContent = "Your session will expire in 1 minute. Move your mouse or press a key to stay logged in.";
    document.body.appendChild(_idleWarnEl);
  }, INACTIVITY_WARN_MS);

  _idleTimer = setTimeout(() => {
    if(!getLoggedInStudent()) return;
    clearStudentSession();
    _removeIdleWarning();
    showToast("You have been logged out due to 15 minutes of inactivity.", "error");
    setTimeout(() => { window.location.href = "student-login.html"; }, 2500);
  }, INACTIVITY_LIMIT_MS);
}

function initInactivityTimeout(){
  if(!getLoggedInStudent()) return;
  ["mousemove", "keydown", "click", "scroll", "touchstart"].forEach(evt =>
    document.addEventListener(evt, resetInactivityTimer, { passive: true })
  );
  resetInactivityTimer();
}


/***********************************************************************
  15) Page Initialization
************************************************************************/

document.addEventListener("DOMContentLoaded", async () => {

  initHamburger();
  renderNavUser();
  initInactivityTimeout();
  await loadInitialData();

  if($("btnStudentLogin")){
    redirectIfLoggedIn();

    $("btnStudentLogin").addEventListener("click", handleStudentLogin);

    [$("loginUsername"), $("loginPassword")].forEach(el => {
      if(el) el.addEventListener("keydown", e => {
        if(e.key === "Enter") handleStudentLogin();
      });
    });
  }

  const protectedPages = ["registrationTableBody", "enrollmentTableBody"];
  const onProtectedPage = protectedPages.some(id => $(id));
  if(onProtectedPage) requireStudentLogin();

  if($("btnInstructorLogin")){
    $("btnInstructorLogin").addEventListener("click", instructorLogin);
  }

  if($("btnInstructorLogout")){
    $("btnInstructorLogout").addEventListener("click", instructorLogout);
  }

  if($("instructorScheduleBody")){
    loadInstructorSchedule();
  }

  // US#4 — modal close handlers
  if($("modalCloseBtn")) $("modalCloseBtn").addEventListener("click", closeCourseModal);
  const modalOverlay = $("courseModal");
  if(modalOverlay) modalOverlay.addEventListener("click", e => { if(e.target === modalOverlay) closeCourseModal(); });
  document.addEventListener("keydown", e => { if(e.key === "Escape") closeCourseModal(); });

  if($("courseResults")){
    const btn = $("searchBtn");
    if(btn) btn.addEventListener("click", searchCourses);

    ["deptFilter","instructorFilter","courseNumberFilter","creditFilter","timeFilter"].forEach(id => {
      if($(id)) $(id).addEventListener("change", searchCourses);
      if($(id)) $(id).addEventListener("input",  searchCourses);
    });

    if($("courseInput")){
      $("courseInput").addEventListener("input", searchCourses);
      $("courseInput").addEventListener("keydown", e => {
        if(e.key === "Enter") searchCourses();
      });
    }

    searchCourses();
  }

  if($("registrationTableBody")){
    if($("btnSearchReg")) $("btnSearchReg").addEventListener("click", loadRegistrationDisplay);
    if($("regDeptFilter")) $("regDeptFilter").addEventListener("change", loadRegistrationDisplay);
    if($("regNumFilter")) $("regNumFilter").addEventListener("input", loadRegistrationDisplay);
    loadRegistrationDisplay();
  }

  if($("enrollmentTableBody")){
    await loadEnrollmentPage();

    if($("btnListView")) $("btnListView").addEventListener("click", () => setEnrollmentView("list"));
    if($("btnCalView"))  $("btnCalView").addEventListener("click",  () => setEnrollmentView("calendar"));
  }

});