/**
 * ADMIN WEB APP
 *
 * doGet serves the admin panel (Admin.html) to allowlisted Google accounts
 * (the recovery admin, a deployment that runs as the user accessing it).
 * The page talks to the api* functions below through google.script.run.
 * The official admin (GitHub Pages /admin/) reaches the same functions
 * through doPost (Api.gs). Every api* function starts with assertAdmin_()
 * (see Auth.gs).
 *
 * Saving writes to the Sheet (the draft). Nothing reaches the public site
 * until apiPublish() (Publish.gs).
 */

/* =========================================================
   ENTRY POINTS
========================================================= */

function doGet() {

  // The API deployment runs as the owner: there the page (and with it
  // google.script.run) would run with the owner's rights, so it never serves
  // any HTML. The admin for that deployment is the static page on GitHub
  // Pages, talking to doPost (Api.gs).
  if (runsAsOwner_()) {
    return jsonOutput_({ ok: false, code: 'api', error: 'This URL is the admin API (POST only). The admin is at https://stathanasiosyouth.github.io/admin/' });
  }

  var email = currentEmail_();

  if (!isAdmin_(email)) {
    var denied = HtmlService.createTemplateFromFile('NoAccess');
    denied.email = email;
    return denied.evaluate()
      .setTitle('غير مسموح')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  }

  return HtmlService.createTemplateFromFile('Admin')
    .evaluate()
    .setTitle('لوحة التحكم — أسرة البابا أثناسيوس')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    // no framing by other sites (clickjacking)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);

}


/* Used by Admin.html: <?!= include_('AdminStyles') ?> */
function include_(name) {

  return HtmlService.createHtmlOutputFromFile(name).getContent();

}


/* =========================================================
   STATE
========================================================= */

var ADMIN_META = {
  days: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
};


function apiState() {

  var email = assertAdmin_();
  var lock = LockService.getScriptLock();

  return tableScope_(function () {

    lock.waitLock(20000);

    try {
      assignMissingIds_(true);
    }
    finally {
      lock.releaseLock();
    }

    // a panel load: the Sheet itself (a hand edit shows), remembered for the actions that follow
    return apiStateFor_(email, null, 'fill');

  });

}


/* Rows added by hand in the Sheet get ids. Call only while holding the lock. */
function assignMissingIds_(now) {

  var cache = CacheService.getScriptCache();

  if (!now && cache.get('ids:checked')) return;

  ensureIds_('Links', 'link');
  ensureIds_('Contacts', 'contact');

  cache.put('ids:checked', '1', 600);

}


function apiStateFor_(email, built, mode) {

  var draft = readDraft_(mode === undefined ? 'cached' : mode);
  var help = Object.create(null);

  SETTINGS_SPEC.forEach(function (spec) {
    help[spec[0]] = spec[2];
  });

  built = built || buildPublicContent(draft, { now: cairoNow_(), hash: sha256Hex_ });

  var clean = function (row) {
    var copy = {};
    for (var key in row) {
      if (key !== 'index' && key !== '__row') {
        copy[key] = row[key];
      }
    }
    return copy;
  };

  return {
    user: email,
    // how the admins are shown (display names, Activity.gs); identity stays the email
    me: displayName_(email),
    names: adminDirectory_(),
    // the home card's latest rows and where the in-panel toasts start
    activity: activityState_(),
    draft: {
      settings: Object.keys(draft.settings).map(function (key) {
        return { key: key, value: draft.settings[key], help: help[key] || '' };
      }),
      sections: draft.sections.map(clean),
      links: draft.links.map(clean),
      contacts: draft.contacts.map(clean),
      sessions: draft.sessions.map(clean),
      news: draft.news.map(clean),
      games: draft.games.map(clean),
      notifications: draft.notifications.map(clean),
      activities: draft.activities.map(clean),
      types: draft.types.map(clean),
      // Drive ids stay on the server
      // no Drive ids and no tiny thumbnails here (the library loads those)
      media: draft.media.map(function (row) {
        return {
          id: row.id, path: row.path, thumb: row.thumb, width: row.width, height: row.height, alt: row.alt,
          publishedAt: row.publishedAt, name: row.name || '', color: row.color || '', hash: row.hash || '',
          bytes: row.bytes || '', uploadedAt: row.uploadedAt || '', deletedAt: row.deletedAt || ''
        };
      })
    },
    status: publishStatus_(built),
    config: publicConfig_(),
    // the tabs added by the content center exist (setup() was re-run)
    hubReady: ['Sessions', 'News', 'Games', 'Notifications', 'Media'].every(function (name) { return !!spreadsheet_().getSheetByName(name); }),
    // data upgrade: the Sheet's version vs what this code expects
    schema: { data: dataSchema_(), target: DATA_SCHEMA_VERSION },
    // every section in page order; virtual = not a Sheet row yet (before the upgrade)
    layout: adminLayout_(draft),
    // the services and activities that open a page of their own (only those can be a card of «السبيشال»)
    paged: ((built.content && built.content.activities) || []).filter(function (x) { return x.page || x.event; }).map(function (x) { return x.id; }),
    // the live meeting's stage as last set from here (live.json, Publish.gs)
    live: liveState_(),
    now: cairoNow_(),
    meta: {
      icons: ICON_NAMES,
      styles: LINK_STYLES,
      kinds: CONTACT_KINDS,
      methods: CONTACT_METHODS,
      tones: ANNOUNCEMENT_TONES,
      notificationTypes: NOTIFICATION_TYPES,
      days: ADMIN_META.days,
      limits: LIMITS,
      hubLimits: HUB_LIMITS,
      historyDays: Number(draft.settings['notifications.historyDays']) || 14
    }
  };

}


