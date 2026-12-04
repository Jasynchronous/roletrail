import {
  emptyState, demoState, validateState, validateApplication, createApplication,
  getStats, isFollowUpDue, filterApplications, exportCsv, localDate,
} from './core.js';

const STORAGE_KEY = 'roletrail.v1';
const $ = (id) => document.getElementById(id);
const dialog = $('application-dialog');
const form = $('application-form');
const fields = ['company', 'role', 'url', 'status', 'workMode', 'location', 'salary', 'appliedDate', 'followUpDate', 'contact', 'notes'];
const filters = { query: '', status: 'All', workMode: 'All', sort: 'updated', dueOnly: false };
let state = emptyState();
let editingId = null;
let editingUpdatedAt = null;
let lastFocus = null;
let deletedApplication = null;
let toastTimer;
let storageIssue = '';
let unreadableBackup = null;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function showToast(message, { undo = false, persistent = false } = {}) {
  clearTimeout(toastTimer);
  $('toast-message').textContent = message;
  $('toast-undo').hidden = !undo;
  $('toast').hidden = false;
  if (!persistent) toastTimer = setTimeout(() => { $('toast').hidden = true; }, undo ? 16000 : 6500);
}

function updateSaveStatus() {
  const status = $('save-status');
  status.classList.toggle('error', Boolean(storageIssue));
  status.replaceChildren(element('span', 'save-dot'), document.createTextNode(storageIssue || 'Saved on this device'));
  status.title = storageIssue || 'Applications are stored in this browser on this device. Export a backup to keep a separate copy.';
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try { state = validateState(JSON.parse(raw)); }
      catch {
        unreadableBackup = raw;
        storageIssue = 'Stored data could not be read. Export a recovery backup.';
      }
    }
  } catch {
    storageIssue = 'Browser storage unavailable. Export before closing.';
  }
  updateSaveStatus();
}

function save(next) {
  let checked;
  try { checked = validateState(next); }
  catch (error) { showToast(error.message, { persistent: true }); return false; }
  if (unreadableBackup !== null) {
    if (!window.confirm('Existing browser data could not be read. Saving a new list will replace it. A recovery copy will download first. Continue?')) return false;
    download(unreadableBackup, `roletrail-recovery-${localDate()}.json`, 'application/json');
    unreadableBackup = null;
  }
  state = checked;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    storageIssue = '';
  } catch {
    storageIssue = 'Not saved to browser. Export a backup before closing.';
  }
  updateSaveStatus();
  render();
  return true;
}

function prettyDate(value) {
  if (!value) return 'Not set';
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: year === new Date().getFullYear() ? undefined : 'numeric' }).format(new Date(year, month - 1, day, 12));
}

function initials(company) {
  const words = company.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => Array.from(word)[0]).join('').toLocaleUpperCase();
}

function makeRow(application, today) {
  const row = element('tr');
  const companyCell = element('td');
  const company = element('div', 'company-cell');
  company.append(element('span', 'company-avatar', initials(application.company)));
  const info = element('div', 'company-info');
  info.append(element('span', 'company-name', application.company), element('span', 'role-name', application.role));
  company.append(info);
  companyCell.append(company);

  const stageCell = element('td');
  stageCell.append(element('span', `status-badge status-${application.status.toLowerCase()}`, application.status));
  const workCell = element('td');
  workCell.append(element('span', 'workplace', application.workMode === 'Unspecified' ? 'Workplace not set' : application.workMode));
  if (application.location) workCell.append(element('span', 'location', application.location));

  const followCell = element('td');
  const isDue = isFollowUpDue(application, today);
  const followDate = element('span', `date-text${isDue ? ' due-date' : application.followUpDate ? '' : ' muted'}`, prettyDate(application.followUpDate));
  if (isDue) followDate.append(element('span', 'due-caption', application.followUpDate === today ? 'Due today' : 'Follow-up due'));
  followCell.append(followDate);
  const appliedCell = element('td');
  appliedCell.append(element('span', `date-text${application.appliedDate ? '' : ' muted'}`, prettyDate(application.appliedDate)));

  const actionCell = element('td');
  const actions = element('div', 'row-actions');
  if (application.url) {
    const jobLink = element('a', 'job-link', 'Job ↗');
    jobLink.href = application.url;
    jobLink.target = '_blank';
    jobLink.rel = 'noopener noreferrer';
    jobLink.setAttribute('aria-label', `Open job listing for ${application.role} at ${application.company} in a new tab`);
    actions.append(jobLink);
  }
  const edit = element('button', 'edit-button', 'View / edit');
  edit.type = 'button';
  edit.setAttribute('aria-label', `View or edit ${application.role} at ${application.company}`);
  edit.addEventListener('click', () => openEditor(application.id));
  actions.append(edit);
  actionCell.append(actions);
  row.append(companyCell, stageCell, workCell, followCell, appliedCell, actionCell);
  return row;
}

