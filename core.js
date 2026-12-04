/** RoleTrail's dependency-free data model. All records remain on the user's device. */
export const STATUSES = Object.freeze(['Wishlist', 'Applied', 'Interview', 'Offer', 'Rejected', 'Withdrawn']);
export const WORK_MODES = Object.freeze(['Remote', 'Hybrid', 'On-site', 'Unspecified']);
const MAX_APPLICATIONS = 2000;
const activeStatuses = new Set(['Applied', 'Interview']);

function plainObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    throw new Error(`${label} must be an object.`);
  }
  return value;
}

function text(value, label, max, required = false) {
  if (value === undefined) value = '';
  if (typeof value !== 'string') throw new Error(`${label} must be text.`);
  const result = value.trim();
  if (required && !result) throw new Error(`${label} is required.`);
  if (result.length > max) throw new Error(`${label} must be ${max} characters or fewer.`);
  return result;
}

export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function validDate(value, label, optional = true) {
  const date = text(value, label, 10);
  if (!date && optional) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${label} must be a valid date.`);
  const [year, month, day] = date.split('-').map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || year > 2100 || check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new Error(`${label} must be a valid date between 1900 and 2100.`);
  }
  return date;
}

function timestamp(value, label) {
  if (typeof value !== 'string' || value.length > 40 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
      !Number.isFinite(Date.parse(value))) throw new Error(`${label} must be a valid timestamp.`);
  validDate(value.slice(0, 10), label, false);
  return new Date(value).toISOString();
}

export function normalizeUrl(value = '') {
  let input = text(value, 'Job URL', 2048);
  if (!input) return '';
  if (/[\u0000-\u0020\u007f\\]/.test(input)) throw new Error('Job URL cannot contain spaces or control characters.');
  if (!/^[a-z][a-z\d+.-]*:/i.test(input)) input = `https://${input}`;
  let url;
  try { url = new URL(input); } catch { throw new Error('Enter a valid job URL.'); }
  if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password) {
    throw new Error('Job URL must use http or https and cannot include a username or password.');
  }
  return url.href;
}

export function validateApplication(input) {
  const value = plainObject(input, 'Application');
  const id = text(value.id, 'Application ID', 100, true);
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('Application ID contains unsupported characters.');
  const status = value.status === undefined ? 'Wishlist' : text(value.status, 'Status', 20, true);
  const workMode = value.workMode === undefined ? 'Unspecified' : text(value.workMode, 'Work mode', 20, true);
  if (!STATUSES.includes(status)) throw new Error('Choose a supported application status.');
  if (!WORK_MODES.includes(workMode)) throw new Error('Choose a supported work mode.');
  return {
    id,
    company: text(value.company, 'Company', 160, true),
    role: text(value.role, 'Role', 200, true),
    url: normalizeUrl(value.url),
    location: text(value.location, 'Location', 200),
    workMode,
    salary: text(value.salary, 'Salary', 160),
    status,
    appliedDate: validDate(value.appliedDate, 'Applied date'),
    followUpDate: validDate(value.followUpDate, 'Follow-up date'),
    contact: text(value.contact, 'Contact', 240),
    notes: text(value.notes, 'Notes', 10000),
    createdAt: timestamp(value.createdAt, 'Created date'),
    updatedAt: timestamp(value.updatedAt, 'Updated date'),
  };
}

export function createApplication(fields) {
  plainObject(fields, 'Application');
  const now = new Date().toISOString();
  return validateApplication({ ...fields, id: globalThis.crypto.randomUUID(), createdAt: now, updatedAt: now });
}

export function emptyState() { return { version: 1, applications: [] }; }

export function validateState(input) {
  const value = plainObject(input, 'Backup');
  if (value.version !== 1) throw new Error('This backup version is not supported. Expected version 1.');
  if (!Array.isArray(value.applications)) throw new Error('Backup must contain an applications list.');
  if (value.applications.length > MAX_APPLICATIONS) throw new Error(`A backup can contain at most ${MAX_APPLICATIONS} applications.`);
  const applications = value.applications.map(validateApplication);
  const ids = new Set();
  for (const app of applications) {
    if (ids.has(app.id)) throw new Error('Backup contains duplicate application IDs.');
    ids.add(app.id);
  }
  return { version: 1, applications };
}

export function isFollowUpDue(application, today = localDate()) {
  validDate(today, 'Today', false);
  return activeStatuses.has(application.status) && Boolean(application.followUpDate) && application.followUpDate <= today;
}