function adminLayout_(draft) {

  var setting = function (key) { return draft.settings[key] === undefined ? '' : draft.settings[key]; };
  var quiet = function () {};
  var same = function (where, value) { return value; };

  return resolveLayout_(draft.sections, setting, quiet, same).rows.map(function (row) {
    return {
      key: row.key,
      kind: row.kind,
      title: row.title,
      subtitle: row.subtitle,
      icon: row.icon,
      theme: row.theme,
      banner: row.banner,
      surface: row.surface,
      surfaceMobile: row.surfaceMobile,
      enabled: row.enabled,
      visibleFrom: row.visibleFrom.replace('T', ' '),
      visibleUntil: row.visibleUntil.replace('T', ' '),
      virtual: row.virtual
    };
  });

}


/*
 * Runs a change under the script lock, logs it, returns the fresh state.
 * The change notes its Activity row(s) with activityNote_(); they are
 * written only once it succeeded (Activity.gs — never failing the change).
 */
function mutate_(action, details, change) {

  var email = assertAdmin_();
  // after the Phase 4 cutover the Worker writes the drafts (WorkerComp.gs)
  contentWriterGuard_();
  var lock = LockService.getScriptLock();

  return tableScope_(function () {

    lock.waitLock(20000);

    try {
      assignMissingIds_();
      takeActivityNotes_();
      var summary = change();
      log_(email, action, summary || details);
      takeActivityNotes_().forEach(function (entry) { activity_(entry); });
    }
    finally {
      takeActivityNotes_();
      lock.releaseLock();
    }

    // the state the page redraws: the tables this action wrote are read again, the others come from their copies
    return apiStateFor_(email);

  });

}

/* a row as it is now (for the Activity log: its title, what an edit changed) */
function activityBefore_(table, column, value) {

  try {
    return readOptionalTable_(table).filter(function (row) { return String(row[column]) === String(value); })[0] || null;
  }
  catch (ignored) {
    return null;
  }

}


/* =========================================================
   VALIDATION HELPERS
========================================================= */

/* ids and section keys: letters, digits, dash, underscore */
function validId_(id) {

  if (typeof id !== 'string' || !/^[\w-]{1,60}$/.test(id)) {
    throw new Error('معرّف مش صحيح');
  }

  return id;

}


function fail_(problems) {

  throw new Error(problems.join('\n'));

}


/**
 * An error the admin can act on: what happened (message), what to do
 * (hint), and technical details folded away behind «تفاصيل تقنية».
 * google.script.run only passes error.message to the page, so the parts
 * travel as JSON inside it; the page parses them back (A.parseError).
 */
function appError_(message, hint, details, field) {

  var error = new Error(JSON.stringify({
    appError: 1,
    message: String(message || ''),
    hint: String(hint || ''),
    details: cleanDetails_(details),
    field: field || ''
  }));

  error.plain = String(message || '');

  return error;

}


/* technical details for the admin: never a token, never a long dump */
function cleanDetails_(details) {

  return String(details || '')
    .replace(/(access_token|token|Bearer)[=: ]+[\w.\-]+/gi, '$1=…')
    .replace(/gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}/g, '…')
    .slice(0, 600);

}


/* one line for the Log tab / a report, from any error */
function errorDetails_(error) {

  var text = String((error && error.message) || error || '');

  try {
    var parsed = JSON.parse(text);
    if (parsed && parsed.appError) {
      return parsed.message + (parsed.details ? ' [' + parsed.details + ']' : '');
    }
  }
  catch (ignored) {
    // a plain message
  }

  return cleanDetails_(text);

}


