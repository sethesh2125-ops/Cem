const DEFAULT_EVENTS = [
  {
    title: 'Spring Fest 2026',
    date: '2026-06-15',
    location: 'Central Lawn',
    description: 'Live music, food stalls, and the best campus performances.',
    subevents: [
      {
        title: 'Opening Ceremony',
        description: 'Kickoff with music and speeches.',
        mediaUrls: ['https://example.com/springfest-photo1.jpg'],
        extraUrls: ['https://example.com/springfest-schedule']
      }
    ]
  },
  {
    title: 'Hackathon Highlights',
    date: '2026-05-05',
    location: 'Tech Center',
    description: 'Teams built creative apps in 24 hours.',
    subevents: [
      {
        title: 'Project Showcase',
        description: 'See winning demos and presentations.',
        mediaUrls: ['https://example.com/hackathon-photo.jpg'],
        extraUrls: ['https://example.com/hackathon-video']
      }
    ]
  }
];

const ADMIN_PASSWORD = 'admin123';
const STORAGE_KEY = 'collegeEventManagerEvents';

function getSavedEvents() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_EVENTS));
    return [...DEFAULT_EVENTS];
  }

  try {
    return JSON.parse(saved);
  } catch (error) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_EVENTS));
    return [...DEFAULT_EVENTS];
  }
}

function saveEvents(events) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
}

function getEvents() {
  return getSavedEvents();
}

function getTodayIso() {
  const now = new Date();
  return now.toISOString().slice(0, 10);
}

function openMediaDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('CollegeEventMedia', 1);

    request.onupgradeneeded = event => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('files')) {
        db.createObjectStore('files', { keyPath: 'id', autoIncrement: true });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveMediaFilesToDB(files = []) {
  if (!files.length) return [];
  const db = await openMediaDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction('files', 'readwrite');
    const store = transaction.objectStore('files');
    const savedFiles = [];

    files.forEach(file => {
      const request = store.add({ name: file.name, type: file.type, file });
      request.onsuccess = () => savedFiles.push({ id: request.result, name: file.name, type: file.type });
      request.onerror = () => console.warn('Failed to save media file.', request.error);
    });

    transaction.oncomplete = () => resolve(savedFiles);
    transaction.onerror = () => reject(transaction.error);
  });
}

async function loadMediaFileReference(id) {
  if (id == null) return null;
  const db = await openMediaDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction('files', 'readonly');
    const store = transaction.objectStore('files');
    const request = store.get(id);

    request.onsuccess = () => {
      const record = request.result;
      if (!record) return resolve(null);
      const url = URL.createObjectURL(record.file);
      resolve({ url, name: record.name, type: record.type });
    };
    request.onerror = () => reject(request.error);
  });
}

async function createMediaList(mediaFiles = [], mediaUrls = [], extraUrls = []) {
  const previewHtml = await Promise.all(mediaFiles.map(async file => {
    if (file.url) {
      if (file.type.startsWith('image/')) {
        return `<li class="preview-item"><img class="preview-media" src="${file.url}" alt="${file.name}" /></li>`;
      }
      if (file.type.startsWith('video/')) {
        return `
          <li class="preview-item">
            <video class="preview-media" controls preload="metadata" playsinline>
              <source src="${file.url}" type="${file.type}" />
              Your browser does not support the HTML5 video tag.
            </video>
          </li>
        `;
      }
      return `<li class="preview-item"><a href="${file.url}" target="_blank">${file.name}</a></li>`;
    }

    if (file.id != null) {
      const stored = await loadMediaFileReference(file.id);
      if (!stored) return '';
      if (stored.type.startsWith('image/')) {
        return `<li class="preview-item"><img class="preview-media" src="${stored.url}" alt="${stored.name}" /></li>`;
      }
      if (stored.type.startsWith('video/')) {
        return `
          <li class="preview-item">
            <video class="preview-media" controls preload="metadata" playsinline>
              <source src="${stored.url}" type="${stored.type}" />
              Your browser does not support the HTML5 video tag.
            </video>
          </li>
        `;
      }
      return `<li class="preview-item"><a href="${stored.url}" target="_blank">${stored.name}</a></li>`;
    }

    return '';
  }));

  const mediaHtml = mediaUrls.map(url => `<li><a href="${url}" target="_blank">${url}</a></li>`).join('');
  const extraHtml = extraUrls.map(url => `<li><a href="${url}" target="_blank">${url}</a></li>`).join('');

  return `
    ${previewHtml.filter(Boolean).length ? `<ul class="preview-grid">${previewHtml.join('')}</ul>` : ''}
    ${mediaHtml || extraHtml ? `<ul class="media-list">${mediaHtml}${extraHtml}</ul>` : ''}
  `;
}