export function getStats(applications, today = localDate()) {
  const stats = { total: applications.length, active: 0, interviews: 0, offers: 0, followUps: 0 };
  for (const app of applications) {
    if (activeStatuses.has(app.status)) stats.active++;
    if (app.status === 'Interview') stats.interviews++;
    if (app.status === 'Offer') stats.offers++;
    if (isFollowUpDue(app, today)) stats.followUps++;
  }
  return stats;
}

export function filterApplications(applications, options = {}, today = localDate()) {
  const { query = '', status = 'All', workMode = 'All', sort = 'updated', dueOnly = false } = options;
  const needle = String(query).trim().toLocaleLowerCase();
  const all = (value) => !value || String(value).toLowerCase() === 'all';
  const filtered = applications.filter((app) =>
    (all(status) || app.status === status) &&
    (all(workMode) || app.workMode === workMode) &&
    (!dueOnly || isFollowUpDue(app, today)) &&
    (!needle || [app.company, app.role, app.location, app.contact, app.notes, app.salary].some((field) => field.toLocaleLowerCase().includes(needle)))
  );
  const companyOrder = (a, b) => a.company.localeCompare(b.company) || a.role.localeCompare(b.role) || a.id.localeCompare(b.id);
  const dateOrder = (a, b, field, descending = false) => {
    if (!a[field]) return b[field] ? 1 : companyOrder(a, b);
    if (!b[field]) return -1;
    return (descending ? b[field].localeCompare(a[field]) : a[field].localeCompare(b[field])) || companyOrder(a, b);
  };
  return filtered.sort((a, b) => {
    if (sort === 'company') return companyOrder(a, b);
    if (['followUp', 'follow-up'].includes(sort)) return dateOrder(a, b, 'followUpDate');
    if (['appliedDate', 'applied'].includes(sort)) return dateOrder(a, b, 'appliedDate', true);
    return dateOrder(a, b, 'updatedAt', true);
  });
}

function csvCell(value) {
  let cell = String(value ?? '');
  // Excel and other spreadsheet apps can execute formulas even in a quoted CSV cell.
  if (/^[\s\u0000-\u001f\u007f]*[=+@-]/.test(cell) || /^[\t\r\n]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replaceAll('"', '""')}"`;
}

export function exportCsv(applications) {
  const columns = [
    ['Company', 'company'], ['Role', 'role'], ['Status', 'status'], ['Job URL', 'url'],
    ['Location', 'location'], ['Work mode', 'workMode'], ['Salary', 'salary'],
    ['Applied date', 'appliedDate'], ['Follow-up date', 'followUpDate'], ['Contact', 'contact'],
    ['Notes', 'notes'], ['Created at', 'createdAt'], ['Updated at', 'updatedAt'],
  ];
  return '\uFEFF' + [columns.map(([title]) => csvCell(title)).join(','),
    ...applications.map((app) => columns.map(([, field]) => csvCell(app[field])).join(','))].join('\r\n') + '\r\n';
}

function relativeDate(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDate(date);
}

export function demoState() {
  const now = new Date().toISOString();
  const examples = [
    { id: 'demo-aurora', company: 'Aurora Studio (example)', role: 'Product Designer', status: 'Interview', workMode: 'Remote', location: 'Anywhere', salary: '$70,000–$90,000', appliedDate: relativeDate(-12), followUpDate: relativeDate(2), contact: 'Hiring team', notes: 'Fictional example. Prepare two portfolio case studies before the conversation.' },
    { id: 'demo-northstar', company: 'Northstar Labs (example)', role: 'Frontend Developer', status: 'Applied', workMode: 'Hybrid', location: 'Your city', salary: 'Discuss with recruiter', appliedDate: relativeDate(-7), followUpDate: relativeDate(-1), notes: 'Fictional example. A short follow-up is due; tailor it to the role.' },
    { id: 'demo-cedar', company: 'Cedar Works (example)', role: 'Customer Success Specialist', status: 'Wishlist', workMode: 'On-site', location: 'Your city', notes: 'Fictional example. Review the requirements and adapt your resume.' },
    { id: 'demo-orbit', company: 'Orbit Collective (example)', role: 'Operations Associate', status: 'Offer', workMode: 'Remote', appliedDate: relativeDate(-24), notes: 'Fictional example. Keep offer details and questions here.' },
  ];
  return validateState({ version: 1, applications: examples.map((app) => ({ ...app, createdAt: now, updatedAt: now })) });
}