function input_(value, max, label, problems, required) {

  var text = contentLine_(value);

  if (required && !text) {
    problems.push(label + ' مطلوب');
  }

  if (text.length > max) {
    problems.push(label + ' أطول من ' + max + ' حرف');
  }

  return text;

}


/* Normalized "YYYY-MM-DD" / "YYYY-MM-DD HH:MM", '' when empty. */
function dateInput_(value, endOfDay, label, problems) {

  var text = contentDigits_(value).replace('T', ' ');

  if (!text) {
    return '';
  }

  if (contentDateTime_(text, endOfDay) === null) {
    problems.push(label + ' مش مفهوم (اكتبه كده: 2026-10-20 أو 2026-10-20 18:00)');
    return text;
  }

  return text;

}


/* link groups only: the sections a link can go into */
function sectionKeys_() {

  return readTable_('Sections')
    .filter(function (row) { return (contentLine_(row.kind).toLowerCase() || 'links') === 'links'; })
    .map(function (row) { return contentLine_(row.key).toLowerCase(); });

}


function nextOrder_(rows, filter) {

  var max = 0;

  rows.filter(filter).forEach(function (row) {
    var order = contentNumber_(row.order);
    if (order !== null && !isNaN(order) && order > max) {
      max = order;
    }
  });

  return max + 10;

}


function nowStamp_() {

  // Date.now(), not new Date(): the same instant, but the tests' fake world can set it (tests/fakes/gas.mjs)
  return Utilities.formatDate(new Date(Date.now()), CONTENT_TIMEZONE, 'yyyy-MM-dd HH:mm');

}


/*
 * A public daily budget (Push.gs, Route.gs): "YYYY-MM-DD:n" for the UTC day,
 * kept in CacheService so a visitor's call costs no Script Property read or
 * write. The Script Property `name` is only a backing copy: written every
 * DAY_COUNT_FLUSH counts (and when the day is spent), read only when the
 * cache lost the key (an eviction, or six quiet hours). Such a loss forgets at
 * most the last DAY_COUNT_FLUSH - 1 counts; the budgets sit well under the
 * plans' own limits, so that costs nothing.
 * true = counted; false = the day's budget is spent (nothing counted).
 */
var DAY_COUNT_FLUSH = 10;

function takeDayCount_(cache, name, limit) {

  var today = new Date(Date.now()).toISOString().slice(0, 10);
  var key = 'daycount:' + name;
  var text = cache.get(key);
  var properties = null;

  if (!text) {
    properties = PropertiesService.getScriptProperties();
    text = properties.getProperty(name) || '';
  }

  var stored = String(text).split(':');
  var count = stored[0] === today ? Number(stored[1]) || 0 : 0;

  if (count >= limit) {
    return false;
  }

  count += 1;
  cache.put(key, today + ':' + count, 21600);

  if (count % DAY_COUNT_FLUSH === 0 || count >= limit) {
    (properties || PropertiesService.getScriptProperties()).setProperty(name, today + ':' + count);
  }

  return true;

}


/* =========================================================
   LINKS
========================================================= */

function apiSaveLink(input) {

  assertAdmin_();

  input = input || {};

  var problems = [];
  var existingId = contentLine_(input.id);

  if (existingId && !/^[\w-]{1,60}$/.test(existingId)) {
    problems.push('معرّف الرابط مش صحيح');
  }

  var featured = input.featured === true;
  var link = {
    title: input_(input.title, LIMITS.title, 'العنوان', problems, true),
    subtitle: input_(input.subtitle, LIMITS.subtitle, 'الوصف', problems, false),
    cta: featured ? input_(input.cta, LIMITS.cta, 'نص الزرار', problems, false) : '',
    badge: input_(input.badge, LIMITS.badge, 'الشارة', problems, false),
    url: safeHttpsUrl(input.url),
    icon: ICON_NAMES.indexOf(input.icon) !== -1 ? input.icon : 'link',
    style: LINK_STYLES.indexOf(input.style) !== -1 ? input.style : 'card',
    featured: featured,
    enabled: input.enabled !== false,
    section: featured ? '' : contentLine_(input.section).toLowerCase(),
    startAt: dateInput_(input.startAt, false, 'تاريخ البداية', problems),
    endAt: dateInput_(input.endAt, true, 'تاريخ النهاية', problems),
    // '' = from the icon, 'none' = straight to the link
    experience: linkExperiences_().indexOf(input.experience) !== -1 ? input.experience : ''
  };

  // the scene's own photos and video clips (schema 4; Items.gs galleryInput_):
  // written only when the editor sends them
  if (input.gallery !== undefined) {
    link.gallery = galleryInput_(input.gallery, problems);
  }

  if (!link.url) {
    problems.push('الرابط لازم يكون كامل ويبدأ بـ https://');
  }

  if (!featured && sectionKeys_().indexOf(link.section) === -1) {
    problems.push('اختار قسم للرابط');
  }

  var start = link.startAt && contentDateTime_(link.startAt, false);
  var end = link.endAt && contentDateTime_(link.endAt, true);

  if (start && end && start > end) {
    problems.push('تاريخ البداية بعد تاريخ النهاية');
  }

  if (problems.length) {
    fail_(problems);
  }

  return mutate_('link.save', link.title, function () {

    // someone else is editing it right now (Presence.gs; API mode only)
    assertUnlocked_(existingId ? 'links:' + existingId : '');

    var rows = readTable_('Links');
    var isNew = !existingId || !rows.some(function (row) { return row.id === existingId; });
    var before = isNew ? null : rows.filter(function (row) { return row.id === existingId; })[0];

    link.id = existingId || ('link-' + Utilities.getUuid().slice(0, 8));
    link.updatedAt = nowStamp_();

    if (isNew) {
      link.order = nextOrder_(rows, function (row) {
        return featured ? contentBool_(row.featured) : (!contentBool_(row.featured) && row.section === link.section);
      });
    }

    upsertRow_('Links', 'id', link);

    activityNote_({ action: isNew ? 'create' : 'update', type: 'links', id: link.id, title: link.title, changes: isNew ? null : activityDiff_(before, link) });

    return (isNew ? 'new ' : '') + link.id + ' ' + link.title;

  });

}