function renderEventCard(event, index) {
  const subeventsHtml = (event.subevents || []).map(subevent => `
    <div class="subevent-card">
      <h4>${subevent.title}</h4>
      <p>${subevent.description}</p>
      <p class="subevent-meta">${(subevent.mediaUrls?.length || 0) + (subevent.extraUrls?.length || 0) > 0 ? `${subevent.mediaUrls?.length || 0} media / ${subevent.extraUrls?.length || 0} links` : ''}</p>
    </div>
  `).join('');

  return `
    <a class="event-card-link" href="event-detail.html?index=${index}">
      <article class="event-card">
        <h3>${event.title}</h3>
        <p>${event.date}${event.location ? ' • ' + event.location : ''}</p>
        <p>${event.description}</p>
        ${subeventsHtml}
      </article>
    </a>
  `;
}

function renderUpcomingEvents() {
  const container = document.getElementById('upcoming-events');
  if (!container) return;
  const today = getTodayIso();
  const upcoming = getEvents()
    .map((event, index) => ({ event, index }))
    .filter(item => item.event.date >= today);
  container.innerHTML = upcoming.length
    ? upcoming.map(item => renderEventCard(item.event, item.index)).join('')
    : '<p>No upcoming events yet.</p>';
}

function renderPastEvents() {
  const container = document.getElementById('past-events');
  if (!container) return;
  const today = getTodayIso();
  const past = getEvents()
    .map((event, index) => ({ event, index }))
    .filter(item => item.event.date < today);
  container.innerHTML = past.length
    ? past.map(item => renderEventCard(item.event, item.index)).join('')
    : '<p>No past events yet.</p>';
}

const calendarState = {
  year: new Date().getFullYear(),
  month: new Date().getMonth()
};

function getEventsByDate() {
  return getEvents().map((event, index) => ({
    date: event.date,
    title: event.title,
    index
  }));
}

function renderCalendar() {
  const container = document.getElementById('calendar-grid');
  const monthYearLabel = document.getElementById('calendar-month-year');
  if (!container || !monthYearLabel) return;

  const eventsByDate = getEventsByDate();
  const { year, month } = calendarState;
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startIndex = (firstDay.getDay() + 6) % 7;
  const monthLabel = firstDay.toLocaleString('default', { month: 'long', year: 'numeric' });

  monthYearLabel.textContent = monthLabel;

  let html = '';
  html += ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    .map(day => `<div class="calendar-day">${day}</div>`)
    .join('');

  for (let empty = 0; empty < startIndex; empty += 1) {
    html += '<div class="calendar-cell empty"></div>';
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayEvents = eventsByDate.filter(event => event.date === dateKey);
    const eventHtml = dayEvents.map(event => `
        <a class="calendar-event-link" href="event-detail.html?index=${event.index}">${event.title}</a>
      `).join('');

    html += `
      <div class="calendar-cell ${dayEvents.length ? 'has-event' : ''}">
        <div class="calendar-cell-number">${day}</div>
        ${eventHtml}
      </div>
    `;
  }

  container.innerHTML = html;

  const prevButton = document.getElementById('calendar-prev');
  const nextButton = document.getElementById('calendar-next');

  if (prevButton) {
    prevButton.onclick = () => {
      calendarState.month -= 1;
      if (calendarState.month < 0) {
        calendarState.month = 11;
        calendarState.year -= 1;
      }
      renderCalendar();
    };
  }

  if (nextButton) {
    nextButton.onclick = () => {
      calendarState.month += 1;
      if (calendarState.month > 11) {
        calendarState.month = 0;
        calendarState.year += 1;
      }
      renderCalendar();
    };
  }
}

function getEventIndexFromQuery() {
  const params = new URLSearchParams(window.location.search);
  return Number(params.get('index'));
}