function resetFilters() {
  Object.assign(filters, { query: '', status: 'All', workMode: 'All', sort: 'updated', dueOnly: false });
  $('search').value = '';
  $('status-filter').value = 'All';
  $('mode-filter').value = 'All';
  $('sort').value = 'updated';
}

function setView(view) {
  resetFilters();
  if (view === 'followups') { filters.dueOnly = true; filters.sort = 'followUp'; $('sort').value = 'followUp'; }
  if (view === 'interviews') { filters.status = 'Interview'; $('status-filter').value = 'Interview'; }
  render();
}

function render() {
  const today = localDate();
  const stats = getStats(state.applications, today);
  $('stat-total').textContent = stats.total;
  $('stat-active').textContent = stats.active;
  $('stat-interviews').textContent = stats.interviews;
  $('stat-followups').textContent = stats.followUps;
  $('nav-total').textContent = stats.total;
  $('nav-due').textContent = stats.followUps;
  $('nav-interview-count').textContent = stats.interviews;
  $('followup-caption').textContent = stats.followUps ? `${stats.followUps === 1 ? 'One small action' : 'Small actions'} to keep things moving` : "You're all caught up";
  const view = filters.dueOnly ? 'followups' : filters.status === 'Interview' ? 'interviews' : 'all';
  for (const name of ['all', 'followups', 'interviews']) {
    const item = $(`nav-${name}`);
    item.classList.toggle('active', name === view);
    if (name === view) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  $('pipeline-title').textContent = view === 'followups' ? 'Follow-ups due' : view === 'interviews' ? 'Your interviews' : 'Your applications';
  const applications = filterApplications(state.applications, filters, today);
  $('result-count').textContent = applications.length;
  $('table-wrap').hidden = applications.length === 0;
  $('empty-state').hidden = applications.length !== 0;
  $('applications-body').replaceChildren(...applications.map((app) => makeRow(app, today)));
  $('table-summary').textContent = stats.total ? `Showing ${applications.length} of ${stats.total} application${stats.total === 1 ? '' : 's'}` : 'No applications yet';
  $('csv-button').disabled = applications.length === 0;
  $('csv-button').title = 'Export the applications in the current view as a spreadsheet CSV';
  $('export-button').title = 'Download all application data as a restorable JSON backup';
  const filtered = filters.dueOnly || filters.query.trim() || filters.status !== 'All' || filters.workMode !== 'All';
  $('view-banner').hidden = !filtered;
  $('view-description').textContent = filters.dueOnly ? 'Applied and interview-stage applications with a follow-up due today or earlier.' : `A focused view of your search${filters.query.trim() ? ` matching “${filters.query.trim()}”` : ''}.`;
  if (!applications.length) {
    const hasApplications = stats.total > 0;
    $('empty-title').textContent = hasApplications ? (filters.dueOnly ? "You're all caught up." : 'No matches this time.') : 'Your next chapter starts here.';
    $('empty-description').textContent = hasApplications ? (filters.dueOnly ? 'No active applications need a follow-up in this view. Set a follow-up date when you plan your next step.' : 'Try another search or clear your filters to see more opportunities.') : "Save that interesting role. Track your first application. We'll help you keep the details together.";
    $('empty-add').textContent = hasApplications ? 'Show all applications ↗' : 'Add your first application ↗';
    $('load-demo').hidden = hasApplications;
  }
}

function openEditor(id = null) {
  const application = id ? state.applications.find((entry) => entry.id === id) : null;
  if (id && !application) { showToast('This application is no longer available.'); return; }
  if (!id && state.applications.length >= 2000) { showToast('Your tracker supports 2,000 applications. Export a backup and remove old entries before adding more.'); return; }
  lastFocus = document.activeElement;
  editingId = id;
  editingUpdatedAt = application?.updatedAt || null;
  form.reset();
  $('form-error').hidden = true;
  $('dialog-title').textContent = id ? 'Application details' : 'New application';
  $('delete-application').hidden = !id;
  if (application) for (const field of fields) form.elements.namedItem(field).value = application[field];
  dialog.showModal();
  form.elements.namedItem('company').focus();
}

function closeEditor() {
  dialog.close();
}

function restoreFocus() {
  if (lastFocus && lastFocus.isConnected) lastFocus.focus();
  else $('add-application').focus();
  editingId = null;
  editingUpdatedAt = null;
}

function download(contents, filename, type) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function backup() {
  if (unreadableBackup !== null) {
    download(unreadableBackup, `roletrail-recovery-${localDate()}.json`, 'application/json');
    showToast('Recovery file downloaded. Keep it before replacing unreadable browser data.');
    return;
  }
  download(JSON.stringify(state, null, 2), `roletrail-backup-${localDate()}.json`, 'application/json');
  showToast('Backup downloaded. Store it somewhere safe; it contains your application details.');
}

async function importFile(file) {
  if (!file) return;
  try {
    if (file.size > 25 * 1024 * 1024) throw new Error('Choose a JSON backup smaller than 25 MB.');
    const imported = validateState(JSON.parse(await file.text()));
    const byId = new Map(state.applications.map((application) => [application.id, application]));
    let added = 0;
    let updated = 0;
    for (const incoming of imported.applications) {
      const existing = byId.get(incoming.id);
      if (!existing) { byId.set(incoming.id, incoming); added++; }
      else if (incoming.updatedAt > existing.updatedAt) { byId.set(incoming.id, incoming); updated++; }
    }
    const merged = validateState({ version: 1, applications: [...byId.values()] });
    if (!added && !updated) { showToast('This backup contains no new or newer applications. Your list is unchanged.'); return; }
    if (updated && !window.confirm(`This backup adds ${added} application${added === 1 ? '' : 's'} and updates ${updated} matching record${updated === 1 ? '' : 's'} with a newer version. A backup of your current list will download before the merge. Continue?`)) return;
    if (updated) download(JSON.stringify(state, null, 2), `roletrail-before-import-${localDate()}.json`, 'application/json');
    if (save(merged)) {
      resetFilters();
      render();
      showToast(`Backup imported: ${added} added, ${updated} updated.${storageIssue ? ' Export a backup before closing; browser storage is unavailable.' : ''}`);
    }
  } catch (error) {
    const message = error instanceof SyntaxError ? 'This file is not valid JSON. Choose a RoleTrail JSON backup.' : error.message;
    showToast(`Import failed. ${message} Your existing list was not changed.`, { persistent: true });
  } finally {
    $('import-file').value = '';
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    const values = Object.fromEntries(fields.map((field) => [field, form.elements.namedItem(field).value]));
    let application;
    let next;
    if (editingId) {
      const existing = state.applications.find((entry) => entry.id === editingId);
      if (!existing) throw new Error('This application was removed in another tab. Close this editor and try again.');
      if (existing.updatedAt !== editingUpdatedAt) throw new Error('This application was updated in another tab. Close and reopen the editor to use the latest version. Your unsaved changes are still visible here.');
      application = validateApplication({ ...existing, ...values, updatedAt: new Date().toISOString() });
      next = { version: 1, applications: state.applications.map((entry) => entry.id === editingId ? application : entry) };
    } else {
      application = createApplication(values);
      next = { version: 1, applications: [...state.applications, application] };
    }
    const wasEditing = Boolean(editingId);
    if (save(next)) {
      closeEditor();
      showToast(`${wasEditing ? 'Application updated' : 'Application added'}.${storageIssue ? ' Export a backup before closing; browser storage is unavailable.' : ''}`);
    }
  } catch (error) {
    $('form-error').textContent = error.message;
    $('form-error').hidden = false;
    $('form-error').tabIndex = -1;
    $('form-error').focus();
  }
});