function apiSetLinkEnabled(id, enabled) {

  assertAdmin_();
  validId_(id);

  return mutate_('link.toggle', id + ' ' + enabled, function () {

    // someone else is editing it right now (Presence.gs; API mode only)
    assertUnlocked_('links:' + id);
    var row = activityBefore_('Links', 'id', id);
    if (!row) {
      throw new Error('الرابط مش موجود');
    }
    upsertRow_('Links', 'id', { id: id, enabled: enabled === true, updatedAt: nowStamp_() });
    activityNote_({ action: enabled === true ? 'enable' : 'disable', type: 'links', id: id, title: row.title });
  });

}


function apiDeleteLink(id) {

  assertAdmin_();
  validId_(id);

  return mutate_('link.delete', id, function () {

    // someone else is editing it right now (Presence.gs; API mode only)
    assertUnlocked_('links:' + id);
    var row = activityBefore_('Links', 'id', id);
    if (!deleteRow_('Links', 'id', id)) {
      throw new Error('الرابط مش موجود');
    }
    activityNote_({ action: 'delete', type: 'links', id: id, title: row ? row.title : id });
  });

}


/** Moves a link up (-1) or down (+1) within its group (featured or its section). */
function apiMoveLink(id, direction) {

  assertAdmin_();
  validId_(id);

  return mutate_('link.move', id + ' ' + direction, function () {

    var rows = sortRows_(readTable_('Links'));
    var target = rows.filter(function (row) { return row.id === id; })[0];

    if (!target) {
      throw new Error('الرابط مش موجود');
    }

    var group = rows.filter(function (row) {
      return contentBool_(target.featured)
        ? contentBool_(row.featured)
        : !contentBool_(row.featured) && row.section === target.section;
    });

    moveWithin_('Links', group, id, direction);
    activityNote_({ action: 'reorder', type: 'links', id: '', title: '' });

  });

}


function moveWithin_(table, group, id, direction) {

  var ids = group.map(function (row) { return row.id || row.key; });
  var from = ids.indexOf(id);
  var to = from + (direction < 0 ? -1 : 1);

  if (from === -1 || to < 0 || to >= ids.length) {
    return;
  }

  ids.splice(to, 0, ids.splice(from, 1)[0]);
  writeOrder_(table, table === 'Sections' ? 'key' : 'id', ids);

}


/* =========================================================
   SECTIONS
========================================================= */

/*
 * Saves a page section. New ones are link groups, placed right after the
 * last link group. Built-in sections (meeting, news, games...) are edited
 * here too (title, subtitle, schedule, look) but keep their kind.
 */