async function renderEventDetailPage() {
  const container = document.getElementById('event-detail');
  if (!container) return;

  const index = getEventIndexFromQuery();
  const event = getEvents()[index];

  if (!event) {
    container.innerHTML = `
      <div class="section-block">
        <h2>Event not found</h2>
        <p>The event could not be loaded. Please return to the dashboard and try again.</p>
        <a class="primary-button" href="dashboard.html">Back to Dashboard</a>
      </div>
    `;
    return;
  }

  const subeventsHtml = await Promise.all((event.subevents || []).map(async subevent => {
    const mediaHtml = await createMediaList(subevent.mediaFiles || [], subevent.mediaUrls || [], subevent.extraUrls || []);
    return `
      <article class="subevent-card">
        <h4>${subevent.title}</h4>
        <p>${subevent.description}</p>
        ${mediaHtml}
      </article>
    `;
  }));

  container.innerHTML = `
    <div class="section-block">
      <div class="event-detail-header">
        <h1>${event.title}</h1>
        <p class="event-detail-meta">${event.date}${event.location ? ' • ' + event.location : ''}</p>
        <p>${event.description}</p>
      </div>
      ${subeventsHtml.join('') || '<p>No subevents are available for this event.</p>'}
      <div class="form-actions">
        <a class="primary-button" href="dashboard.html">Back to Dashboard</a>
      </div>
    </div>
  `;
}

function renderAdminEvents() {
  const container = document.getElementById('admin-events');
  if (!container) return;
  const events = getEvents();

  container.innerHTML = events.map((event, index) => `
    <article class="admin-event-card">
      <h3>${event.title}</h3>
      <p>${event.date}${event.location ? ' • ' + event.location : ''}</p>
      <p>${event.subevents?.length || 0} subevent(s)</p>
      <div class="button-row">
        <button class="secondary-button" type="button" data-index="${index}" data-action="delete">Delete</button>
      </div>
    </article>
  `).join('');

  container.querySelectorAll('[data-action="delete"]').forEach(button => {
    button.addEventListener('click', () => {
      const index = Number(button.dataset.index);
      const events = getEvents();
      events.splice(index, 1);
      saveEvents(events);
      renderAdminEvents();
      renderUpcomingEvents();
      renderPastEvents();
      renderCalendar();
    });
  });
}

function createSubeventCard(id) {
  const card = document.createElement('div');
  card.className = 'subevent-form-card';
  card.dataset.subeventId = id;
  card.innerHTML = `
    <div class="subevent-header">
      <h4>Sub Event</h4>
      <button type="button" class="secondary-button remove-subevent-btn">Remove</button>
    </div>
    <label>Sub Event Title<input name="subevent-title" placeholder="Sub event title" required /></label>
    <label>Description<textarea name="subevent-description" placeholder="Sub event description" required></textarea></label>
    <label>Upload media files<input name="subevent-files" type="file" multiple accept="image/*,video/*" /></label>
    <div class="subevent-media">
      <div class="media-group">
        <div class="media-header">
          <h5>Media URLs</h5>
          <button type="button" class="secondary-button add-media-btn">Add media</button>
        </div>
        <div class="media-list-inputs"></div>
      </div>
      <div class="media-group">
        <div class="media-header">
          <h5>Extra Links</h5>
          <button type="button" class="secondary-button add-link-btn">Add link</button>
        </div>
        <div class="link-list-inputs"></div>
      </div>
    </div>
  `;

  const mediaListInputs = card.querySelector('.media-list-inputs');
  const linkListInputs = card.querySelector('.link-list-inputs');

  function addInput(container, name) {
    const wrapper = document.createElement('div');
    wrapper.className = 'inline-input-row';
    wrapper.innerHTML = `
      <input name="${name}" placeholder="https://example.com" />
      <button type="button" class="secondary-button remove-input-btn">×</button>
    `;
    wrapper.querySelector('.remove-input-btn').addEventListener('click', () => wrapper.remove());
    container.appendChild(wrapper);
  }

  card.querySelector('.add-media-btn').addEventListener('click', () => addInput(mediaListInputs, 'subevent-media'));
  card.querySelector('.add-link-btn').addEventListener('click', () => addInput(linkListInputs, 'subevent-link'));

  card.querySelector('.remove-subevent-btn').addEventListener('click', () => card.remove());
  addInput(mediaListInputs, 'subevent-media');
  addInput(linkListInputs, 'subevent-link');

  return card;
}

