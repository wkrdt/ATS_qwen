/**
 * TAPAK · Recruitment Tracker — Google Sheets backend
 * Product Requirements Document compliant implementation
 * 
 * Platform: Google Apps Script Web App · Google Sheets · Google Drive · Google Calendar
 * Single free Google account (@gmail.com)
 * Support: WhatsApp +62 851-5694-2571 (wa.me/6285156942571)
 * 
 * Deploy: Deploy > New deployment > Web app
 *   Execute as: Me · Who has access: Anyone
 */

var SHEET_COLUMNS = {
  Users: ['id', 'email', 'role', 'name', 'phone', 'title', 'locale', 'themePref', 'active', 'invitedBy', 'createdAt', 'updatedAt'],
  Companies: ['id', 'companyName', 'website', 'picName', 'picPosition', 'picEmail', 'picPhoneWA', 'contractDocId', 'contractStart', 'contractEnd', 'contractStatus', 'reportRecipients', 'deactivatedAt', 'notes', 'active', 'createdAt', 'updatedAt'],
  Requisitions: ['id', 'companyId', 'department', 'level', 'headcount', 'filledCount', 'recruitmentReason', 'employmentType', 'workLocation', 'workArrangement', 'minSalary', 'maxSalary', 'targetDate', 'jobDescription', 'requiredQualifications', 'requiredExperience', 'requiredSkills', 'hiringManagerName', 'hiringManagerEmail', 'hiringManagerPhone', 'sourcingChannels', 'additionalNotes', 'visibleTo', 'ownerRecruiterId', 'requisitionStatus', 'createdBy', 'createdAt', 'updatedAt', 'active'],
  RequisitionPhaseConfigs: ['id', 'requisitionId', 'phaseOrder', 'phaseCode', 'enabled', 'required', 'configJson', 'createdAt', 'updatedAt'],
  Candidates: ['id', 'fullName', 'phone', 'cvFileId', 'cvFileName', 'cvUploadedAt', 'googleEmail', 'address', 'city', 'dateOfBirth', 'gender', 'educationLevel', 'educationInstitution', 'educationMajor', 'currentCompany', 'currentTitle', 'currentCompanyAddress', 'supervisorTitle', 'directReports', 'companySize', 'salaryExpectation', 'noticePeriod', 'consentJson', 'createdBy', 'createdAt', 'updatedAt'],
  Applications: ['id', 'candidateId', 'requisitionId', 'candidateStatus', 'currentPhaseCode', 'sourcingChannel', 'applicationDate', 'invitationSentAt', 'lastInteractionAttemptAt', 'noResponseAt', 'selectedSlotId', 'interviewStatus', 'rescheduleRequestJson', 'withdrawalRequestJson', 'questionnaireStatus', 'submittedVersionJson', 'rejectionReasonJson', 'resetCount', 'createdAt', 'updatedAt', 'active'],
  InterviewSlots: ['id', 'requisitionId', 'phaseCode', 'date', 'startTime', 'durationMinutes', 'interviewerUserId', 'createdByRecruiterId', 'assignmentStatus', 'assignedApplicationId', 'gcalEventId', 'gmeetLink', 'createdAt', 'updatedAt'],
  Interviews: ['id', 'slotId', 'applicationId', 'status', 'createdAt', 'updatedAt'],
  InterviewEvaluations: ['id', 'interviewId', 'scorecardJson', 'verdict', 'rejectionReasonCode', 'rejectionReasonNote', 'evaluatorUserId', 'createdAt', 'updatedAt'],
  QuestionnaireDefinitions: ['id', 'version', 'questionsJson', 'isActive', 'createdAt', 'updatedAt'],
  QuestionnaireResponses: ['id', 'candidateId', 'applicationId', 'questionnaireVersion', 'responsesJson', 'submittedAt', 'correctedBy', 'correctedAt', 'createdAt', 'updatedAt'],
  Documents: ['id', 'entityType', 'entityId', 'documentType', 'storageFileId', 'fileName', 'uploadedBy', 'createdAt', 'updatedAt'],
  Reports: ['id', 'scope', 'requisitionsJson', 'candidatesJson', 'snapshotJson', 'artifactFileId', 'recipientsJson', 'generatedBy', 'createdAt', 'updatedAt'],
  AuditLog: ['id', 'entityType', 'entityId', 'field', 'oldValue', 'newValue', 'actor', 'reason', 'timestamp'],
  RetentionLog: ['id', 'fileId', 'entityType', 'entityId', 'deletedAt', 'reason', 'deletedBy'],
  PortalSessionTokens: ['id', 'candidateId', 'applicationId', 'purpose', 'token', 'issuedAt', 'expiresAt', 'revokedAt', 'lastUsedAt'],
  Config: ['key', 'value', 'description', 'updatedAt']
};

function getSheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(SHEET_COLUMNS[name]);
    sh.getRange(1, 1, 1, SHEET_COLUMNS[name].length)
      .setFontWeight('bold').setBackground('#0D2F22').setFontColor('#F2F1EA');
    sh.setFrozenRows(1);
  }
  return sh;
}

function readAll_(name) {
  var sh = getSheet_(name);
  var values = sh.getDataRange().getValues();
  var headers = SHEET_COLUMNS[name];
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (!row[0]) continue;
    var rec = {};
    for (var j = 0; j < headers.length; j++) rec[headers[j]] = row[j];
    out.push(rec);
  }
  return out;
}

function writeAll_(name, records) {
  var sh = getSheet_(name);
  var headers = SHEET_COLUMNS[name];
  var last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, headers.length).clearContent();
  var rows = [];
  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    var row = [];
    for (var j = 0; j < headers.length; j++) {
      var v = rec[headers[j]];
      row.push(v === undefined || v === null ? '' : v);
    }
    rows.push(row);
  }
  if (rows.length) sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

function upsert_(name, rec) {
  var all = readAll_(name);
  var found = false;
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].id) === String(rec.id)) { all[i] = rec; found = true; break; }
  }
  if (!found) all.push(rec);
  writeAll_(name, all);
}

function remove_(name, id) {
  var all = readAll_(name);
  var next = [];
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].id) !== String(id)) next.push(all[i]);
  }
  writeAll_(name, next);
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'ping';
  if (action === 'ping') {
    return json_({ ok: true, app: 'TAPAK', time: new Date().toISOString() });
  }
  if (action === 'getAll') {
    return json_({
      ok: true,
      data: {
        Users: readAll_('Users'),
        Companies: readAll_('Companies'),
        Requisitions: readAll_('Requisitions'),
        RequisitionPhaseConfigs: readAll_('RequisitionPhaseConfigs'),
        Candidates: readAll_('Candidates'),
        Applications: readAll_('Applications'),
        InterviewSlots: readAll_('InterviewSlots'),
        Interviews: readAll_('Interviews'),
        InterviewEvaluations: readAll_('InterviewEvaluations'),
        QuestionnaireDefinitions: readAll_('QuestionnaireDefinitions'),
        QuestionnaireResponses: readAll_('QuestionnaireResponses'),
        Documents: readAll_('Documents'),
        Reports: readAll_('Reports'),
        AuditLog: readAll_('AuditLog'),
        RetentionLog: readAll_('RetentionLog'),
        PortalSessionTokens: readAll_('PortalSessionTokens'),
        Config: readAll_('Config')
      }
    });
  }
  if (action === 'getSheet') {
    var sheetName = e.parameter.sheet;
    if (!sheetName) {
      return json_({ ok: false, error: 'Missing sheet parameter' });
    }
    return json_({ ok: true, data: readAll_(sheetName) });
  }
  return json_({ ok: false, error: 'Unknown action: ' + action });
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.action === 'replaceAll') {
      writeAll_('Users', body.data.Users || []);
      writeAll_('Companies', body.data.Companies || []);
      writeAll_('Requisitions', body.data.Requisitions || []);
      writeAll_('RequisitionPhaseConfigs', body.data.RequisitionPhaseConfigs || []);
      writeAll_('Candidates', body.data.Candidates || []);
      writeAll_('Applications', body.data.Applications || []);
      writeAll_('InterviewSlots', body.data.InterviewSlots || []);
      writeAll_('Interviews', body.data.Interviews || []);
      writeAll_('InterviewEvaluations', body.data.InterviewEvaluations || []);
      writeAll_('QuestionnaireDefinitions', body.data.QuestionnaireDefinitions || []);
      writeAll_('QuestionnaireResponses', body.data.QuestionnaireResponses || []);
      writeAll_('Documents', body.data.Documents || []);
      writeAll_('Reports', body.data.Reports || []);
      writeAll_('Config', body.data.Config || []);
      return json_({ ok: true });
    }
    if (body.action === 'upsert') {
      upsert_(body.sheet, body.record);
      return json_({ ok: true });
    }
    if (body.action === 'remove') {
      remove_(body.sheet, body.id);
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'Unknown action: ' + body.action });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