function apiSaveSection(input, isNew) {

  assertAdmin_();

  input = input || {};

  var problems = [];
  var key = contentLine_(input.key).toLowerCase();
  var builtin = builtinSection_(key);
  var title = input_(input.title, LIMITS.sectionTitle, 'عنوان القسم', problems, !builtin);
  var subtitle = input_(input.subtitle, LIMITS.subtitle, 'وصف القسم', problems, false);
  var visibleFrom = dateInput_(input.visibleFrom, false, 'يظهر من', problems);
  var visibleUntil = dateInput_(input.visibleUntil, true, 'يختفي بعد', problems);
  var theme = contentLine_(input.theme).toLowerCase();
  var icon = contentLine_(input.icon).toLowerCase();
  var banner = imageRef_(input.banner, problems);

  if (!/^[a-z][a-z0-9-]{0,30}$/.test(key)) {
    problems.push('مفتاح القسم: حروف إنجليزي صغيرة وأرقام وشرطة، ويبدأ بحرف (مثلاً events)');
  }

  if (isNew && builtin) {
    problems.push('مفتاح القسم ده محجوز لقسم أساسي، اختار مفتاح تاني');
  }

  if (visibleFrom && visibleUntil && contentDateTime_(visibleFrom, false) > contentDateTime_(visibleUntil, true)) {
    problems.push('يظهر من: لازم يكون قبل ميعاد الاختفاء');
  }

  if (theme && SECTION_THEMES.indexOf(theme) === -1) {
    problems.push('الشكل مش معروف');
  }

  if (icon && ICON_NAMES.indexOf(icon) === -1) {
    problems.push('الأيقونة مش معروفة');
  }

  // «شكل الخلفية» (schema 5): a whitelist; written only when the editor sends it
  var surfaces = {};

  ['surface', 'surfaceMobile'].forEach(function (name) {
    if (input[name] === undefined) return;
    var value = contentLine_(input[name]).toLowerCase();
    if (value && SECTION_SURFACES.indexOf(value) === -1) {
      problems.push((name === 'surface' ? 'شكل الخلفية' : 'على الموبايل') + ': الاختيار ده مش معروف');
      return;
    }
    surfaces[name] = value;
  });

  if (problems.length) {
    fail_(problems);
  }

  return mutate_('section.save', key, function () {

    // someone else is editing it right now (Presence.gs; API mode only)
    assertUnlocked_(isNew ? '' : 'sections:' + key);

    if (!isNew && builtin) ensureBuiltinRows_();
    var rows = sortRows_(readTable_('Sections'));
    var exists = rows.some(function (row) { return row.key === key; });
    var before = rows.filter(function (row) { return row.key === key; })[0] || null;

    if (isNew && exists) {
      throw new Error('في قسم بنفس المفتاح ده');
    }

    if (!isNew && !exists) {
      throw builtin
        ? appError_('الأقسام الأساسية محتاجة ترقية البيانات الأول.', 'من الإعدادات ← ترقية البيانات.')
        : new Error('القسم مش موجود');
    }

    var record = {
      key: key,
      title: title || (builtin ? builtin.title : ''),
      subtitle: subtitle,
      enabled: input.enabled !== false,
      visibleFrom: visibleFrom,
      visibleUntil: visibleUntil,
      theme: theme,
      icon: icon,
      banner: banner
    };

    if (!exists) {
      record.kind = 'links';
      record.order = 0;
    }

    var columns = headerIndex_(sheet_('Sections'));

    Object.keys(surfaces).forEach(function (name) {
      // a choice needs its column (schema 5): never dropped silently
      if (surfaces[name] && !columns[name]) {
        throw appError_('«شكل الخلفية» محتاج ترقية البيانات الأول.', 'من الإعدادات ← ترقية البيانات، وبعدين احفظ تاني.');
      }
      record[name] = surfaces[name];
    });

    upsertRow_('Sections', 'key', record);

    if (!exists) {
      // after the last link group, then everything renumbered 10, 20, 30...
      var keys = rows.map(function (row) { return row.key; });
      var lastLinks = -1;
      rows.forEach(function (row, i) {
        if ((contentLine_(row.kind).toLowerCase() || 'links') === 'links') lastLinks = i;
      });
      keys.splice(lastLinks + 1, 0, key);
      writeOrder_('Sections', 'key', keys);
    }

    activityNote_({ action: exists ? 'update' : 'create', type: 'sections', id: key, title: record.title || key, changes: exists ? activityDiff_(before, record) : null });

  });

}


/* the quick ظاهر / مخفي switch for any section */
function apiSetSectionEnabled(key, enabled) {

  assertAdmin_();
  validId_(key);

  return mutate_('section.enabled', key + ' ' + (enabled === true), function () {

    // someone else is editing it right now (Presence.gs; API mode only)
    assertUnlocked_('sections:' + key);
    if (builtinSection_(key)) ensureBuiltinRows_();
    var row = activityBefore_('Sections', 'key', key);
    if (!row) {
      throw builtinSection_(key)
        ? appError_('الأقسام الأساسية محتاجة ترقية البيانات الأول.', 'من الإعدادات ← ترقية البيانات.')
        : new Error('القسم مش موجود');
    }
    upsertRow_('Sections', 'key', { key: key, enabled: enabled === true });
    activityNote_({ action: enabled === true ? 'enable' : 'disable', type: 'sections', id: key, title: row.title || key });
  });

}


