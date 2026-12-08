/**
 * Sidera feedback: the Google Sheet's script (docs/27-feedback.md).
 *
 * Paste this whole file into the Sheet's Apps Script editor (Extensions -> Apps Script), set the
 * script properties below, run setUp() once, then deploy it as a web app. The site's backend
 * sends each message here; this script
 *
 *   1. checks the shared secret,
 *   2. saves the pictures in a private Google Drive folder,
 *   3. adds a row to the "Feedback" tab, with links to the pictures,
 *   4. emails the owner, with the pictures attached and Reply-To set to the sender,
 *   5. once a day, deletes rows and pictures older than 12 months (cleanUp).
 *
 * Script properties (Project Settings -> Script properties):
 *   SECRET        required. A long random value, the same as ASTRONOMIA_FEEDBACK_SHEET_SECRET.
 *   FOLDER_ID     required. The Drive folder for pictures: the part of its address after
 *                 /folders/. Keep the folder private; never share it by link.
 *   NOTIFY_EMAIL  optional. Who gets the emails. Default: the account that deployed the script.
 *   NOTIFY_KINDS  optional. Which kinds are emailed, comma separated. Default: all of them,
 *                 idea,complaint,problem,payment,other.
 */

var TAB = 'Feedback';
var KEEP_MONTHS = 12;
var HEADERS = [
  'Received', 'ID', 'Kind', 'Message', 'Email', 'Language', 'Page', 'Browser', 'Account',
  'Pictures', 'Status', 'Notes'
];
var KIND_NAMES = {
  idea: 'Idea',
  complaint: 'Complaint',
  problem: 'Something is not working',
  payment: 'Payment or order',
  other: 'Something else'
};
var ALL_KINDS = 'idea,complaint,problem,payment,other';

/** Run once by hand: makes the tab and its headings, and the daily clean up. */
function setUp() {
  sheet_();
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'cleanUp') ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('cleanUp').timeBased().everyDays(1).atHour(3).create();
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) throw new Error('Set the SECRET script property first.');
  DriveApp.getFolderById(props.getProperty('FOLDER_ID')); // fails here if the folder is wrong
}

/** The site's backend calls this. */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var props = PropertiesService.getScriptProperties();
    var secret = props.getProperty('SECRET');
    var data = JSON.parse(e.postData.contents);
    if (!secret || data.secret !== secret) return reply_({ ok: false, error: 'wrong secret' });

    var sheet = sheet_();
    // The backend tries again when it gets no answer: a message already here is not added twice.
    if (sheet.getRange('B:B').createTextFinder(String(data.id)).matchEntireCell(true).findNext()) {
      return reply_({ ok: true, duplicate: true });
    }

    var folder = DriveApp.getFolderById(props.getProperty('FOLDER_ID'));
    var blobs = [];
    var links = [];
    (data.images || []).slice(0, 3).forEach(function (image) {
      var blob = Utilities.newBlob(Utilities.base64Decode(image.data), 'image/jpeg', image.name);
      links.push(folder.createFile(blob).getUrl());
      blobs.push(blob);
    });

    sheet.appendRow([
      new Date(data.created_at),
      safe_(data.id),
      safe_(KIND_NAMES[data.kind] || data.kind),
      safe_(data.message),
      safe_(data.email),
      safe_(data.lang),
      safe_(data.page),
      safe_(data.user_agent),
      safe_(data.account),
      links.join('\n'),
      'new',
      ''
    ]);

    var kinds = (props.getProperty('NOTIFY_KINDS') || ALL_KINDS).split(',').map(function (k) {
      return k.trim();
    });
    if (kinds.indexOf(data.kind) !== -1) notify_(data, blobs, links, props);
    return reply_({ ok: true });
  } catch (error) {
    console.error(error);
    return reply_({ ok: false, error: String(error && error.message ? error.message : error) });
  } finally {
    lock.releaseLock();
  }
}

/** Daily: deletes rows and pictures older than KEEP_MONTHS, as the privacy page promises. */
function cleanUp() {
  var cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - KEEP_MONTHS);

  var sheet = sheet_();
  var last = sheet.getLastRow();
  if (last > 1) {
    var dates = sheet.getRange(2, 1, last - 1, 1).getValues();
    // From the bottom up, so deleting a row does not move the ones still to check.
    for (var row = dates.length - 1; row >= 0; row--) {
      var received = dates[row][0];
      if (received instanceof Date && received < cutoff) sheet.deleteRow(row + 2);
    }
  }

  var folderId = PropertiesService.getScriptProperties().getProperty('FOLDER_ID');
  var files = DriveApp.getFolderById(folderId).getFiles();
  while (files.hasNext()) {
    var file = files.next();
    if (file.getDateCreated() < cutoff) file.setTrashed(true);
  }
}

function notify_(data, blobs, links, props) {
  var to = props.getProperty('NOTIFY_EMAIL') || Session.getEffectiveUser().getEmail();
  var kind = KIND_NAMES[data.kind] || data.kind;
  var first = String(data.message || '').replace(/\s+/g, ' ').slice(0, 60);
  var lines = [
    kind + ' (' + (data.lang === 'si' ? 'Sinhala' : 'English') + ')',
    '',
    String(data.message || ''),
    '',
    'Email: ' + (data.email || '(none)'),
    'Page: ' + (data.page || '(unknown)'),
    'Account: ' + (data.account || '(not signed in)'),
    'Browser: ' + (data.user_agent || ''),
    'ID: ' + data.id
  ];
  if (links.length) lines.push('', 'Pictures:', links.join('\n'));
  var message = {
    to: to,
    subject: '[Sidera] ' + kind + ': ' + first,
    body: lines.join('\n'),
    attachments: blobs,
    name: 'Sidera feedback'
  };
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email || '')) message.replyTo = data.email;
  MailApp.sendEmail(message);
}

function sheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(TAB);
  if (!sheet) {
    sheet = book.insertSheet(TAB);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.getRange('D:D').setWrap(true);
  }
  return sheet;
}

/** Text the Sheet must not run: a cell starting with = + - or @ would be read as a formula. */
function safe_(value) {
  var text = value === undefined || value === null ? '' : String(value);
  return /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
}

function reply_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(
    ContentService.MimeType.JSON
  );
}