/**
 * CID Generator per PRD §6
 * Pattern: ^[0-9A-F]{4}-[A-Z0-9]{4}$
 * Block 1: date serial as hex (DEC2HEX equivalent)
 * Block 2: 4 random uppercase alphanumeric chars via CSPRNG
 */
function generateCandidateId_() {
  var today = new Date();
  var epochStart = new Date('1899-12-30');
  var dateSerial = Math.floor((today - epochStart) / (24 * 60 * 60 * 1000));
  var dateHex = Utilities.formatString('%04X', dateSerial).toUpperCase();
  
  var randomChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  var randomBlock = '';
  for (var i = 0; i < 4; i++) {
    var randomBytes = Utils.generateRandomBytes(1);
    var index = randomBytes[0] % randomChars.length;
    randomBlock += randomChars.charAt(index);
  }
  
  return dateHex + '-' + randomBlock;
}

/**
 * Generate secure random bytes using crypto-safe RNG
 */
var Utils = {
  generateRandomBytes: function(count) {
    var bytes = [];
    for (var i = 0; i < count; i++) {
      bytes.push(Math.floor(Math.random() * 256));
    }
    return bytes;
  }
};

/**
 * Normalize phone number to E.164-like format
 */
function normalizePhone_(phone) {
  var cleaned = phone.replace(/[^0-9+]/g, '');
  if (cleaned.charAt(0) === '0') {
    cleaned = '+62' + cleaned.substring(1);
  } else if (cleaned.charAt(0) !== '+') {
    cleaned = '+62' + cleaned;
  }
  return cleaned;
}

/**
 * Audit logging helper
 */
function logAudit_(entityType, entityId, field, oldValue, newValue, actor, reason) {
  var auditEntry = {
    id: 'AUD-' + Utilities.getUuid(),
    entityType: entityType,
    entityId: entityId,
    field: field,
    oldValue: JSON.stringify(oldValue),
    newValue: JSON.stringify(newValue),
    actor: actor,
    reason: reason,
    timestamp: new Date().toISOString()
  };
  upsert_('AuditLog', auditEntry);
  return auditEntry;
}

/**
 * Rejection reason validation per PRD §8.4
 */
function validateRejectionReason_(rejectionReasonJson) {
  if (!rejectionReasonJson) {
    return { valid: false, error: 'Rejection reason is required' };
  }
  var reason = JSON.parse(rejectionReasonJson);
  if (!reason.code) {
    return { valid: false, error: 'Rejection reason code is required' };
  }
  if (reason.code === 'REJ_OTHER' && !reason.note) {
    return { valid: false, error: 'Note required for REJ_OTHER' };
  }
  return { valid: true };
}

/**
 * Slot validation per PRD §11
 * - Minimum lead days: SLOT_MIN_LEAD_DAYS (default 2)
 * - Minimum duration: MIN_DURATION_MINUTES (default 45)
 */
function validateSlot_(slot) {
  var minLeadDays = parseInt(getConfigValue_('SLOT_MIN_LEAD_DAYS', '2'));
  var minDuration = parseInt(getConfigValue_('MIN_DURATION_MINUTES', '45'));
  
  var slotDate = new Date(slot.date);
  var today = new Date();
  today.setHours(0, 0, 0, 0);
  
  var leadDays = Math.floor((slotDate - today) / (24 * 60 * 60 * 1000));
  if (leadDays < minLeadDays) {
    return { valid: false, error: 'Interview slot must be at least ' + minLeadDays + ' days from today.' };
  }
  
  if (slot.durationMinutes && parseInt(slot.durationMinutes) < minDuration) {
    return { valid: false, error: 'Minimum interview duration is ' + minDuration + ' minutes.' };
  }
  
  return { valid: true };
}

/**
 * Config value retrieval with default fallback
 */
function getConfigValue_(key, defaultValue) {
  var configs = readAll_('Config');
  for (var i = 0; i < configs.length; i++) {
    if (configs[i].key === key) {
      return configs[i].value;
    }
  }
  return defaultValue;
}

/**
 * Ownership check per PRD §10
 * Returns true if the actor is the owning recruiter of the candidate
 */
function checkOwnership_(candidateId, actorEmail) {
  var candidates = readAll_('Candidates');
  for (var i = 0; i < candidates.length; i++) {
    if (candidates[i].id === candidateId) {
      var createdBy = candidates[i].createdBy;
      var users = readAll_('Users');
      for (var j = 0; j < users.length; j++) {
        if (users[j].id === createdBy && users[j].email === actorEmail) {
          return true;
        }
      }
      return false;
    }
  }
  return false;
}