function apiDeleteSection(key) {

  assertAdmin_();
  validId_(key);

  if (builtinSection_(key)) {
    throw appError_('القسم ده أساسي ومينفعش يتمسح.', 'لو مش عايزه يظهر، اقفل «ظاهر» بتاعه.');
  }

  return mutate_('section.delete', key, function () {

    // someone else is editing it right now (Presence.gs; API mode only)
    assertUnlocked_('sections:' + key);

    var used = readTable_('Links').some(function (row) {
      return !contentBool_(row.featured) && row.section === key;
    });

    if (used) {
      throw new Error('القسم فيه روابط. انقلها أو امسحها الأول.');
    }

    var row = activityBefore_('Sections', 'key', key);

    if (!deleteRow_('Sections', 'key', key)) {
      throw new Error('القسم مش موجود');
    }

    activityNote_({ action: 'delete', type: 'sections', id: key, title: row ? row.title || key : key });

  });

}


/* a built-in section with no row yet («خبزنا اليومي», «حول كنيستنا» added 2026-12-03): its row, where the page shows it */
function ensureBuiltinRows_() {

  var rows = readTable_('Sections');
  var none = function () { return ''; };
  var quiet = function () {};
  var same = function (where, value) { return value; };
  var layout = resolveLayout_(rows, none, quiet, same);

  layout.rows.filter(function (row) { return row.virtual && row.kind !== 'meeting'; }).forEach(function (row) {
    upsertRow_('Sections', 'key', { key: row.key, kind: row.kind, title: row.title, order: row.order, enabled: true });
  });

}


function apiMoveSection(key, direction) {

  assertAdmin_();
  validId_(key);

  return mutate_('section.move', key + ' ' + direction, function () {
    ensureBuiltinRows_();
    moveWithin_('Sections', sortRows_(readTable_('Sections')), key, direction);
    activityNote_({ action: 'reorder', type: 'sections', id: '', title: '' });
  });

}


/* =========================================================
   CONTACTS
========================================================= */

function apiSaveContact(input) {

  assertAdmin_();

  input = input || {};

  var problems = [];
  var existingId = contentLine_(input.id);

  if (existingId && !/^[\w-]{1,60}$/.test(existingId)) {
    problems.push('معرّف جهة التواصل مش صحيح');
  }

  var method = CONTACT_METHODS.indexOf(input.method) !== -1 ? input.method : '';
  var phone = normalizePhone(input.phone);

  var contact = {
    name: input_(input.name, LIMITS.personName, 'الاسم', problems, true),
    role: input_(input.role, LIMITS.role, 'الدور', problems, false),
    description: input_(input.description, LIMITS.description, 'الوصف', problems, false),
    kind: CONTACT_KINDS.indexOf(input.kind) !== -1 ? input.kind : 'service',
    method: method,
    message: method === 'whatsapp' ? contentText_(input.message).slice(0, LIMITS.message) : '',
    enabled: input.enabled !== false
  };

  // the person card (schema 4): only written when the editor sends them, so
  // an editor that doesn't know these fields never wipes them
  if (input.image !== undefined) {
    contact.image = imageRef_(input.image, problems);
  }
  if (input.intro !== undefined) {
    contact.intro = input_(input.intro, LIMITS.contactIntro, 'جملة البداية', problems, false);
  }
  if (input.reply !== undefined) {
    contact.reply = contentText_(input.reply).slice(0, LIMITS.contactReply);
  }

  if (!method) {
    problems.push('اختار طريقة التواصل: اتصال أو واتساب');
  }

  if (!phone) {
    problems.push('رقم التليفون مش صحيح (مثال: 01012345678)');
  }
  else {
    // stored the way people write it locally; normalized again on publish
    contact.phone = phone.display.replace(/\s/g, '');
  }

  if (problems.length) {
    fail_(problems);
  }

  return mutate_('contact.save', contact.name, function () {

    // someone else is editing it right now (Presence.gs; API mode only)
    assertUnlocked_(existingId ? 'contacts:' + existingId : '');

    var rows = readTable_('Contacts');
    var isNew = !existingId || !rows.some(function (row) { return row.id === existingId; });
    var before = isNew ? null : rows.filter(function (row) { return row.id === existingId; })[0];

    contact.id = existingId || ('contact-' + Utilities.getUuid().slice(0, 8));
    contact.updatedAt = nowStamp_();

    if (isNew) {
      contact.order = nextOrder_(rows, function () { return true; });
    }

    upsertRow_('Contacts', 'id', contact);

    activityNote_({ action: isNew ? 'create' : 'update', type: 'contacts', id: contact.id, title: contact.name, changes: isNew ? null : activityDiff_(before, contact) });

    return (isNew ? 'new ' : '') + contact.id + ' ' + contact.name;

  });

}