function initAdminForm() {
  const form = document.getElementById('event-form');
  const subeventsContainer = document.getElementById('subevents-container');
  const addSubeventBtn = document.getElementById('add-subevent-btn');
  if (!form || !subeventsContainer || !addSubeventBtn) return;

  let subeventCount = 0;

  addSubeventBtn.addEventListener('click', () => {
    subeventsContainer.appendChild(createSubeventCard(`subevent-${subeventCount++}`));
  });

  addSubeventBtn.click();

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const formData = new FormData(form);
    const title = formData.get('title');
    const date = formData.get('date');
    const location = formData.get('location');
    const description = formData.get('description');

    if (!title || !date || !location || !description) {
      alert('Please fill in all required fields.');
      return;
    }

    const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB per file
    const subevents = [];
    const subeventPromises = [];
    let fileSizeError = false;

    subeventsContainer.querySelectorAll('.subevent-form-card').forEach(card => {
      const subeventTitle = card.querySelector('[name="subevent-title"]').value;
      const subeventDescription = card.querySelector('[name="subevent-description"]').value;
      const mediaUrls = Array.from(card.querySelectorAll('[name="subevent-media"]')).map(input => input.value).filter(Boolean);
      const extraUrls = Array.from(card.querySelectorAll('[name="subevent-link"]')).map(input => input.value).filter(Boolean);
      const fileInput = card.querySelector('[name="subevent-files"]');
      const files = fileInput?.files ? Array.from(fileInput.files) : [];

      if (files.some(file => file.size > MAX_FILE_SIZE)) {
        fileSizeError = true;
      }

      subeventPromises.push((async () => {
        const mediaFiles = files.length ? await saveMediaFilesToDB(files) : [];
        return { title: subeventTitle, description: subeventDescription, mediaUrls, extraUrls, mediaFiles };
      })());
    });

    if (fileSizeError) {
      alert('One or more uploaded files are too large. Please use smaller files or upload fewer videos.');
      return;
    }

    let subeventResults;
    try {
      subeventResults = await Promise.all(subeventPromises);
    } catch (error) {
      alert('Unable to save file uploads. Please try again with smaller files.');
      return;
    }

    subeventResults.forEach(result => {
      if (result.title && result.description) {
        subevents.push(result);
      }
    });

    const events = getEvents();
    events.push({ title, date, location, description, subevents });

    try {
      saveEvents(events);
    } catch (error) {
      alert('Unable to save the event. The uploaded media may be too large for local storage. Please use smaller files or media links.');
      return;
    }

    renderAdminEvents();
    renderUpcomingEvents();
    renderPastEvents();
    renderCalendar();
    form.reset();
    subeventsContainer.innerHTML = '';
    addSubeventBtn.click();
    alert('Event saved. It will now appear on the dashboard.');
  });
}

function isAdminAuthorized() {
  return sessionStorage.getItem('adminAuth') === 'true';
}

function showAdminContent() {
  const authOverlay = document.getElementById('admin-auth');
  const adminMain = document.getElementById('admin-main');
  if (authOverlay) authOverlay.classList.add('hidden');
  if (adminMain) adminMain.classList.remove('hidden');
  renderAdminEvents();
  initAdminForm();
}

function showAdminLogin() {
  const authOverlay = document.getElementById('admin-auth');
  const adminMain = document.getElementById('admin-main');
  if (adminMain) adminMain.classList.add('hidden');
  if (authOverlay) authOverlay.classList.remove('hidden');
}

function initAdminAuth() {
  const authScreen = document.getElementById('admin-auth');
  if (!authScreen) return;

  const loginForm = document.getElementById('admin-login-form');
  const errorText = document.getElementById('admin-error');

  if (isAdminAuthorized()) {
    showAdminContent();
    return;
  }

  showAdminLogin();

  loginForm?.addEventListener('submit', event => {
    event.preventDefault();
    const form = new FormData(loginForm);
    const password = form.get('password');

    if (password === ADMIN_PASSWORD) {
      sessionStorage.setItem('adminAuth', 'true');
      showAdminContent();
      errorText.textContent = '';
    } else {
      errorText.textContent = 'Invalid password. Please try again.';
    }
  });
}

async function initApp() {
  renderUpcomingEvents();
  renderPastEvents();
  renderCalendar();
  await renderEventDetailPage();
  initAdminAuth();
}

initApp();