$('delete-application').addEventListener('click', () => {
  const application = state.applications.find((entry) => entry.id === editingId);
  if (!application) return;
  if (!window.confirm(`Delete your ${application.role} application at ${application.company}? You can undo immediately afterward, or restore from a backup.`)) return;
  if (save({ version: 1, applications: state.applications.filter((entry) => entry.id !== application.id) })) {
    deletedApplication = application;
    closeEditor();
    showToast('Application deleted.', { undo: true, persistent: true });
  }
});

$('toast-undo').addEventListener('click', () => {
  if (!deletedApplication) return;
  if (state.applications.some((entry) => entry.id === deletedApplication.id)) { deletedApplication = null; showToast('This application is already in your list.'); return; }
  if (save({ version: 1, applications: [...state.applications, deletedApplication] })) {
    deletedApplication = null;
    showToast('Application restored.');
  }
});

$('toast-close').addEventListener('click', () => { $('toast').hidden = true; });
$('add-application').addEventListener('click', () => openEditor());
$('empty-add').addEventListener('click', () => {
  if (state.applications.length) { resetFilters(); render(); }
  else openEditor();
});
$('load-demo').addEventListener('click', () => {
  if (state.applications.length) return;
  if (save(demoState())) {
    resetFilters();
    render();
    showToast('Four fictional examples added. Edit or delete them as you explore.');
  }
});
$('close-dialog').addEventListener('click', closeEditor);
$('cancel-dialog').addEventListener('click', closeEditor);
dialog.addEventListener('close', restoreFocus);
$('nav-all').addEventListener('click', () => setView('all'));
$('nav-followups').addEventListener('click', () => setView('followups'));
$('nav-interviews').addEventListener('click', () => setView('interviews'));
$('search').addEventListener('input', (event) => { filters.query = event.target.value; render(); });
$('status-filter').addEventListener('change', (event) => { filters.status = event.target.value; render(); });
$('mode-filter').addEventListener('change', (event) => { filters.workMode = event.target.value; render(); });
$('sort').addEventListener('change', (event) => { filters.sort = event.target.value; render(); });
$('clear-filters').addEventListener('click', () => { resetFilters(); render(); });
$('notice-export').addEventListener('click', backup);
$('export-button').addEventListener('click', backup);
$('csv-button').addEventListener('click', () => {
  const applications = filterApplications(state.applications, filters, localDate());
  download(exportCsv(applications), `roletrail-applications-${localDate()}.csv`, 'text/csv;charset=utf-8');
  showToast(`${applications.length} application${applications.length === 1 ? '' : 's'} exported as CSV. Use JSON Backup for restoring data.`);
});
$('import-button').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', (event) => { void importFile(event.target.files?.[0]); });
for (const id of ['privacy-button', 'privacy-footer-button']) $(id).addEventListener('click', () => { $('privacy-dialog').showModal(); });
for (const id of ['close-privacy', 'privacy-done']) $(id).addEventListener('click', () => $('privacy-dialog').close());

window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY || event.storageArea !== localStorage) return;
  try {
    state = event.newValue ? validateState(JSON.parse(event.newValue)) : emptyState();
    storageIssue = '';
    unreadableBackup = null;
    updateSaveStatus();
    render();
    showToast(dialog.open ? 'Your list changed in another tab. Check the latest details before saving this edit.' : 'Application list updated from another tab.');
  } catch {
    unreadableBackup = event.newValue;
    storageIssue = 'Browser data changed unexpectedly. Export a recovery backup.';
    updateSaveStatus();
  }
});

for (const field of ['appliedDate', 'followUpDate']) {
  form.elements.namedItem(field).min = '1900-01-01';
  form.elements.namedItem(field).max = '2100-12-31';
}
$('today-label').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()).toLocaleUpperCase();
load();
render();
if (storageIssue) showToast(storageIssue, { persistent: true });