function apiDeleteContact(id) {

  assertAdmin_();
  validId_(id);

  return mutate_('contact.delete', id, function () {

    // someone else is editing it right now (Presence.gs; API mode only)
    assertUnlocked_('contacts:' + id);
    var row = activityBefore_('Contacts', 'id', id);
    if (!deleteRow_('Contacts', 'id', id)) {
      throw new Error('جهة التواصل مش موجودة');
    }
    activityNote_({ action: 'delete', type: 'contacts', id: id, title: row ? row.name : id });
  });

}


function apiMoveContact(id, direction) {

  assertAdmin_();
  validId_(id);

  return mutate_('contact.move', id + ' ' + direction, function () {
    moveWithin_('Contacts', sortRows_(readTable_('Contacts')), id, direction);
    activityNote_({ action: 'reorder', type: 'contacts', id: '', title: '' });
  });

}


/* =========================================================
   SETTINGS (site, meeting, location, announcement)
========================================================= */

function apiSaveSettings(values) {

  assertAdmin_();

  values = values || {};

  var known = Object.create(null);

  SETTINGS_SPEC.forEach(function (spec) {
    known[spec[0]] = true;
  });

  var problems = [];
  var clean = {};

  Object.keys(values).forEach(function (key) {

    if (!known[key]) {
      problems.push('إعداد مش معروف: ' + key);
      return;
    }

    var value = values[key];

    if (/\.enabled$/.test(key)) {
      clean[key] = value === true;
      return;
    }

    switch (key) {

      case 'meeting.day': {
        var day = contentDay_(value);
        if (day === null) problems.push('يوم الاجتماع مش مفهوم');
        else clean[key] = ADMIN_META.days[day];
        return;
      }

      case 'meeting.time': {
        var time = contentTime_(value);
        if (!time) problems.push('الميعاد لازم يكون بالشكل 20:00');
        else clean[key] = time;
        return;
      }

      case 'meeting.durationMinutes': {
        var minutes = contentNumber_(value);
        if (minutes !== null && (isNaN(minutes) || minutes < 15 || minutes > 600 || Math.round(minutes) !== minutes)) {
          problems.push('مدة الاجتماع: عدد دقايق بين 15 و 600، أو سيبها فاضية');
        }
        else clean[key] = minutes === null ? '' : String(minutes);
        return;
      }

      case 'meeting.skipDates': {
        var dates = contentDigits_(value).split(/[,،\s]+/).filter(Boolean);
        var bad = dates.filter(function (d) { return contentDateTime_(d, false) === null || /[ T]/.test(d); });
        if (bad.length) problems.push('تواريخ الإلغاء مش مفهومة: ' + bad.join('، '));
        else clean[key] = dates.join(', ');
        return;
      }

      case 'notifications.historyDays':
      case 'games.endedHours': {
        var count = contentNumber_(value);
        var max = key === 'games.endedHours' ? 72 : 90;
        var min = key === 'games.endedHours' ? 0 : 1;
        if (count === null || isNaN(count) || count < min || count > max || Math.round(count) !== count) {
          problems.push((key === 'games.endedHours' ? 'عدد الساعات' : 'عدد الأيام') + ' لازم يكون رقم صحيح بين ' + min + ' و ' + max);
        }
        else clean[key] = String(count);
        return;
      }

      case 'location.lat':
      case 'location.lng': {
        var number = contentNumber_(value);
        var limit = key === 'location.lat' ? 90 : 180;
        if (number !== null && (isNaN(number) || Math.abs(number) > limit)) problems.push('الإحداثيات مش صحيحة');
        else clean[key] = number === null ? '' : String(number);
        return;
      }

      case 'location.mapsUrl':
      case 'announcement.linkUrl': {
        var raw = contentLine_(value);
        var url = safeHttpsUrl(raw);
        if (raw && !url) problems.push('اللينك لازم يكون كامل ويبدأ بـ https://');
        else clean[key] = url;
        return;
      }

      case 'announcement.expiresAt': {
        var date = dateInput_(value, true, 'تاريخ انتهاء الإعلان', problems);
        clean[key] = date;
        return;
      }

      case 'home.slides':
      case 'app.slides':
      case 'app.layout': {
        clean[key] = (key === 'app.layout' ? appLayout_ : slidesOrder_)(value).map(function (item) { return item.key + ':' + (item.on ? 1 : 0); }).join(',');
        return;
      }

      case 'announcement.tone': {
        clean[key] = ANNOUNCEMENT_TONES.indexOf(value) !== -1 ? value : 'info';
        return;
      }

      case 'announcement.text': {
        var text = contentText_(value);
        if (text.length > LIMITS.announcement) problems.push('نص الإعلان أطول من ' + LIMITS.announcement + ' حرف');
        clean[key] = text;
        return;
      }

      case 'site.name': {
        clean[key] = input_(value, LIMITS.siteName, 'اسم الخدمة', problems, true);
        return;
      }

      default: {
        var limits = {
          'site.tagline': LIMITS.tagline,
          'site.shareText': LIMITS.shareText,
          'meeting.title': LIMITS.title,
          'meeting.note': LIMITS.note,
          'location.name': LIMITS.title,
          'location.address': LIMITS.address,
          'location.note': LIMITS.note,
          'announcement.linkLabel': LIMITS.linkLabel
        };
        clean[key] = input_(value, limits[key] || 200, key, problems, false);
      }

    }

  });

  if (problems.length) {
    fail_(problems);
  }

  return mutate_('settings.save', Object.keys(clean).join(', '), function () {

    // someone else is editing it right now (Presence.gs; API mode only)
    assertUnlocked_(settingsLockKeys_(clean));

    var sheet = sheet_('Settings');
    var rows = readTable_('Settings');
    var next = null;
    var changed = [];

    Object.keys(clean).forEach(function (key) {

      var row = rows.filter(function (r) { return r.key === key; })[0];

      if (!row || String(row.value === null || row.value === undefined ? '' : row.value) !== String(clean[key])) {
        changed.push(key);
      }
      // an unchanged value: nothing to write (the form sends every field)
      else {
        return;
      }

      if (!row) {
        next = next ? next + 1 : nextRow_('Settings', rows);
        if (next > sheet.getMaxRows()) {
          sheet.insertRowsAfter(sheet.getMaxRows(), 1);
        }
      }

      var rowNumber = row ? row.__row : next;

      if (!row) {
        sheet.getRange(rowNumber, 1).setNumberFormat('@').setValue(key);
      }

      var cell = sheet.getRange(rowNumber, 2);

      if (typeof clean[key] === 'string') {
        cell.setNumberFormat('@');
      }

      cell.setValue(clean[key]);

    });

    if (changed.length) tableTouch_('Settings');

    if (changed.length) {
      var group = settingsGroups_(changed);
      activityNote_({ action: 'settings', type: 'settings', id: group, title: group, changes: { keys: changed.slice(0, 12) } });
    }

  });

}


/* =========================================================
   MAPS HELPER
========================================================= */

/**
 * Reads coordinates from a Google Maps link (short links are followed).
 * Only Google Maps hosts are fetched.
 */
function apiResolveMapsUrl(url) {

  assertAdmin_();

  var current = safeHttpsUrl(url);

  if (!isGoogleMapsUrl_(current)) {
    throw new Error('ده مش لينك جوجل ماب');
  }

  for (var hop = 0; hop < 5; hop++) {

    var coords = coordsFromMapsUrl_(current);

    if (coords) {
      return coords;
    }

    var response = UrlFetchApp.fetch(current, { followRedirects: false, muteHttpExceptions: true });
    var headers = response.getHeaders();
    var next = safeHttpsUrl(headers.Location || headers.location || '');

    // only ever follow redirects that stay on Google Maps
    if (!isGoogleMapsUrl_(next)) {
      break;
    }

    current = next;

  }

  throw new Error('مقدرناش نطلع الإحداثيات من اللينك. اكتبها بإيدك.');

}


/* Exact host match (a prefix/regex check would accept maps.app.goo.gl.evil.com). */
function isGoogleMapsUrl_(url) {

  var match = /^https:\/\/([^\/?#:]+)(?::\d+)?(\/[^?#]*)?/i.exec(url || '');

  if (!match) {
    return false;
  }

  var host = match[1].toLowerCase();
  var path = match[2] || '/';

  if (host === 'maps.app.goo.gl') {
    return true;
  }

  if (host === 'goo.gl') {
    return path.indexOf('/maps') === 0;
  }

  if (/^maps\.google\.(com|com\.eg)$/.test(host)) {
    return true;
  }

  return /^(www\.)?google\.(com|com\.eg)$/.test(host) && path.indexOf('/maps') === 0;

}


function coordsFromMapsUrl_(url) {

  var place = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(url);
  var at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(url);
  var query = /[?&](?:q|query|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C)(-?\d+(?:\.\d+)?)/i.exec(url);
  var match = place || query || at;

  if (!match) {
    return null;
  }

  var lat = Number(match[1]);
  var lng = Number(match[2]);

  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat: lat, lng: lng } : null;

}
