/**
 * ============================================================================
 * Work Workers — Google Apps Script Backend v3 (Sheets + Drive + Firebase Bridge)
 * ============================================================================
 * NO EMAIL/PASSWORD REQUIRED FOR DRIVE & SHEETS UPDATES:
 *   Users authenticated via Google Sign-In (Firebase ID Token) automatically
 *   sync records and upload/fetch/edit/delete Drive photos without any password.
 *
 * SETUP STEPS:
 * 1. Open https://script.google.com/ -> New project (or Sheet -> Extensions -> Apps Script).
 * 2. Paste this entire Code.gs and Save (Ctrl+S).
 * 3. Project Settings -> Script properties:
 *      - PRIME_ADMIN_EMAIL         (default: partebhupendra8989@gmail.com)
 *      - FIREBASE_API_KEY          (Firebase Web API key — verifies Google Sign-In ID tokens)
 *      - FIREBASE_PROJECT_ID       (optional — validates token aud/iss)
 *      - CONTROLLER_PIN            (6-digit App Controller PIN)
 *      - APPS_SCRIPT_SHARED_SECRET (optional proxy secret)
 *      - GOOGLE_MAPS_API_KEY       (optional Maps key)
 *      - CACHE_TTL_SECONDS         (optional, default 300)
 * 4. Deploy -> New deployment -> Web app (Execute as: "Me", Who has access: "Anyone").
 * 5. Authorize Sheets & Drive permissions once, then copy the /exec Web App URL into
 *    Work Workers -> Settings -> Server.
 */

var CONFIG = {
  SPREADSHEET_NAME: 'Work Workers Database',
  DRIVE_FOLDER_NAME: 'Work Workers Media & Docs',
  UNIVERSAL_ENGINE_VERSION: 3,
  UNIVERSAL_ENGINE_NAME: 'Work Workers Universal Engine v3 (Fast Sync Edition)',
  SESSION_TTL_DAYS: 7,
  HASH_ROUNDS: 250,
  MAX_UPLOAD_BYTES: 5 * 1024 * 1024, // 5 MB safe limit for Apps Script JSON upload
  MAX_BATCH_OPS: 15, // Max atomic operations in a single universal_batch call
  MAX_EXTRA_JSON_BYTES: 24000, // Safe per-cell JSON extension limit
  CACHE_TTL_SECONDS: 300, // 5 min chunked ScriptCache for 1000+ concurrent readers
  SESSION_CACHE_SECONDS: 600, // 10 min fast session lookup cache
  CACHE_CHUNK_SIZE: 85000, // Safely below Apps Script 100 KB per-key cache limit
  CONTROLLER_TTL_SECONDS: 21600, // 6 hours max ScriptCache TTL for App Controller session
  DEFAULT_LAT: 21.9012, // Default center latitude (overridable via Script Property DEFAULT_LAT)
  DEFAULT_LNG: 77.9012, // Default center longitude (overridable via Script Property DEFAULT_LNG)
  DEFAULT_CITY: 'Betul, Madhya Pradesh', // Overridable via Script Property DEFAULT_CITY
};

// ==================== PER-EXECUTION CACHE & SCRIPT PROPERTIES ENV ENGINE ====================

var EXEC_PROPS_CACHE_ = null;
var EXEC_RECORDS_CACHE_ = {};
var EXEC_WS_CACHE_ = null;
var EXEC_FIREBASE_AUTH_ = { idToken: '', error: '', code: '' };
var EXEC_FIREBASE_USER_CREATED_ = false;

function resetExecutionMemory_() {
  EXEC_PROPS_CACHE_ = null;
  EXEC_RECORDS_CACHE_ = {};
  EXEC_WS_CACHE_ = null;
  EXEC_FIREBASE_AUTH_ = { idToken: '', error: '', code: '' };
  EXEC_FIREBASE_USER_CREATED_ = false;
  SHEET_HEADER_CACHE_ = {};
  SHEET_HEADER_INDEX_CACHE_ = {};
}

function getAllScriptProps_() {
  if (EXEC_PROPS_CACHE_) return EXEC_PROPS_CACHE_;
  try {
    EXEC_PROPS_CACHE_ = PropertiesService.getScriptProperties().getProperties() || {};
  } catch (e) {
    EXEC_PROPS_CACHE_ = {};
  }
  return EXEC_PROPS_CACHE_;
}

function getScriptEnv_(key, fallback) {
  var props = getAllScriptProps_();
  var val = props[key];
  if (val !== undefined && val !== null && String(val).trim() !== '') {
    return String(val).trim();
  }
  return fallback !== undefined ? fallback : '';
}

function getScriptEnvNumber_(key, fallback) {
  var raw = getScriptEnv_(key, '');
  if (!raw) return fallback;
  var num = Number(raw);
  return isNaN(num) || !isFinite(num) ? fallback : num;
}

function getPrimeAdminEmail_() {
  return normalizeEmail_(
    getScriptEnv_('PRIME_ADMIN_EMAIL', '') ||
      getScriptEnv_('ADMIN_EMAIL', '') ||
      getScriptEnv_('VITE_PRIME_ADMIN_EMAIL', '') ||
      'partebhupendra8989@gmail.com'
  );
}

function getSpreadsheetName_() {
  return CONFIG.SPREADSHEET_NAME;
}

function getDriveFolderName_() {
  return CONFIG.DRIVE_FOLDER_NAME;
}

function getCacheTtlSeconds_() {
  var sec = getScriptEnvNumber_('CACHE_TTL_SECONDS', CONFIG.CACHE_TTL_SECONDS);
  return Math.max(30, Math.min(21600, Math.round(sec)));
}

function getSessionTtlDays_() {
  var days = getScriptEnvNumber_('SESSION_TTL_DAYS', CONFIG.SESSION_TTL_DAYS);
  return Math.max(1, Math.min(365, Math.round(days)));
}

function getDefaultLat_() {
  return getScriptEnvNumber_('DEFAULT_LAT', CONFIG.DEFAULT_LAT);
}

function getDefaultLng_() {
  return getScriptEnvNumber_('DEFAULT_LNG', CONFIG.DEFAULT_LNG);
}

function getDefaultCity_() {
  return getScriptEnv_('DEFAULT_CITY', CONFIG.DEFAULT_CITY) || CONFIG.DEFAULT_CITY;
}

function getAdminWhatsAppHelp_() {
  return getScriptEnv_('ADMIN_WHATSAPP_HELP', '');
}

/**
 * Optional one-time helper you can run directly inside the Apps Script Editor
 * to populate Script Properties without editing Code.gs lines.
 */
function setupEnvironmentProperties(customProps) {
  var input = (customProps && typeof customProps === 'object') ? customProps : {};
  var allowedKeys = [
    'PRIME_ADMIN_EMAIL',
    'PRIME_ADMIN_PASSWORD',
    'FIREBASE_API_KEY',
    'FIREBASE_PROJECT_ID',
    'CONTROLLER_PIN',
    'APPS_SCRIPT_SHARED_SECRET',
    'GOOGLE_MAPS_API_KEY',
    'APP_SHARE_URL',
    'SCIFI_VIDEO_URL',
    'ADMIN_WHATSAPP_HELP',
    'CACHE_TTL_SECONDS',
    'SESSION_TTL_DAYS',
    'DEFAULT_LAT',
    'DEFAULT_LNG',
    'DEFAULT_CITY',
  ];
  var scriptProps = PropertiesService.getScriptProperties();
  var updatedKeys = [];
  for (var i = 0; i < allowedKeys.length; i++) {
    var k = allowedKeys[i];
    if (input[k] !== undefined && input[k] !== null && String(input[k]).trim() !== '') {
      scriptProps.setProperty(k, String(input[k]).trim());
      updatedKeys.push(k);
    }
  }
  EXEC_PROPS_CACHE_ = null;
  try {
    var cache = CacheService.getScriptCache();
    cache.remove('RM_ADMIN_EMAILS');
    cache.remove('RM_PUBLIC_CFG');
    cache.remove('RM_DEV_APPS');
  } catch (e) {}
  return { ok: true, updatedKeys: updatedKeys };
}

function verifySharedSecretIfConfigured_(body) {
  var expectedSecret = getScriptEnv_('APPS_SCRIPT_SHARED_SECRET', '');
  if (!expectedSecret) return true;
  var incomingSecret = body && body.sharedSecret ? String(body.sharedSecret).trim() : '';
  if (!incomingSecret) return false;
  return timingSafeEqual_(sha256Hex_(incomingSecret), sha256Hex_(expectedSecret));
}

function getEnvironmentDiagnostics_(spreadsheet) {
  var primeEmail = getPrimeAdminEmail_();
  var pinRow = spreadsheet ? findRecordByField_(spreadsheet, 'App_Config', 'key', 'CONTROLLER_PIN_HASH') : null;
  var envPin = getScriptEnv_('CONTROLLER_PIN', '') || getScriptEnv_('DEFAULT_CONTROLLER_PIN', '') || getScriptEnv_('VITE_CONTROLLER_PIN', '');
  return {
    primeAdminEmailConfigured: Boolean(primeEmail),
    primeAdminEmailMasked: primeEmail ? (primeEmail.slice(0, 2) + '***@' + (primeEmail.split('@')[1] || '')) : '',
    primeAdminPasswordConfigured: Boolean(getScriptEnv_('PRIME_ADMIN_PASSWORD', '')),
    firebaseApiKeyConfigured: Boolean(getScriptEnv_('FIREBASE_API_KEY', '') || getScriptEnv_('VITE_FIREBASE_API_KEY', '')),
    firebaseProjectId: getScriptEnv_('FIREBASE_PROJECT_ID', '') || getScriptEnv_('VITE_FIREBASE_PROJECT_ID', ''),
    controllerPinConfigured: Boolean((pinRow && String(pinRow.value || '')) || /^\d{6}$/.test(envPin)),
    sharedSecretProtected: Boolean(getScriptEnv_('APPS_SCRIPT_SHARED_SECRET', '')),
    mapsApiKeyConfigured: Boolean(getScriptEnv_('GOOGLE_MAPS_API_KEY', '')),
    sciFiVideoConfigured: Boolean(getScriptEnv_('SCIFI_VIDEO_URL', '')),
    spreadsheetName: getSpreadsheetName_(),
    driveFolderName: getDriveFolderName_(),
    cacheTtlSeconds: getCacheTtlSeconds_(),
    sessionTtlDays: getSessionTtlDays_(),
    defaultCity: getDefaultCity_(),
  };
}


var UNIVERSAL_CAPABILITIES = [
  'auto_sheets',
  'auto_columns',
  'collection_policies',
  'structured_query',
  'collection_upsert',
  'core_extra_fields',
  'atomic_batch',
  'dynamic_drive_folders',
  'universal_kv',
  'universal_notifications',
];

var VALID_COLLECTION_POLICIES = [
  'public_read_auth_write',
  'owner_only',
  'admin_only',
  'public_read_admin_write',
  'auth_read_owner_write',
];

var DRIVE_CATEGORY_FOLDERS = {
  profile_photo: 'Profile_Photos',
  shop_photo: 'Shop_Photos',
  work_proof: 'Work_Proofs',
  kyc_document: 'KYC_Private',
  user_record: 'Account_Backups',
  app_icon: 'Developer_App_Icons',
};

var RESERVED_SYSTEM_SHEETS = [
  'Users',
  'Sessions',
  'Transactions',
  'Notifications',
  'Connections',
  'App_Config',
  'Admins',
  '_Collection_Policies',
];

var PROTECTED_INTERNAL_CONFIG_KEYS = [
  'CONTROLLER_PIN_HASH',
  'CONTROLLER_PIN_SALT',
];

var ALLOWED_MIME_PREFIXES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/json',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

var SHEET_SCHEMAS = {
  Users: [
    'uid', 'email', 'passwordHash', 'passwordSalt', 'role', 'networkIdentity', 'displayName', 'publicDisplayName', 'businessName',
    'phone', 'city', 'fullAddress', 'upiId', 'referredByCode', 'referredByUid', 'referralCode',
    'skillsJson', 'bio', 'avatarUrl', 'coverTheme',
    'websiteUrl', 'instagramHandle', 'instagramUrl', 'profilePhotosJson', 'qualificationsJson',
    'subscriptionPlanId', 'subscriptionPlanName', 'subscriptionStatus', 'subscriptionStartsAt', 'subscriptionExpiresAt',
    'socialWhatsApp', 'socialLinkedIn', 'socialInstagram', 'availableForWork',
    'idType', 'idLastFour', 'aadhaarMasked', 'aadhaarFrontFileId', 'aadhaarFrontUrl',
    'aadhaarBackFileId', 'aadhaarBackUrl', 'kycDocumentsJson', 'aadhaarHash', 'businessRegNote', 'verificationNote',
    'verificationStatus', 'accountStatus', 'isPublic', 'ratingAvg', 'ratingCount',
    'completedJobs', 'themeMode', 'accentTheme', 'layoutDensity', 'dpiScale',
    'textStyle', 'cardStyle', 'bottomNavStyle', 'headerStyle', 'sidebarStyle', 'reducedMotion', 'tactileFeedback',
    'defaultStartTab', 'defaultMapView', 'language',
    'pushEnabled', 'lastLoginAt', 'lastWorkAt', 'extraJson', 'createdAt', 'updatedAt',
  ],
  Sessions: ['tokenHash', 'uid', 'email', 'expiresAt', 'createdAt'],
  Jobs: [
    'id', 'employerId', 'employerName', 'shopName', 'employerVerified', 'title',
    'category', 'description', 'payAmount', 'payUnit', 'wageRangeJson', 'workersNeeded',
    'shiftTime', 'address', 'landmark', 'city', 'lat', 'lng', 'skillsJson',
    'requiredQualificationsJson', 'qualificationNote',
    'contactVisibility', 'employerContactPhone', 'workPhotosJson',
    'status', 'escrowStatus', 'assignedWorkerId', 'assignedWorkerName',
    'checkInPin', 'checkInToken', 'checkedInAt', 'payoutPin', 'payoutToken', 'payoutVerifiedAt', 'completedAt',
    'finalAdjustmentAmount', 'finalAdjustmentNote', 'finalTotalPaid', 'completedReceiptId',
    'disputeReason', 'isPublic', 'extraJson', 'createdAt', 'updatedAt',
  ],
  Applications: [
    'id', 'jobId', 'jobTitle', 'employerId', 'workerId', 'workerName',
    'workerVerified', 'workerPhone', 'note', 'eta', 'status', 'extraJson', 'createdAt', 'updatedAt',
  ],
  Transactions: [
    'id', 'fromUid', 'toUid', 'participantIdsJson', 'jobId', 'type', 'method',
    'amount', 'status', 'reference', 'label', 'createdAt', 'updatedAt',
  ],
  Reviews: [
    'id', 'jobId', 'jobTitle', 'reviewerId', 'reviewerName', 'targetUid',
    'targetName', 'rating', 'tagsJson', 'comment', 'isPublic', 'extraJson', 'createdAt',
  ],
  Notifications: [
    'id', 'recipientUid', 'senderUid', 'type', 'title', 'message',
    'read', 'pinned', 'saved', 'targetView', 'jobId', 'createdAt',
  ],
  Connections: [
    'id', 'followerUid', 'targetUid', 'targetName', 'targetRole', 'isPinned', 'createdAt',
  ],
  Drive_Files: [
    'id', 'ownerUid', 'category', 'name', 'mimeType', 'size',
    'webViewLink', 'thumbnailLink', 'createdTime', 'folderName', 'folderId',
  ],
  App_Config: [
    'key', 'label', 'value', 'category', 'scope', 'description',
    'isActive', 'updatedBy', 'updatedAt',
  ],
  Admins: [
    'id', 'uid', 'displayName', 'email', 'phone', 'designation',
    'city', 'address', 'notes', 'status', 'addedBy', 'createdAt', 'updatedAt',
  ],
  Developer_Apps: [
    'id', 'name', 'appUrl', 'iconUrl', 'description', 'platform',
    'category', 'version', 'ctaLabel', 'whatsappInquiry', 'featured',
    'isActive', 'sortOrder', 'extraJson', 'createdAt', 'updatedAt',
  ],
  Payment_Requests: [
    'id', 'uid', 'userName', 'userEmail', 'purpose', 'planId', 'planName', 'durationDays',
    'originalAmount', 'discountAmount', 'finalAmount', 'couponCodeUsed', 'referralCodeUsed', 'adminUpiId',
    'utrNumber', 'receiptImageUrl', 'status', 'adminNote', 'reviewedBy', 'reviewedAt', 'extraJson', 'createdAt',
  ],
  Referral_Commissions: [
    'id', 'referrerUid', 'referrerName', 'referrerUpiId', 'referredUid', 'referredName',
    'paymentRequestId', 'subscriptionPlanName', 'subscriptionAmount', 'referralLevel', 'recipientRole',
    'referralCodeUsed', 'commissionPercent', 'commissionAmount', 'counterpartPercent', 'counterpartAmount',
    'payoutStatus', 'payoutReference', 'createdAt', 'updatedAt',
  ],
  _Collection_Policies: [
    'collection', 'policy', 'description', 'updatedBy', 'updatedAt',
  ],
};

// ==================== HTTP ENTRY POINTS ====================

function doGet(e) {
  try {
    resetExecutionMemory_();
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'health';
    if (action === 'health') {
      var ws = ensureWorkspace_();
      var fMeta = getFolderFastMeta_(ws);
      return jsonOut_({
        ok: true,
        status: 'online',
        app: CONFIG.UNIVERSAL_ENGINE_NAME,
        engineVersion: CONFIG.UNIVERSAL_ENGINE_VERSION,
        zeroRedeployReady: true,
        capabilities: UNIVERSAL_CAPABILITIES,
        dataVersion: getDataVersion_(),
        spreadsheetId: ws.spreadsheet.getId(),
        spreadsheetUrl: ws.spreadsheet.getUrl(),
        folderId: fMeta.id,
        folderUrl: fMeta.url,
        envStatus: getEnvironmentDiagnostics_(ws.spreadsheet),
        serverTime: nowIso_(),
      });
    }
    return jsonOut_({ ok: false, error: 'Use POST for API actions (or GET ?action=health).' });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  try {
    resetExecutionMemory_();
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    if (!verifySharedSecretIfConfigured_(body)) {
      return jsonOut_({ ok: false, error: 'Unauthorized: invalid APPS_SCRIPT_SHARED_SECRET.' });
    }

    var action = String(body.action || '');
    var token = body.token ? String(body.token) : '';
    var firebaseIdToken = body.firebaseIdToken ? String(body.firebaseIdToken).trim() : '';
    EXEC_FIREBASE_AUTH_.idToken = firebaseIdToken;
    var payload = body.payload || {};
    var controllerToken = body.controllerToken
      ? String(body.controllerToken)
      : (payload && payload.controllerToken ? String(payload.controllerToken) : '');

    // Fast read-only actions (NO ScriptLock needed — served via CacheService & memoized reads)
    if (action === 'health') {
      var wsHealth = ensureWorkspace_();
      var fMetaHealth = getFolderFastMeta_(wsHealth);
      return jsonOut_({
        ok: true,
        status: 'online',
        app: CONFIG.UNIVERSAL_ENGINE_NAME,
        engineVersion: CONFIG.UNIVERSAL_ENGINE_VERSION,
        zeroRedeployReady: true,
        capabilities: UNIVERSAL_CAPABILITIES,
        dataVersion: getDataVersion_(),
        spreadsheetId: wsHealth.spreadsheet.getId(),
        spreadsheetUrl: wsHealth.spreadsheet.getUrl(),
        folderId: fMetaHealth.id,
        folderUrl: fMetaHealth.url,
        envStatus: getEnvironmentDiagnostics_(wsHealth.spreadsheet),
        serverTime: nowIso_(),
      });
    }
    if (action === 'get_env_status') {
      var wsEnv = ensureWorkspace_();
      var envAuthorized = verifyControllerToken_(controllerToken);
      if (!envAuthorized && (token || EXEC_FIREBASE_AUTH_.idToken)) {
        var envSess = verifySession_(wsEnv.spreadsheet, token);
        if (envSess && envSess.isAdmin) envAuthorized = true;
      }
      if (!envAuthorized) {
        return jsonOut_({ ok: false, error: 'Admin or App Controller authorization required.' });
      }
      return jsonOut_({ ok: true, envStatus: getEnvironmentDiagnostics_(wsEnv.spreadsheet) });
    }
    if (action === 'universal_capabilities') {
      return jsonOut_(handleUniversalCapabilities_(token));
    }
    if (action === 'auth_check') {
      return jsonOut_(handleAuthCheck_(token));
    }
    if (action === 'auth_verify_reset_identity') {
      return jsonOut_(handleAuthVerifyResetIdentity_(payload));
    }
    if (action === 'bootstrap') {
      return jsonOut_(handleBootstrap_(token, payload));
    }
    if (action === 'drive_list') {
      return jsonOut_(handleDriveList_(token));
    }
    if (action === 'drive_get') {
      return jsonOut_(handleDriveGet_(token, payload));
    }
    if (action === 'drive_folders_list') {
      return jsonOut_(handleDriveFoldersList_(token));
    }
    if (action === 'collection_list') {
      return jsonOut_(handleCollectionList_(token));
    }
    if (action === 'collection_fetch' || action === 'universal_query') {
      return jsonOut_(handleCollectionFetch_(token, payload));
    }
    if (action === 'universal_kv_get') {
      return jsonOut_(handleUniversalKvGet_(token, payload));
    }
    if (action === 'admin_config_list') {
      return jsonOut_(handleAdminConfigList_(token));
    }
    if (action === 'controller_admins_list') {
      return jsonOut_(handleControllerAdminsList_(token, controllerToken));
    }
    if (action === 'developer_apps_list') {
      return jsonOut_(handleDeveloperAppsList_(controllerToken));
    }
    if (action === 'get_storage_stats') {
      return jsonOut_(handleGetStorageStats_(token));
    }
    if (action === 'send_notification_email') {
      return jsonOut_(handleSendNotificationEmail_(token, payload));
    }

    // Mutating actions use short-held ScriptLock + retryable error code when busy
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(12000)) {
      return jsonOut_({
        ok: false,
        retryable: true,
        error: 'Server is handling high traffic. Auto-retrying your save...',
      });
    }

    try {
      var res;
      switch (action) {
        case 'auth_signup':
          res = handleSignUp_(payload);
          break;
        case 'auth_signin':
          res = handleSignIn_(payload);
          break;
        case 'auth_signout':
          res = handleSignOut_(token);
          break;
        case 'auth_ping':
          res = handleAuthPing_(token);
          break;
        case 'auth_reset_password':
          res = handleAuthResetPassword_(payload);
          break;
        case 'update_profile':
          res = handleUpdateProfile_(token, payload);
          break;
        case 'submit_verification':
          res = handleSubmitVerification_(token, payload);
          break;
        case 'save_kyc_documents':
          res = handleSaveKycDocuments_(token, payload);
          break;
        case 'update_aadhaar_kyc':
          res = handleUpdateAadhaarKyc_(token, payload);
          break;
        case 'delete_aadhaar_kyc':
          res = handleDeleteAadhaarKyc_(token, payload);
          break;
        case 'create_job':
          res = handleCreateJob_(token, payload);
          break;
        case 'update_job':
          res = handleUpdateJob_(token, payload);
          break;
        case 'delete_job':
          res = handleDeleteJob_(token, payload);
          break;
        case 'toggle_job_status':
          res = handleToggleJobStatus_(token, payload);
          break;
        case 'seed_sample_jobs':
          res = handleSeedSampleJobs_(token, payload);
          break;
        case 'apply_job':
          res = handleApplyJob_(token, payload);
          break;
        case 'withdraw_application':
          res = handleWithdrawApplication_(token, payload);
          break;
        case 'confirm_hire':
          res = handleConfirmHire_(token, payload);
          break;
        case 'verify_checkin':
          res = handleVerifyCheckIn_(token, payload);
          break;
        case 'verify_payout':
          res = handleVerifyPayout_(token, payload);
          break;
        case 'send_job_invite':
          res = handleSendJobInvite_(token, payload);
          break;
        case 'complete_job':
          res = handleCompleteJob_(token, payload);
          break;
        case 'raise_dispute':
          res = handleRaiseDispute_(token, payload);
          break;
        case 'wallet_transaction':
          res = handleWalletTransaction_(token, payload);
          break;
        case 'submit_review':
          res = handleSubmitReview_(token, payload);
          break;
        case 'toggle_connection':
          res = handleToggleConnection_(token, payload);
          break;
        case 'toggle_pin_worker':
          res = handleTogglePinWorker_(token, payload);
          break;
        case 'mark_notification_read':
          res = handleMarkNotificationRead_(token, payload);
          break;
        case 'mark_all_notifications_read':
          res = handleMarkAllNotificationsRead_(token);
          break;
        case 'update_notification_flags':
          res = handleUpdateNotificationFlags_(token, payload);
          break;
        case 'drive_upload':
          res = handleDriveUpload_(token, payload);
          break;
        case 'drive_update':
          res = handleDriveUpdate_(token, payload);
          break;
        case 'drive_delete':
          res = handleDriveDelete_(token, payload);
          break;
        case 'admin_bulk_sync_users':
          res = handleAdminBulkSyncUsers_(token, payload);
          break;
        case 'ensure_drive_folder':
          res = handleEnsureDriveFolder_(token, payload);
          break;
        case 'save_user_backup':
          res = handleSaveUserBackup_(token);
          break;
        case 'setup_cleanup_trigger':
          res = handleSetupCleanupTrigger_(token);
          break;
        case 'cleanup_expired_job_photos':
          res = handleCleanupExpiredJobPhotos_(token);
          break;
        case 'ensure_collection':
          res = handleEnsureCollection_(token, payload);
          break;
        case 'universal_set_policy':
          res = handleUniversalSetPolicy_(token, payload);
          break;
        case 'collection_create':
          res = handleCollectionCreate_(token, payload);
          break;
        case 'universal_upsert':
          res = handleUniversalUpsert_(token, payload);
          break;
        case 'collection_update':
          res = handleCollectionUpdate_(token, payload);
          break;
        case 'collection_delete':
          res = handleCollectionDelete_(token, payload);
          break;
        case 'core_record_patch':
          res = handleCoreRecordPatch_(token, payload);
          break;
        case 'universal_batch':
          res = handleUniversalBatch_(token, payload);
          break;
        case 'universal_kv_set':
          res = handleUniversalKvSet_(token, payload);
          break;
        case 'universal_kv_delete':
          res = handleUniversalKvDelete_(token, payload);
          break;
        case 'universal_notify':
          res = handleUniversalNotify_(token, payload);
          break;
        case 'admin_verify':
          res = handleAdminVerify_(token, payload);
          break;
        case 'admin_suspend':
          res = handleAdminSuspend_(token, payload);
          break;
        case 'admin_moderate_job':
          res = handleAdminModerateJob_(token, payload);
          break;
        case 'admin_resolve_dispute':
          res = handleAdminResolveDispute_(token, payload);
          break;
        case 'admin_config_save':
          res = handleAdminConfigSave_(token, payload);
          break;
        case 'admin_config_delete':
          res = handleAdminConfigDelete_(token, payload);
          break;
        case 'controller_verify_pin':
          res = handleControllerVerifyPin_(payload);
          break;
        case 'controller_change_pin':
          res = handleControllerChangePin_(controllerToken, payload);
          break;
        case 'controller_sync_firebase_env':
          res = handleControllerSyncFirebaseEnv_(token, controllerToken, payload);
          break;
        case 'controller_admin_register':
          res = handleControllerAdminRegister_(token, controllerToken, payload);
          break;
        case 'controller_admin_update_status':
          res = handleControllerAdminUpdateStatus_(token, controllerToken, payload);
          break;
        case 'controller_app_save':
          res = handleControllerAppSave_(controllerToken, payload);
          break;
        case 'controller_app_delete':
          res = handleControllerAppDelete_(controllerToken, payload);
          break;
        case 'controller_app_upload_icon':
          res = handleControllerAppUploadIcon_(controllerToken, payload);
          break;
        case 'save_commerce_config':
          res = handleSaveCommerceConfig_(token, controllerToken, payload);
          break;
        case 'submit_payment_request':
          res = handleSubmitPaymentRequest_(token, payload);
          break;
        case 'review_payment_request':
          res = handleReviewPaymentRequest_(token, payload);
          break;
        case 'mark_commission_paid':
          res = handleMarkCommissionPaid_(token, payload);
          break;
        case 'delete_payment_request':
          res = handleDeletePaymentRequest_(token, payload);
          break;
        case 'delete_referral_commission':
          res = handleDeleteReferralCommission_(token, payload);
          break;
        case 'admin_delete_kyc':
          res = handleAdminDeleteKyc_(token, payload);
          break;
        case 'admin_review_qualification':
          res = handleAdminReviewQualification_(token, payload);
          break;
        case 'admin_wallet_adjust':
          res = handleAdminWalletAdjust_(token, payload);
          break;
        case 'admin_update_membership':
          res = handleAdminUpdateMembership_(token, payload);
          break;
        case 'admin_delete_user':
          res = handleAdminDeleteUser_(token, payload);
          break;
        case 'admin_migrate_roles':
          res = handleAdminMigrateRoles_(token);
          break;
        case 'admin_storage_breakdown':
          res = handleAdminStorageBreakdown_(token);
          break;
        case 'admin_cleanup_inactive_users':
          res = handleAdminCleanupInactiveUsers_(token, payload);
          break;
        case 'admin_hyper_reset':
          res = handleAdminHyperReset_(token, payload);
          break;
        default:
          return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
      }

      if (res && res.ok && !res.skipFlush) {
        SpreadsheetApp.flush();
        res.dataVersion = bumpDataVersion_();
      }
      return jsonOut_(res);
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    var errMsg = String(err && err.message ? err.message : err);
    var errCode = EXEC_FIREBASE_AUTH_.code || (err && err.code ? String(err.code) : '');
    var isExpired = errCode === 'SESSION_EXPIRED';
    var isRetryable = errCode === 'TOKEN_VERIFY_RETRYABLE';
    var outErr = { ok: false, error: errMsg };
    if (errCode) outErr.code = errCode;
    if (isExpired) outErr.sessionExpired = true;
    if (isRetryable) outErr.retryable = true;
    return jsonOut_(outErr);
  }
}

// ==================== WORKSPACE (SHEET + DRIVE) SETUP ====================

function resolveDriveFolderFast_() {
  var props = PropertiesService.getScriptProperties();
  var folderName = getDriveFolderName_();
  var savedFolderId = props.getProperty('ROZGARMAP_FOLDER_ID');
  var folder = null;
  if (savedFolderId) {
    try {
      folder = DriveApp.getFolderById(savedFolderId);
      if (folder.isTrashed()) folder = null;
    } catch (e) {
      folder = null;
    }
  }
  if (!folder) {
    var folders = DriveApp.getFoldersByName(folderName);
    while (folders.hasNext()) {
      var f = folders.next();
      if (!f.isTrashed()) {
        folder = f;
        break;
      }
    }
  }
  if (!folder) {
    folder = DriveApp.createFolder(folderName);
  }
  props.setProperty('ROZGARMAP_FOLDER_ID', folder.getId());
  return folder;
}

function getFolderFastMeta_(ws) {
  var props = PropertiesService.getScriptProperties();
  var savedId = String(props.getProperty('ROZGARMAP_FOLDER_ID') || '').trim();
  if (savedId) {
    return {
      id: savedId,
      url: 'https://drive.google.com/drive/folders/' + savedId,
    };
  }
  var resolved = ws && ws.folder ? ws.folder : resolveDriveFolderFast_();
  return {
    id: resolved.getId(),
    url: resolved.getUrl(),
  };
}

function ensureWorkspace_(needDrive) {
  if (EXEC_WS_CACHE_) {
    if (needDrive) {
      void EXEC_WS_CACHE_.folder;
    }
    return EXEC_WS_CACHE_;
  }

  var props = PropertiesService.getScriptProperties();
  var ssName = getSpreadsheetName_();

  // 1. Spreadsheet: use active bound sheet if available, else saved ID, else find/create
  var spreadsheet = null;
  try {
    spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  } catch (e) {
    spreadsheet = null;
  }

  if (!spreadsheet) {
    var savedSheetId = getScriptEnv_('ROZGARMAP_SPREADSHEET_ID', '') || props.getProperty('ROZGARMAP_SPREADSHEET_ID');
    if (savedSheetId) {
      try {
        spreadsheet = SpreadsheetApp.openById(savedSheetId);
      } catch (e) {
        spreadsheet = null;
      }
    }
  }

  if (!spreadsheet) {
    var files = DriveApp.getFilesByName(ssName);
    while (files.hasNext()) {
      var candidate = files.next();
      if (!candidate.isTrashed() && candidate.getMimeType() === MimeType.GOOGLE_SHEETS) {
        spreadsheet = SpreadsheetApp.openById(candidate.getId());
        break;
      }
    }
  }

  if (!spreadsheet) {
    spreadsheet = SpreadsheetApp.create(ssName);
  }
  if (props.getProperty('ROZGARMAP_SPREADSHEET_ID') !== spreadsheet.getId()) {
    props.setProperty('ROZGARMAP_SPREADSHEET_ID', spreadsheet.getId());
  }

  // Schema verification cached in ScriptCache for 6 hours to keep warm requests ultra-fast
  var cache = CacheService.getScriptCache();
  var schemaCacheKey = 'RM_SCHEMA_OK_V' + CONFIG.UNIVERSAL_ENGINE_VERSION;
  if (cache.get(schemaCacheKey) !== '1') {
    var tabNames = Object.keys(SHEET_SCHEMAS);
    for (var i = 0; i < tabNames.length; i++) {
      var name = tabNames[i];
      var sheet = spreadsheet.getSheetByName(name);
      if (!sheet) {
        sheet = spreadsheet.insertSheet(name);
      }
      var headers = SHEET_SCHEMAS[name];
      if (sheet.getLastRow() === 0) {
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        sheet.setFrozenRows(1);
      } else {
        var currentCols = sheet.getLastColumn();
        var existingHeaders = sheet.getRange(1, 1, 1, Math.max(1, currentCols)).getValues()[0];
        var missingHeaders = [];
        for (var h = 0; h < headers.length; h++) {
          if (existingHeaders.indexOf(headers[h]) < 0) {
            missingHeaders.push(headers[h]);
          }
        }
        if (missingHeaders.length > 0) {
          sheet.getRange(1, currentCols + 1, 1, missingHeaders.length).setValues([missingHeaders]);
          delete SHEET_HEADER_CACHE_[spreadsheet.getId() + ':' + name];
        }
      }
    }
    try {
      cache.put(schemaCacheKey, '1', 21600);
    } catch (eSc) {}
  }

  if (props.getProperty('RM_TWO_ROLES_MIGRATED_V1') !== '1') {
    try {
      migrateUsersSheetRolesToTwoRoles_(spreadsheet);
      props.setProperty('RM_TWO_ROLES_MIGRATED_V1', '1');
    } catch (migErr) {
      // Non-fatal: will retry on next run or manual Admin migration
    }
  }

  // Lazy Drive folder resolution so Sheet-only actions avoid slow DriveApp RPCs
  var cachedFolderInstance = null;
  var wsObj = { spreadsheet: spreadsheet };
  Object.defineProperty(wsObj, 'folder', {
    enumerable: true,
    get: function () {
      if (!cachedFolderInstance) {
        cachedFolderInstance = resolveDriveFolderFast_();
      }
      return cachedFolderInstance;
    },
  });
  if (needDrive) {
    void wsObj.folder;
  }

  EXEC_WS_CACHE_ = wsObj;
  return wsObj;
}

function migrateUsersSheetRolesToTwoRoles_(spreadsheet) {
  var ss = spreadsheet || ensureWorkspace_().spreadsheet;
  var users = readRecords_(ss, 'Users');
  var adminSet = getActiveAdminEmailSet_(ss);
  var now = nowIso_();
  var updatedCount = 0;
  var details = [];
  for (var i = 0; i < users.length; i++) {
    var row = users[i];
    if (!row || !row.uid) continue;
    var email = normalizeEmail_(row.email);
    var isAdm = isPrimeAdminEmail_(email) || Boolean(email && adminSet[email]);
    var expectedRole = isAdm ? 'admin' : 'user';
    var currentRole = String(row.role || '').trim();
    if (currentRole !== expectedRole) {
      updateRowByField_(ss, 'Users', 'uid', String(row.uid), {
        role: expectedRole,
        updatedAt: now,
      });
      updatedCount++;
      details.push({
        uid: String(row.uid),
        email: email,
        previousRole: currentRole,
        nextRole: expectedRole,
      });
    }
  }
  if (updatedCount > 0) {
    bumpDataVersion_();
  }
  return {
    ok: true,
    totalScanned: users.length,
    updatedCount: updatedCount,
    updates: details,
  };
}

function handleAdminMigrateRoles_(token) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) {
    return { ok: false, error: 'Admin authorization required.' };
  }
  var res = migrateUsersSheetRolesToTwoRoles_(ws.spreadsheet);
  try {
    PropertiesService.getScriptProperties().setProperty('RM_TWO_ROLES_MIGRATED_V1', '1');
  } catch (e) {}
  return res;
}

// ==================== HIGH-CONCURRENCY CACHE & VERSION ENGINE ====================

function getDataVersion_() {
  var cache = CacheService.getScriptCache();
  var v = cache.get('RM_DATA_VERSION');
  if (v) return v;
  var props = PropertiesService.getScriptProperties();
  v = props.getProperty('RM_DATA_VERSION') || '1';
  cache.put('RM_DATA_VERSION', v, 21600);
  return v;
}

function bumpDataVersion_() {
  var next = String(Date.now());
  PropertiesService.getScriptProperties().setProperty('RM_DATA_VERSION', next);
  var cache = CacheService.getScriptCache();
  cache.put('RM_DATA_VERSION', next, 21600);
  clearChunkedCache_('RM_PUBLIC_SNAP');
  cache.remove('RM_COLLECTIONS_META');
  cache.remove('RM_PUBLIC_CFG');
  cache.remove('RM_DEV_APPS');
  cache.remove('RM_ADMIN_EMAILS');
  return next;
}

function setChunkedCache_(baseKey, obj, ttlSeconds) {
  try {
    var cache = CacheService.getScriptCache();
    var json = JSON.stringify(obj);
    var size = CONFIG.CACHE_CHUNK_SIZE;
    var count = Math.ceil(json.length / size);
    if (count > 12) return; // Guard against massive snapshots
    var map = {};
    map[baseKey + '_N'] = String(count);
    for (var i = 0; i < count; i++) {
      map[baseKey + '_' + i] = json.slice(i * size, (i + 1) * size);
    }
    cache.putAll(map, ttlSeconds || getCacheTtlSeconds_());
  } catch (e) {
    // Cache write is best-effort
  }
}

function getChunkedCache_(baseKey) {
  try {
    var cache = CacheService.getScriptCache();
    var countStr = cache.get(baseKey + '_N');
    if (!countStr) return null;
    var count = Number(countStr);
    if (!count || count < 1 || count > 12) return null;
    var keys = [];
    for (var i = 0; i < count; i++) keys.push(baseKey + '_' + i);
    var chunks = cache.getAll(keys);
    var combined = '';
    for (var j = 0; j < count; j++) {
      var part = chunks[keys[j]];
      if (part === undefined || part === null) return null;
      combined += part;
    }
    return JSON.parse(combined);
  } catch (e) {
    return null;
  }
}

function clearChunkedCache_(baseKey) {
  try {
    var cache = CacheService.getScriptCache();
    var keys = [baseKey + '_N'];
    for (var i = 0; i < 12; i++) keys.push(baseKey + '_' + i);
    cache.removeAll(keys);
  } catch (e) {
    // Ignore
  }
}

function ensureDriveSubfolder_(rootFolder, rawName) {
  var safeName = sanitizeFolderName_(rawName || 'General');
  var propKey = 'RM_SUBFOLDER_' + safeName;
  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty(propKey);
  if (savedId) {
    try {
      var existing = DriveApp.getFolderById(savedId);
      if (!existing.isTrashed()) return existing;
    } catch (e) {
      // Recreate below
    }
  }
  var iter = rootFolder.getFoldersByName(safeName);
  while (iter.hasNext()) {
    var cand = iter.next();
    if (!cand.isTrashed()) {
      props.setProperty(propKey, cand.getId());
      return cand;
    }
  }
  var created = rootFolder.createFolder(safeName);
  props.setProperty(propKey, created.getId());
  return created;
}

// ==================== AUTH & SIGN-IN CHECKING ====================

function handleSignUp_(payload) {
  var email = normalizeEmail_(payload.email);
  var password = String(payload.password || '');
  var displayName = clip_(payload.displayName || '', 80);
  // Two-role security policy: registration ALWAYS assigns the standard 'user' role.
  var role = 'user';
  var phoneRaw = clip_(payload.phone || '', 24);
  var phoneDigits = phoneRaw.replace(/\D+/g, '');
  if (phoneDigits.length === 12 && phoneDigits.indexOf('91') === 0) phoneDigits = phoneDigits.slice(2);
  if (phoneDigits.length === 11 && phoneDigits.indexOf('0') === 0) phoneDigits = phoneDigits.slice(1);
  if (!/^[6-9]\d{9}$/.test(phoneDigits)) {
    return { ok: false, error: 'Please enter a valid 10-digit Indian mobile number starting with 6-9.' };
  }
  var phone = '+91 ' + phoneDigits.slice(0, 5) + ' ' + phoneDigits.slice(5);
  var city = clip_(payload.city || getDefaultCity_(), 80);

  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,12}$/.test(email)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (password.length < 6 || password.length > 128) {
    return { ok: false, error: 'Password must be between 6 and 128 characters.' };
  }
  if (displayName.length < 2) {
    return { ok: false, error: 'Please enter your full name (at least 2 characters).' };
  }

  var ws = ensureWorkspace_();
  var users = readRecords_(ws.spreadsheet, 'Users');
  for (var i = 0; i < users.length; i++) {
    if (normalizeEmail_(users[i].email) === email) {
      return { ok: false, error: 'An account with this email already exists. Please sign in instead.' };
    }
  }

  var uid = generateId_('usr');
  var salt = Utilities.getUuid();
  var passwordHash = hashPassword_(password, salt);
  var now = nowIso_();

  var rawAvatar = String(payload.avatarUrl || '').trim();
  var safeAvatar = (rawAvatar.length <= 48000 && (rawAvatar.indexOf('data:image/') === 0 || /^https?:\/\//i.test(rawAvatar)))
    ? rawAvatar
    : '';

  var referredByCode = clip_(payload.referredByCode || '', 32).toUpperCase();
  var referredByUid = '';
  if (referredByCode) {
    for (var ri = 0; ri < users.length; ri++) {
      if (String(users[ri].referralCode || '').trim().toUpperCase() === referredByCode) {
        referredByUid = String(users[ri].uid);
        break;
      }
    }
  }
  var cleanLetters = displayName.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'USER';
  var referralCode = 'RM-' + cleanLetters + sha256Hex_(uid + ':' + email).slice(0, 4).toUpperCase();
  var allowedIdentities = ['worker', 'employee', 'shop_owner', 'contractor', 'freelancer'];
  var rawIdentity = String(payload.networkIdentity || 'worker').trim();
  var networkIdentity = allowedIdentities.indexOf(rawIdentity) >= 0 ? rawIdentity : 'worker';
  var fullAddress = clip_(payload.fullAddress || '', 240);
  var businessName = clip_(payload.businessName || '', 120);
  var cleanSkills = [];
  if (Array.isArray(payload.skills)) {
    for (var sk = 0; sk < payload.skills.length && cleanSkills.length < 12; sk++) {
      var sItem = clip_(payload.skills[sk] || '', 40);
      if (sItem) cleanSkills.push(sItem);
    }
  }

  var record = {
    uid: uid,
    email: email,
    passwordHash: passwordHash,
    passwordSalt: salt,
    role: role,
    networkIdentity: networkIdentity,
    displayName: displayName,
    publicDisplayName: displayName,
    businessName: businessName,
    phone: phone,
    city: city,
    fullAddress: fullAddress,
    upiId: '',
    referredByCode: referredByCode,
    referredByUid: referredByUid,
    referralCode: referralCode,
    skillsJson: JSON.stringify(cleanSkills),
    bio: '',
    avatarUrl: safeAvatar,
    coverTheme: 'saffron',
    websiteUrl: '',
    instagramHandle: '',
    instagramUrl: '',
    profilePhotosJson: '[]',
    qualificationsJson: '[]',
    subscriptionPlanId: '',
    subscriptionPlanName: '',
    subscriptionStatus: 'none',
    subscriptionStartsAt: '',
    subscriptionExpiresAt: '',
    socialWhatsApp: '',
    socialLinkedIn: '',
    socialInstagram: '',
    availableForWork: true,
    idType: 'none',
    idLastFour: '',
    aadhaarMasked: '',
    aadhaarFrontFileId: '',
    aadhaarFrontUrl: '',
    aadhaarBackFileId: '',
    aadhaarBackUrl: '',
    kycDocumentsJson: '[]',
    aadhaarHash: '',
    businessRegNote: '',
    verificationNote: '',
    verificationStatus: 'unverified',
    accountStatus: 'active',
    isPublic: true,
    ratingAvg: 0,
    ratingCount: 0,
    completedJobs: 0,
    themeMode: 'light',
    accentTheme: 'royal',
    layoutDensity: 'comfortable',
    dpiScale: '450',
    textStyle: 'modern',
    cardStyle: 'glass3d',
    bottomNavStyle: 'dock_glass',
    headerStyle: 'glass_3d',
    sidebarStyle: 'glass_rail',
    reducedMotion: false,
    tactileFeedback: true,
    defaultStartTab: 'explore',
    defaultMapView: 'split',
    language: 'en',
    pushEnabled: false,
    lastLoginAt: now,
    lastWorkAt: '',
    createdAt: now,
    updatedAt: now,
  };

  appendRecord_(ws.spreadsheet, 'Users', record);

  if (safeAvatar.indexOf('data:image/') === 0) {
    try {
      var commaIdx = safeAvatar.indexOf(',');
      if (commaIdx > 0) {
        var metaPart = safeAvatar.slice(5, commaIdx).split(';')[0] || 'image/jpeg';
        var b64Part = safeAvatar.slice(commaIdx + 1);
        var avatarBytes = Utilities.base64Decode(b64Part);
        if (avatarBytes && avatarBytes.length > 0 && avatarBytes.length <= CONFIG.MAX_UPLOAD_BYTES) {
          var profileFolder = ensureDriveSubfolder_(ws.folder, DRIVE_CATEGORY_FOLDERS.profile_photo || 'Profile_Photos');
          var avatarBlob = Utilities.newBlob(avatarBytes, metaPart, 'avatar_' + uid + '.jpg');
          var createdAvatar = profileFolder.createFile(avatarBlob);
          try {
            createdAvatar.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          } catch (eShare) {
            // Keep file privately inside folder if domain disallows link sharing
          }
          var avatarFileId = createdAvatar.getId();
          appendRecord_(ws.spreadsheet, 'Drive_Files', {
            id: avatarFileId,
            ownerUid: uid,
            category: 'profile_photo',
            name: createdAvatar.getName(),
            mimeType: metaPart,
            size: String(avatarBytes.length),
            webViewLink: createdAvatar.getUrl(),
            thumbnailLink: 'https://lh3.googleusercontent.com/d/' + avatarFileId + '=w800',
            createdTime: now,
            folderName: profileFolder.getName(),
            folderId: profileFolder.getId(),
          });
        }
      }
    } catch (eBackup) {
      // Non-fatal: inline Sheet avatarUrl already preserves 3:4 DP
    }
  }

  var sessionToken = createSession_(ws.spreadsheet, uid, email);

  var signUpAuth = toAuthUser_(record, ws.spreadsheet);
  return {
    ok: true,
    token: sessionToken,
    user: signUpAuth,
    publicProfile: toPublicProfile_(record),
    privateUser: toPrivateUser_(record, Boolean(signUpAuth && signUpAuth.isAdmin)),
  };
}

function verifyPrimeAdminDefaultPassword_(email, password) {
  var adminEmail = getPrimeAdminEmail_();
  if (!adminEmail || normalizeEmail_(email) !== adminEmail || !password) return false;
  var propPassword = getScriptEnv_('PRIME_ADMIN_PASSWORD', '');
  if (!propPassword) return false;
  return timingSafeEqual_(sha256Hex_(password), sha256Hex_(propPassword));
}

function handleSignIn_(payload) {
  var email = normalizeEmail_(payload.email);
  var password = String(payload.password || '');

  if (!email || !password) {
    return { ok: false, error: 'Please enter both email and password.' };
  }

  var ws = ensureWorkspace_();
  var users = readRecords_(ws.spreadsheet, 'Users');
  var found = null;
  for (var i = 0; i < users.length; i++) {
    if (normalizeEmail_(users[i].email) === email) {
      found = users[i];
      break;
    }
  }

  if (!found && verifyPrimeAdminDefaultPassword_(email, password)) {
    var primeRecord = ensurePrimeAdminSheetRow_(ws.spreadsheet, password);
    found = primeRecord;
  }

  var primeEmail = getPrimeAdminEmail_();
  if (found && primeEmail && normalizeEmail_(found.email) === primeEmail) {
    // Ensure Prime Super Admin never retains a legacy referral code in the Sheet
    if (String(found.referralCode || '').trim()) {
      updateRowByField_(ws.spreadsheet, 'Users', 'uid', String(found.uid), {
        referralCode: '',
        verificationStatus: 'verified',
        updatedAt: nowIso_(),
      });
      found.referralCode = '';
    }
  }

  if (!found) {
    return { ok: false, error: 'Invalid email or password.' };
  }

  var computed = hashPassword_(password, String(found.passwordSalt || ''));
  if (!timingSafeEqual_(computed, String(found.passwordHash || ''))) {
    if (verifyPrimeAdminDefaultPassword_(email, password)) {
      var refreshedSalt = Utilities.getUuid().replace(/-/g, '');
      var refreshedHash = hashPassword_(password, refreshedSalt);
      updateRowByField_(ws.spreadsheet, 'Users', 'uid', String(found.uid), {
        passwordSalt: refreshedSalt,
        passwordHash: refreshedHash,
        accountStatus: 'active',
        updatedAt: nowIso_(),
      });
      found.passwordSalt = refreshedSalt;
      found.passwordHash = refreshedHash;
      found.accountStatus = 'active';
    } else {
      return { ok: false, error: 'Invalid email or password.' };
    }
  }

  if (String(found.accountStatus) === 'suspended') {
    return { ok: false, error: 'This account is currently suspended. Contact platform admin.' };
  }

  var loginNow = nowIso_();
  updateRowByField_(ws.spreadsheet, 'Users', 'uid', String(found.uid), {
    lastLoginAt: loginNow,
    updatedAt: loginNow,
  });
  found.lastLoginAt = loginNow;
  found.updatedAt = loginNow;

  var sessionToken = createSession_(ws.spreadsheet, String(found.uid), email);
  var signInAuth = toAuthUser_(found, ws.spreadsheet);
  var signInAdminsMap = getActiveAdminEmailSet_(ws.spreadsheet);
  return {
    ok: true,
    token: sessionToken,
    user: signInAuth,
    publicProfile: toPublicProfile_(found, '', signInAdminsMap),
    privateUser: toPrivateUser_(found, Boolean(signInAuth && signInAuth.isAdmin), signInAdminsMap),
  };
}

function handleAuthCheck_(token) {
  if (!token && !EXEC_FIREBASE_AUTH_.idToken) {
    return { ok: false, valid: false, error: 'No session token provided.' };
  }
  var ws = ensureWorkspace_();
  var session = verifySession_(ws.spreadsheet, token);
  if (!session) {
    return { ok: false, valid: false, error: EXEC_FIREBASE_AUTH_.error || 'Session invalid or expired. Please sign in again.' };
  }
  var userRec = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  if (!userRec || String(userRec.accountStatus) === 'suspended') {
    return { ok: false, valid: false, error: 'Account unavailable.' };
  }
  var checkAuth = toAuthUser_(userRec, ws.spreadsheet);
  var checkAdminsMap = getActiveAdminEmailSet_(ws.spreadsheet);
  return {
    ok: true,
    valid: true,
    user: checkAuth,
    publicProfile: toPublicProfile_(userRec, '', checkAdminsMap),
    privateUser: toPrivateUser_(userRec, Boolean(checkAuth && checkAuth.isAdmin), checkAdminsMap),
  };
}

function handleSignOut_(token) {
  if (!token) return { ok: true };
  var ws = ensureWorkspace_();
  var tokenHash = sha256Hex_(token);
  CacheService.getScriptCache().remove('RM_SESS_' + tokenHash);
  deleteRowByField_(ws.spreadsheet, 'Sessions', 'tokenHash', tokenHash);
  return { ok: true };
}

function handleAuthPing_(token) {
  if (!token && !EXEC_FIREBASE_AUTH_.idToken) return { ok: false, error: 'No active session.' };
  var ws = ensureWorkspace_();
  var session = verifySession_(ws.spreadsheet, token);
  if (!session) return { ok: false, error: EXEC_FIREBASE_AUTH_.error || 'Session expired.' };
  var existing = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  if (!existing) return { ok: false, error: 'User not found.' };
  var prevMs = Date.parse(String(existing.lastLoginAt || ''));
  if (!isNaN(prevMs) && Date.now() - prevMs < 10 * 60 * 1000) {
    return { ok: true, skipped: true, skipFlush: true, lastLoginAt: String(existing.lastLoginAt) };
  }
  var now = nowIso_();
  updateRowByField_(ws.spreadsheet, 'Users', 'uid', session.uid, {
    lastLoginAt: now,
  });
  return { ok: true, skipped: false, lastLoginAt: now };
}

function normalizePhone10_(raw) {
  var digits = String(raw || '').replace(/\D/g, '');
  if (digits.length > 10) digits = digits.slice(-10);
  return digits;
}

function handleAuthVerifyResetIdentity_(payload) {
  var fullName = String((payload && payload.fullName) || '').trim().toLowerCase().replace(/\s+/g, ' ');
  var phone10 = normalizePhone10_(payload && payload.phone);
  var email = normalizeEmail_(payload && payload.email);
  var aadhaarDigits = String((payload && payload.aadhaarNumber) || '').replace(/\D/g, '');

  if (fullName.length < 2 || phone10.length !== 10 || !email || aadhaarDigits.length !== 12) {
    return { ok: false, error: 'Enter Full Name, 10-digit Mobile Number, Email ID, and 12-digit Aadhaar Number.' };
  }

  var ws = ensureWorkspace_();
  var users = readRecords_(ws.spreadsheet, 'Users');
  var found = null;
  for (var i = 0; i < users.length; i++) {
    if (normalizeEmail_(users[i].email) === email) {
      found = users[i];
      break;
    }
  }
  var supportHint = getAdminWhatsAppHelp_();
  var supportSuffix = supportHint ? (' (' + supportHint + ')') : '';
  if (!found) {
    return { ok: false, error: 'No matching account was found. Verify your details or contact Platform Admin' + supportSuffix + '.' };
  }

  var kycDocs = safeJson_(found.kycDocumentsJson, []);
  var aadhaarDoc = null;
  if (Array.isArray(kycDocs)) {
    for (var d = 0; d < kycDocs.length; d++) {
      if (kycDocs[d] && String(kycDocs[d].docType) === 'aadhaar') {
        aadhaarDoc = kycDocs[d];
        break;
      }
    }
  }
  var hasAadhaarKyc = String(found.idType || '') === 'aadhaar' || Boolean(aadhaarDoc);
  if (!hasAadhaarKyc) {
    return {
      ok: false,
      noAadhaarKyc: true,
      error: 'Aadhaar KYC is not linked on this account yet, so automatic password reset is unavailable. Contact Admin support' + supportSuffix + ' for manual reset.',
    };
  }

  var storedName1 = String(found.displayName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  var storedName2 = String(found.publicDisplayName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  var nameMatches = (storedName1 && storedName1 === fullName) || (storedName2 && storedName2 === fullName);

  var storedPhone10 = normalizePhone10_(found.phone);
  var storedWa10 = normalizePhone10_(found.socialWhatsApp);
  var phoneMatches = (storedPhone10 && storedPhone10 === phone10) || (storedWa10 && storedWa10 === phone10);

  var storedAadhaarHash = String(found.aadhaarHash || '').trim().toLowerCase();
  var expectedAadhaarHash = sha256Hex_(String(found.uid) + ':' + aadhaarDigits + ':rm_aadhaar_v1');
  var storedLast4 = String((aadhaarDoc && aadhaarDoc.idLastFour) || found.idLastFour || '').replace(/\D/g, '').slice(-4);
  var aadhaarMatches = storedAadhaarHash
    ? timingSafeEqual_(expectedAadhaarHash, storedAadhaarHash)
    : (storedLast4.length === 4 && aadhaarDigits.slice(-4) === storedLast4);

  if (!nameMatches || !phoneMatches || !aadhaarMatches) {
    return {
      ok: false,
      error: 'Entered Name, Mobile Number, Email, or Aadhaar Number did not match your verified profile records.',
    };
  }

  var resetToken = 'rst_' + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  CacheService.getScriptCache().put(
    'RM_RST_' + sha256Hex_(resetToken),
    JSON.stringify({ uid: String(found.uid), email: normalizeEmail_(found.email), expiresAt: expiresAt }),
    900
  );
  return {
    ok: true,
    skipFlush: true,
    resetToken: resetToken,
    displayName: String(found.displayName || 'Member'),
    expiresAt: expiresAt,
  };
}

function handleAuthResetPassword_(payload) {
  var resetToken = String((payload && payload.resetToken) || '').trim();
  var newPassword = String((payload && payload.newPassword) || '');
  if (!resetToken) {
    return { ok: false, error: 'Verification token is missing or expired. Re-verify your details.' };
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return { ok: false, error: 'New password must be between 6 and 128 characters.' };
  }

  var cache = CacheService.getScriptCache();
  var cacheKey = 'RM_RST_' + sha256Hex_(resetToken);
  var raw = cache.get(cacheKey);
  cache.remove(cacheKey);
  if (!raw) {
    return { ok: false, error: 'Reset session expired. Please verify your details again.' };
  }
  var rec = safeJson_(raw, null);
  if (!rec || !rec.uid || Date.parse(String(rec.expiresAt || '')) <= Date.now()) {
    return { ok: false, error: 'Reset session expired. Please verify your details again.' };
  }

  var ws = ensureWorkspace_();
  var userRec = findRecordByField_(ws.spreadsheet, 'Users', 'uid', String(rec.uid));
  if (!userRec) {
    return { ok: false, error: 'User account not found.' };
  }

  var newSalt = Utilities.getUuid();
  var newHash = hashPassword_(newPassword, newSalt);
  var now = nowIso_();
  updateRowByField_(ws.spreadsheet, 'Users', 'uid', String(rec.uid), {
    passwordSalt: newSalt,
    passwordHash: newHash,
    updatedAt: now,
  });

  // Revoke previous active sessions for security
  var sessions = readRecords_(ws.spreadsheet, 'Sessions');
  for (var i = sessions.length - 1; i >= 0; i--) {
    if (String(sessions[i].uid) === String(rec.uid)) {
      cache.remove('RM_SESS_' + String(sessions[i].tokenHash));
      deleteRowByField_(ws.spreadsheet, 'Sessions', 'tokenHash', String(sessions[i].tokenHash));
    }
  }

  return { ok: true };
}

function createSession_(spreadsheet, uid, email) {
  var rawToken = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var tokenHash = sha256Hex_(rawToken);
  var now = new Date();
  var expires = new Date(now.getTime() + getSessionTtlDays_() * 24 * 60 * 60 * 1000);
  appendRecord_(spreadsheet, 'Sessions', {
    tokenHash: tokenHash,
    uid: uid,
    email: email,
    expiresAt: expires.toISOString(),
    createdAt: now.toISOString(),
  });
  try {
    CacheService.getScriptCache().put(
      'RM_SESS_' + tokenHash,
      JSON.stringify({
        uid: String(uid),
        email: normalizeEmail_(email),
        isAdmin: isAdminEmail_(email, spreadsheet),
        expiresAt: expires.toISOString(),
      }),
      CONFIG.SESSION_CACHE_SECONDS
    );
  } catch (e) {
    // Ignore cache failure
  }
  return rawToken;
}

function decodeJwtPayload_(jwt) {
  try {
    var parts = String(jwt || '').split('.');
    if (parts.length !== 3) return null;
    var b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var decoded = Utilities.newBlob(Utilities.base64Decode(b64)).getDataAsString('UTF-8');
    return JSON.parse(decoded);
  } catch (e) {
    return null;
  }
}

function ensureFirebaseGoogleUserRow_(spreadsheet, fbUser) {
  var email = normalizeEmail_(fbUser.email);
  var fbUid = String(fbUser.localId || '').trim();
  if (!email || !fbUid) return null;
  var now = nowIso_();
  var isPrime = isPrimeAdminEmail_(email);
  var isAdmin = isPrime || isAdminEmail_(email, spreadsheet);
  var users = readRecords_(spreadsheet, 'Users');
  for (var i = 0; i < users.length; i++) {
    var rowUid = String(users[i].uid || '').trim();
    var rowEmail = normalizeEmail_(users[i].email);
    if (rowUid === fbUid || rowEmail === email) {
      var patch = {};
      if (rowEmail === email && rowUid !== fbUid && (!rowUid || rowUid.indexOf('usr_') === 0 || rowUid === 'bootstrap_admin')) {
        patch.uid = fbUid;
        users[i].uid = fbUid;
      }
      if (isAdmin && String(users[i].role || '') !== 'admin') {
        patch.role = 'admin';
        users[i].role = 'admin';
      }
      if (isPrime && String(users[i].verificationStatus || '') !== 'verified') {
        patch.verificationStatus = 'verified';
        users[i].verificationStatus = 'verified';
        patch.verificationNote = 'Prime Super Admin';
        users[i].verificationNote = 'Prime Super Admin';
      }
      patch.lastLoginAt = now;
      patch.updatedAt = now;
      users[i].lastLoginAt = now;
      users[i].updatedAt = now;
      try {
        updateRowByField_(spreadsheet, 'Users', rowUid ? 'uid' : 'email', rowUid || email, patch);
        if (patch.uid) {
          EXEC_FIREBASE_USER_CREATED_ = true;
        }
      } catch (ePatch) {}
      return users[i];
    }
  }
  var displayName = clip_(String(fbUser.displayName || email.split('@')[0] || 'Member'), 80);
  var defaultCity = getDefaultCity_();
  var newRecord = {
    uid: fbUid,
    email: email,
    passwordHash: '',
    passwordSalt: '',
    role: isAdmin ? 'admin' : 'worker',
    networkIdentity: '',
    displayName: displayName,
    publicDisplayName: displayName,
    businessName: '',
    phone: '',
    city: defaultCity,
    fullAddress: defaultCity,
    upiId: '',
    referredByCode: '',
    referredByUid: '',
    referralCode: isPrime ? '' : 'WW' + fbUid.slice(-6).toUpperCase(),
    skillsJson: '[]',
    bio: '',
    avatarUrl: clip_(String(fbUser.photoUrl || ''), 500),
    coverTheme: 'indigo',
    websiteUrl: '',
    instagramHandle: '',
    instagramUrl: '',
    profilePhotosJson: '[]',
    qualificationsJson: '[]',
    subscriptionPlanId: '',
    subscriptionPlanName: '',
    subscriptionStatus: 'none',
    subscriptionStartsAt: '',
    subscriptionExpiresAt: '',
    socialWhatsApp: '',
    socialLinkedIn: '',
    socialInstagram: '',
    availableForWork: !isAdmin,
    idType: 'none',
    idLastFour: '',
    aadhaarMasked: '',
    aadhaarFrontFileId: '',
    aadhaarFrontUrl: '',
    aadhaarBackFileId: '',
    aadhaarBackUrl: '',
    kycDocumentsJson: '[]',
    aadhaarHash: '',
    businessRegNote: '',
    verificationNote: isPrime ? 'Prime Super Admin' : '',
    verificationStatus: isPrime ? 'verified' : 'unverified',
    accountStatus: 'active',
    isPublic: true,
    ratingAvg: 5,
    ratingCount: 0,
    completedJobs: 0,
    themeMode: 'light',
    accentTheme: 'royal',
    layoutDensity: 'comfortable',
    dpiScale: '450',
    textStyle: 'modern',
    cardStyle: 'glass3d',
    bottomNavStyle: 'dock_glass',
    headerStyle: 'glass_3d',
    sidebarStyle: 'glass_rail',
    reducedMotion: false,
    tactileFeedback: true,
    defaultStartTab: isAdmin ? 'admin' : 'jobs',
    defaultMapView: 'map',
    language: 'en',
    pushEnabled: true,
    lastLoginAt: now,
    lastWorkAt: '',
    extraJson: '{}',
    createdAt: now,
    updatedAt: now,
  };
  appendRecord_(spreadsheet, 'Users', newRecord);
  EXEC_FIREBASE_USER_CREATED_ = true;
  return newRecord;
}

function verifyFirebaseIdToken_(spreadsheet, idToken) {
  EXEC_FIREBASE_AUTH_.error = '';
  EXEC_FIREBASE_AUTH_.code = '';
  var raw = String(idToken || '').trim();
  if (!raw) return null;
  var claims = decodeJwtPayload_(raw);
  if (!claims || typeof claims !== 'object') {
    EXEC_FIREBASE_AUTH_.error = 'Invalid Google sign-in token format.';
    EXEC_FIREBASE_AUTH_.code = 'SESSION_EXPIRED';
    return null;
  }
  var nowSec = Math.floor(Date.now() / 1000);
  if (!claims.exp || Number(claims.exp) <= nowSec) {
    EXEC_FIREBASE_AUTH_.error = 'Google sign-in session expired. Please sign in again.';
    EXEC_FIREBASE_AUTH_.code = 'SESSION_EXPIRED';
    return null;
  }
  var expectedProjectId =
    getScriptEnv_('FIREBASE_PROJECT_ID', '') ||
    getScriptEnv_('VITE_FIREBASE_PROJECT_ID', '') ||
    'lithe-cocoa-451215-n1';
  if (expectedProjectId) {
    var expectedIss = 'https://securetoken.google.com/' + expectedProjectId;
    if (String(claims.aud || '') !== expectedProjectId || String(claims.iss || '') !== expectedIss) {
      EXEC_FIREBASE_AUTH_.error = 'Google sign-in token project mismatch.';
      EXEC_FIREBASE_AUTH_.code = 'SESSION_EXPIRED';
      return null;
    }
  }
  var apiKey = getScriptEnv_('FIREBASE_API_KEY', '') || getScriptEnv_('VITE_FIREBASE_API_KEY', '');
  if (!apiKey) {
    EXEC_FIREBASE_AUTH_.error = 'Add FIREBASE_API_KEY in Apps Script Script Properties to allow Google Sign-In writes without email/password.';
    EXEC_FIREBASE_AUTH_.code = 'CONFIG_MISSING';
    return null;
  }

  var cache = CacheService.getScriptCache();
  var cacheKey = 'RM_FB_SESS_' + sha256Hex_(raw).slice(0, 32);
  var cached = cache.get(cacheKey);
  if (cached) {
    var parsed = safeJson_(cached, null);
    if (parsed && parsed.uid && parsed.email && Number(parsed.exp || 0) > nowSec) {
      return {
        uid: String(parsed.uid),
        email: normalizeEmail_(parsed.email),
        isAdmin: isAdminEmail_(parsed.email, spreadsheet),
        authProvider: 'firebase_google',
      };
    }
  }

  var lookupUrl = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(apiKey);
  var resp = null;
  var lastFetchErr = '';
  for (var attempt = 0; attempt < 3; attempt++) {
    try {
      resp = UrlFetchApp.fetch(lookupUrl, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ idToken: raw }),
        muteHttpExceptions: true,
      });
      var code = resp ? resp.getResponseCode() : 0;
      if (code === 200 || (code >= 400 && code < 500 && code !== 429)) {
        break;
      }
      lastFetchErr = 'HTTP ' + code;
    } catch (eFetch) {
      lastFetchErr = String(eFetch && eFetch.message ? eFetch.message : eFetch);
      if (/permission|auth|external_request/i.test(lastFetchErr)) {
        EXEC_FIREBASE_AUTH_.error = 'Apps Script needs permission to verify Google Sign-In tokens. Open Apps Script editor, run health once, and redeploy.';
        EXEC_FIREBASE_AUTH_.code = 'PERMISSION_MISSING';
        return null;
      }
    }
    if (attempt < 2) {
      try { Utilities.sleep(300 * (attempt + 1)); } catch (eSleep) {}
    }
  }

  if (!resp) {
    EXEC_FIREBASE_AUTH_.error = 'Unable to verify Google sign-in token right now. Please retry.';
    EXEC_FIREBASE_AUTH_.code = 'TOKEN_VERIFY_RETRYABLE';
    return null;
  }
  var httpCode = resp.getResponseCode();
  var respText = resp.getContentText() || '';
  var data = safeJson_(respText, null);
  if (httpCode !== 200) {
    var fbErrMsg = String((data && data.error && data.error.message) || '');
    if (/TOKEN_EXPIRED|INVALID_ID_TOKEN|USER_NOT_FOUND|USER_DISABLED/i.test(fbErrMsg)) {
      EXEC_FIREBASE_AUTH_.error = 'Google sign-in session expired. Please sign in again.';
      EXEC_FIREBASE_AUTH_.code = 'SESSION_EXPIRED';
      return null;
    }
    if (/API_KEY_INVALID|API_KEY_SERVICE_BLOCKED|API_KEY_HTTP_REFERRER_BLOCKED/i.test(fbErrMsg)) {
      EXEC_FIREBASE_AUTH_.error = 'FIREBASE_API_KEY in Apps Script Script Properties is invalid or restricted.';
      EXEC_FIREBASE_AUTH_.code = 'CONFIG_INVALID';
      return null;
    }
    if (httpCode === 429 || httpCode >= 500) {
      EXEC_FIREBASE_AUTH_.error = 'Google sign-in verification service is temporarily busy. Please retry.';
      EXEC_FIREBASE_AUTH_.code = 'TOKEN_VERIFY_RETRYABLE';
      return null;
    }
    EXEC_FIREBASE_AUTH_.error = 'Google sign-in token verification failed (' + (fbErrMsg || httpCode) + ').';
    EXEC_FIREBASE_AUTH_.code = 'SESSION_EXPIRED';
    return null;
  }
  var fbUser = data && data.users && data.users.length > 0 ? data.users[0] : null;
  if (!fbUser || !fbUser.localId || !fbUser.email || fbUser.emailVerified === false) {
    EXEC_FIREBASE_AUTH_.error = 'Verified Google account required.';
    EXEC_FIREBASE_AUTH_.code = 'SESSION_EXPIRED';
    return null;
  }
  var email = normalizeEmail_(fbUser.email);
  var userRow = ensureFirebaseGoogleUserRow_(spreadsheet, fbUser);
  if (userRow && String(userRow.accountStatus || '') === 'suspended') {
    EXEC_FIREBASE_AUTH_.error = 'Your account is suspended.';
    EXEC_FIREBASE_AUTH_.code = 'SESSION_EXPIRED';
    return null;
  }
  var resolvedUid = userRow && userRow.uid ? String(userRow.uid) : String(fbUser.localId);
  var sessionObj = {
    uid: resolvedUid,
    email: email,
    isAdmin: isPrimeAdminEmail_(email) || isAdminEmail_(email, spreadsheet),
    authProvider: 'firebase_google',
  };
  try {
    var ttl = Math.max(30, Math.min(300, Number(claims.exp) - nowSec));
    cache.put(cacheKey, JSON.stringify({ uid: resolvedUid, email: email, exp: Number(claims.exp) }), ttl);
  } catch (eCache) {}
  return sessionObj;
}

function verifySession_(spreadsheet, token) {
  if (!token || typeof token !== 'string') {
    if (EXEC_FIREBASE_AUTH_.idToken) {
      return verifyFirebaseIdToken_(spreadsheet, EXEC_FIREBASE_AUTH_.idToken);
    }
    return null;
  }
  var tokenHash = sha256Hex_(token);
  var cache = CacheService.getScriptCache();
  var cached = cache.get('RM_SESS_' + tokenHash);
  var nowMs = Date.now();
  // Strict 1-week session lifetime (auto-logout after 7 days)
  var renewThresholdMs = 0;
  var fullTtlMs = getSessionTtlDays_() * 24 * 60 * 60 * 1000;

  if (cached) {
    var parsed = safeJson_(cached, null);
    var cachedExpMs = parsed ? Date.parse(String(parsed.expiresAt || '')) : NaN;
    if (parsed && !isNaN(cachedExpMs) && cachedExpMs > nowMs) {
      var cachedEmail = normalizeEmail_(parsed.email);
      var cachedSessionObj = {
        uid: String(parsed.uid),
        email: cachedEmail,
        isAdmin: isAdminEmail_(cachedEmail, spreadsheet),
      };
      if (cachedExpMs - nowMs < renewThresholdMs) {
        var renewedFromCacheIso = new Date(nowMs + fullTtlMs).toISOString();
        try {
          updateRowByField_(spreadsheet, 'Sessions', 'tokenHash', tokenHash, {
            expiresAt: renewedFromCacheIso,
          });
          cache.put(
            'RM_SESS_' + tokenHash,
            JSON.stringify({
              uid: cachedSessionObj.uid,
              email: cachedSessionObj.email,
              isAdmin: cachedSessionObj.isAdmin,
              expiresAt: renewedFromCacheIso,
            }),
            CONFIG.SESSION_CACHE_SECONDS
          );
        } catch (eRenewCache) {
          // Ignore non-fatal renewal failure
        }
      }
      return cachedSessionObj;
    }
  }

  var sessions = readRecords_(spreadsheet, 'Sessions');
  for (var i = sessions.length - 1; i >= 0; i--) {
    var s = sessions[i];
    if (String(s.tokenHash) === tokenHash) {
      var expMs = Date.parse(String(s.expiresAt || ''));
      if (!isNaN(expMs) && expMs > nowMs) {
        var email = normalizeEmail_(s.email);
        var sessionObj = {
          uid: String(s.uid),
          email: email,
          isAdmin: isAdminEmail_(email, spreadsheet),
        };
        var activeExpiresAt = String(s.expiresAt);
        if (expMs - nowMs < renewThresholdMs) {
          activeExpiresAt = new Date(nowMs + fullTtlMs).toISOString();
          try {
            updateRowByField_(spreadsheet, 'Sessions', 'tokenHash', tokenHash, {
              expiresAt: activeExpiresAt,
            });
          } catch (eRenewSheet) {
            // Ignore non-fatal renewal failure
          }
        }
        try {
          cache.put(
            'RM_SESS_' + tokenHash,
            JSON.stringify({
              uid: sessionObj.uid,
              email: sessionObj.email,
              isAdmin: sessionObj.isAdmin,
              expiresAt: activeExpiresAt,
            }),
            CONFIG.SESSION_CACHE_SECONDS
          );
        } catch (e) {
          // Ignore
        }
        return sessionObj;
      }
      if (!EXEC_FIREBASE_AUTH_.code) {
        EXEC_FIREBASE_AUTH_.code = 'SESSION_EXPIRED';
        EXEC_FIREBASE_AUTH_.error = 'Your 1-week session expired. Please sign in again.';
      }
      return null;
    }
  }
  if (EXEC_FIREBASE_AUTH_.idToken) {
    return verifyFirebaseIdToken_(spreadsheet, EXEC_FIREBASE_AUTH_.idToken);
  }
  return null;
}

function handleSendNotificationEmail_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var data = payload || {};
  var recipientUid = clip_(String(data.recipientUid || '').trim(), 128);
  var requestedTo = normalizeEmail_(data.to || '');
  var subject = String(data.subject || 'Work Workers Notification').replace(/[\r\n]+/g, ' ').trim().slice(0, 160);
  var textBody = String(data.text || '').slice(0, 6000);
  var htmlBody = String(data.html || '').slice(0, 24000);
  var eventKey = clip_(String(data.eventKey || '').trim(), 120);

  if (!textBody && !htmlBody) {
    return { ok: true, sent: false, skipped: true, reason: 'Empty email content.' };
  }

  // Prevent open-relay abuse: resolve recipient email from Users sheet whenever possible
  var resolvedTo = '';
  if (recipientUid) {
    var targetRow = findRecordByField_(ws.spreadsheet, 'Users', 'uid', recipientUid);
    if (targetRow && targetRow.email) {
      resolvedTo = normalizeEmail_(targetRow.email);
    }
  }
  if (!resolvedTo && requestedTo) {
    if (session.isAdmin || requestedTo === session.email) {
      resolvedTo = requestedTo;
    } else if (recipientUid) {
      // Allow verified marketplace notification emails (job apply / hire / wallet)
      // when caller is authenticated and email format is strictly valid
      var hasMatch = findRecordByField_(ws.spreadsheet, 'Users', 'email', requestedTo);
      if (hasMatch) resolvedTo = requestedTo;
    }
  }
  if (!resolvedTo || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(resolvedTo)) {
    return { ok: true, sent: false, skipped: true, reason: 'Recipient email not found.' };
  }

  // Deduplicate identical email events for 10 minutes so retries never double-send
  var cache = CacheService.getScriptCache();
  if (eventKey) {
    var dedupeKey = 'RM_MAIL_' + sha256Hex_(resolvedTo + '|' + eventKey).slice(0, 32);
    if (cache.get(dedupeKey)) {
      return { ok: true, sent: false, skipped: true, duplicate: true };
    }
    cache.put(dedupeKey, '1', 600);
  }

  // Light per-sender burst protection (max 25 emails per 10 min)
  var rateKey = 'RM_MAIL_RATE_' + sha256Hex_(session.uid).slice(0, 20);
  var sentCount = Number(cache.get(rateKey) || '0');
  if (sentCount >= 25) {
    return { ok: true, sent: false, skipped: true, reason: 'Rate limit reached.' };
  }

  try {
    var remaining = MailApp.getRemainingDailyQuota();
    if (remaining <= 0) {
      return { ok: true, sent: false, skipped: true, reason: 'Daily email quota exhausted.' };
    }
    MailApp.sendEmail({
      to: resolvedTo,
      subject: subject,
      body: textBody || subject,
      htmlBody: htmlBody || undefined,
      name: 'Work Workers',
    });
    cache.put(rateKey, String(sentCount + 1), 600);
    return { ok: true, sent: true, to: resolvedTo, remainingQuota: Math.max(0, remaining - 1) };
  } catch (eMail) {
    return {
      ok: true,
      sent: false,
      skipped: true,
      reason: String(eMail && eMail.message ? eMail.message : eMail),
    };
  }
}

function requireAuth_(spreadsheet, token) {
  var session = verifySession_(spreadsheet, token);
  if (!session) {
    throw new Error(EXEC_FIREBASE_AUTH_.error || 'Unauthorized: please sign in again.');
  }
  return session;
}

function getActiveAdminEmailSet_(spreadsheet) {
  var out = {};
  var primeEmail = getPrimeAdminEmail_();
  if (primeEmail) {
    out[primeEmail] = true;
  }
  try {
    var cache = CacheService.getScriptCache();
    var cached = cache.get('RM_ADMIN_EMAILS');
    if (cached) {
      var list = safeJson_(cached, []);
      for (var c = 0; c < list.length; c++) {
        var normCached = normalizeEmail_(list[c]);
        if (normCached) out[normCached] = true;
      }
      return out;
    }
    var ss = spreadsheet || ensureWorkspace_().spreadsheet;
    var rows = readRecords_(ss, 'Admins');
    var activeEmails = primeEmail ? [primeEmail] : [];
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i].status || 'active') === 'active') {
        var em = normalizeEmail_(rows[i].email);
        if (em) {
          out[em] = true;
          activeEmails.push(em);
        }
      }
    }
    cache.put('RM_ADMIN_EMAILS', JSON.stringify(activeEmails), 120);
  } catch (e) {
    // Fallback to bootstrap admin
  }
  return out;
}

function isPrimeAdminEmail_(email) {
  var primeEmail = getPrimeAdminEmail_();
  var norm = normalizeEmail_(email);
  return Boolean(primeEmail && norm && norm === primeEmail);
}

function isAdminEmail_(email, spreadsheet) {
  var norm = normalizeEmail_(email);
  if (!norm) return false;
  var primeEmail = getPrimeAdminEmail_();
  if (primeEmail && norm === primeEmail) return true;
  var set = getActiveAdminEmailSet_(spreadsheet);
  return Boolean(set[norm]);
}

function ensurePrimeAdminSheetRow_(spreadsheet, initialPassword) {
  var primeEmail = getPrimeAdminEmail_();
  if (!primeEmail) return null;
  var ss = spreadsheet || ensureWorkspace_().spreadsheet;
  var users = readRecords_(ss, 'Users');
  for (var i = 0; i < users.length; i++) {
    if (normalizeEmail_(users[i].email) === primeEmail) {
      var primeFixes = {};
      if (String(users[i].referralCode || '').trim()) {
        primeFixes.referralCode = '';
        users[i].referralCode = '';
      }
      if (String(users[i].role || '').trim() !== 'admin') {
        primeFixes.role = 'admin';
        users[i].role = 'admin';
      }
      if (String(users[i].verificationStatus || '').trim() !== 'verified') {
        primeFixes.verificationStatus = 'verified';
        users[i].verificationStatus = 'verified';
        primeFixes.verificationNote = 'Prime Super Admin';
        users[i].verificationNote = 'Prime Super Admin';
      }
      if (String(users[i].accountStatus || '').trim() !== 'active') {
        primeFixes.accountStatus = 'active';
        users[i].accountStatus = 'active';
      }
      if (Object.keys(primeFixes).length > 0) {
        primeFixes.updatedAt = nowIso_();
        updateRowByField_(ss, 'Users', 'uid', String(users[i].uid), primeFixes);
      }
      return users[i];
    }
  }
  var primeUid = 'usr_prime_admin';
  var primeSalt = Utilities.getUuid().replace(/-/g, '');
  var primeHash = initialPassword ? hashPassword_(initialPassword, primeSalt) : '';
  var primeNow = nowIso_();
  var defaultCity = getDefaultCity_();
  var primeRecord = {
    uid: primeUid,
    email: primeEmail,
    passwordHash: primeHash,
    passwordSalt: primeSalt,
    role: 'admin',
    networkIdentity: '',
    displayName: 'Primary Super Admin',
    publicDisplayName: 'Primary Super Admin',
    businessName: 'Work Workers Platform Management',
    phone: '',
    city: defaultCity,
    fullAddress: defaultCity,
    upiId: '',
    referredByCode: '',
    referredByUid: '',
    referralCode: '',
    skillsJson: '[]',
    bio: 'Prime Super Administrator — Work Workers Platform Management',
    avatarUrl: '',
    coverTheme: 'indigo',
    websiteUrl: '',
    instagramHandle: '',
    instagramUrl: '',
    profilePhotosJson: '[]',
    qualificationsJson: '[]',
    subscriptionPlanId: '',
    subscriptionPlanName: '',
    subscriptionStatus: 'none',
    subscriptionStartsAt: '',
    subscriptionExpiresAt: '',
    socialWhatsApp: '',
    socialLinkedIn: '',
    socialInstagram: '',
    availableForWork: false,
    idType: 'none',
    idLastFour: '',
    aadhaarMasked: '',
    aadhaarFrontFileId: '',
    aadhaarFrontUrl: '',
    aadhaarBackFileId: '',
    aadhaarBackUrl: '',
    kycDocumentsJson: '[]',
    aadhaarHash: '',
    businessRegNote: '',
    verificationNote: 'Prime Super Admin',
    verificationStatus: 'verified',
    accountStatus: 'active',
    isPublic: true,
    ratingAvg: 5,
    ratingCount: 0,
    completedJobs: 0,
    themeMode: 'light',
    accentTheme: 'royal',
    layoutDensity: 'comfortable',
    dpiScale: '450',
    textStyle: 'modern',
    cardStyle: 'glass3d',
    bottomNavStyle: 'dock_glass',
    headerStyle: 'glass_3d',
    sidebarStyle: 'glass_rail',
    reducedMotion: false,
    tactileFeedback: true,
    defaultStartTab: 'admin',
    defaultMapView: 'map',
    language: 'en',
    pushEnabled: true,
    lastLoginAt: primeNow,
    lastWorkAt: '',
    createdAt: primeNow,
    updatedAt: primeNow,
  };
  appendRecord_(ss, 'Users', primeRecord);
  return primeRecord;
}

// ==================== HIGH-SCALE BOOTSTRAP (CACHED + DELTA SYNC) ====================

function handleBootstrap_(token, payload) {
  var currentVersion = getDataVersion_();
  var knownVersion = payload && payload.knownVersion ? String(payload.knownVersion) : '';
  var knownUid = payload && payload.knownUid ? String(payload.knownUid) : '';

  // Ultra-fast delta check: zero Sheets I/O when nothing changed since last sync
  if (knownVersion && knownVersion === currentVersion) {
    if (!token && !EXEC_FIREBASE_AUTH_.idToken && !knownUid) {
      return { ok: true, unchanged: true, dataVersion: currentVersion, syncedAt: nowIso_() };
    }
    if (token && knownUid) {
      var fastSess = verifySessionFromCacheOnly_(token);
      if (fastSess && fastSess.uid === knownUid) {
        return { ok: true, unchanged: true, dataVersion: currentVersion, syncedAt: nowIso_() };
      }
    }
  }

  // Try chunked ScriptCache for public marketplace snapshot (serves 1000+ readers instantly)
  var pubSnap = getChunkedCache_('RM_PUBLIC_SNAP');
  var ws = null;
  var allUsers = null;
  var allJobs = null;

  if (!pubSnap || pubSnap.dataVersion !== currentVersion) {
    ws = ensureWorkspace_();
    ensurePrimeAdminSheetRow_(ws.spreadsheet);
    allUsers = readRecords_(ws.spreadsheet, 'Users');
    allJobs = readRecords_(ws.spreadsheet, 'Jobs').map(parseJobRow_);
    var allReviews = readRecords_(ws.spreadsheet, 'Reviews').map(parseReviewRow_);

    var derivedWorkByUid = {};
    var recordWorkTs = function (uidVal, tsVal) {
      var k = String(uidVal || '').trim();
      var ts = String(tsVal || '').trim();
      if (!k || !ts) return;
      var ms = Date.parse(ts);
      if (isNaN(ms)) return;
      var prev = derivedWorkByUid[k];
      if (!prev || ms > Date.parse(prev)) {
        derivedWorkByUid[k] = ts;
      }
    };
    for (var ji = 0; ji < allJobs.length; ji++) {
      var jb = allJobs[ji];
      var jobActTs = jb.completedAt || jb.payoutVerifiedAt || jb.checkedInAt || jb.updatedAt || jb.createdAt;
      if (jb.assignedWorkerId && (jb.status === 'in_progress' || jb.status === 'completed' || jb.checkedInAt || jb.completedAt)) {
        recordWorkTs(jb.assignedWorkerId, jb.completedAt || jb.payoutVerifiedAt || jb.checkedInAt || jb.updatedAt);
      }
      if (jb.employerId && (jb.assignedWorkerId || jb.status === 'completed' || jb.status === 'in_progress')) {
        recordWorkTs(jb.employerId, jobActTs);
      }
    }

    var adminEmailSet = getActiveAdminEmailSet_(ws.spreadsheet);
    var publicProfiles = [];
    for (var i = 0; i < allUsers.length; i++) {
      var u = allUsers[i];
      var isHiddenUser = String(u.isPublic || '').trim().toLowerCase() === 'false';
      if (!isHiddenUser && String(u.accountStatus || 'active').toLowerCase() !== 'suspended') {
        publicProfiles.push(toPublicProfile_(u, derivedWorkByUid[String(u.uid)], adminEmailSet));
      }
    }

    var folderMetaSnap = getFolderFastMeta_(ws);
    pubSnap = {
      dataVersion: currentVersion,
      spreadsheetId: ws.spreadsheet.getId(),
      spreadsheetUrl: ws.spreadsheet.getUrl(),
      folderId: folderMetaSnap.id,
      folderUrl: folderMetaSnap.url,
      publicJobs: allJobs
        .filter(function (j) { return j.isPublic; })
        .map(function (j) { return redactJobContactForViewer_(j, '', false, {}); }),
      publicProfiles: publicProfiles,
      reviews: allReviews.filter(function (r) { return r.isPublic; }),
      publicConfig: getPublicConfigMap_(ws.spreadsheet),
      developerApps: getPublicDeveloperApps_(ws.spreadsheet),
    };
    setChunkedCache_('RM_PUBLIC_SNAP', pubSnap, getCacheTtlSeconds_());
  }

  var sinceTimestamp = payload && payload.sinceTimestamp ? String(payload.sinceTimestamp) : '';

  // Anonymous reader fast-exit: served completely from CacheService without opening Sheets!
  if (!token && !EXEC_FIREBASE_AUTH_.idToken) {
    var anonResult = {
      ok: true,
      unchanged: false,
      dataVersion: currentVersion,
      spreadsheetId: pubSnap.spreadsheetId,
      spreadsheetUrl: pubSnap.spreadsheetUrl,
      folderId: pubSnap.folderId,
      folderUrl: pubSnap.folderUrl,
      publicJobs: pubSnap.publicJobs,
      publicProfiles: pubSnap.publicProfiles,
      reviews: pubSnap.reviews,
      publicConfig: pubSnap.publicConfig || {},
      developerApps: pubSnap.developerApps || [],
      user: null,
      myPublicProfile: null,
      myPrivateUser: null,
      employerJobs: [],
      applications: [],
      transactions: [],
      notifications: [],
      connections: [],
      driveFiles: [],
      paymentRequests: [],
      adminPaymentRequests: [],
      referralCommissions: [],
      adminReferralCommissions: [],
      adminUsers: [],
      adminAllJobs: [],
      adminTransactions: [],
      syncedAt: nowIso_(),
    };
    return applyTimestampDelta_(anonResult, sinceTimestamp);
  }

  if (!ws) ws = ensureWorkspace_();
  var session = verifySession_(ws.spreadsheet, token);
  if (EXEC_FIREBASE_USER_CREATED_) {
    invalidateSheetMemCache_(ws.spreadsheet, 'Users');
    allUsers = readRecords_(ws.spreadsheet, 'Users');
    var refreshedAdminEmailSet = getActiveAdminEmailSet_(ws.spreadsheet);
    var refreshedProfiles = [];
    for (var ri = 0; ri < allUsers.length; ri++) {
      var ru = allUsers[ri];
      var rHidden = String(ru.isPublic || '').trim().toLowerCase() === 'false';
      if (!rHidden && String(ru.accountStatus || 'active').toLowerCase() !== 'suspended') {
        refreshedProfiles.push(toPublicProfile_(ru, '', refreshedAdminEmailSet));
      }
    }
    pubSnap.publicProfiles = refreshedProfiles;
    currentVersion = bumpDataVersion_();
    pubSnap.dataVersion = currentVersion;
    setChunkedCache_('RM_PUBLIC_SNAP', pubSnap, getCacheTtlSeconds_());
    EXEC_FIREBASE_USER_CREATED_ = false;
  } else {
    if (!allUsers) allUsers = readRecords_(ws.spreadsheet, 'Users');
  }
  if (!allJobs) allJobs = readRecords_(ws.spreadsheet, 'Jobs').map(parseJobRow_);

  var myPublicProfile = null;
  var myPrivateUser = null;
  var authUser = null;
  var activeAdminsMap = getActiveAdminEmailSet_(ws.spreadsheet);
  if (session) {
    for (var ui = 0; ui < allUsers.length; ui++) {
      if (String(allUsers[ui].uid) === session.uid || (session.email && normalizeEmail_(allUsers[ui].email) === session.email)) {
        myPublicProfile = toPublicProfile_(allUsers[ui], '', activeAdminsMap);
        myPrivateUser = toPrivateUser_(allUsers[ui], Boolean(session.isAdmin), activeAdminsMap);
        authUser = toAuthUser_(allUsers[ui], ws.spreadsheet);
        break;
      }
    }
  }

  var result = {
    ok: true,
    unchanged: false,
    dataVersion: currentVersion,
    spreadsheetId: pubSnap.spreadsheetId,
    spreadsheetUrl: pubSnap.spreadsheetUrl,
    folderId: pubSnap.folderId,
    folderUrl: pubSnap.folderUrl,
    publicJobs: pubSnap.publicJobs,
    publicProfiles: pubSnap.publicProfiles,
    reviews: pubSnap.reviews,
    publicConfig: pubSnap.publicConfig || {},
    developerApps: pubSnap.developerApps || [],
    user: authUser,
    myPublicProfile: myPublicProfile,
    myPrivateUser: myPrivateUser,
    employerJobs: [],
    applications: [],
    transactions: [],
    notifications: [],
    connections: [],
    driveFiles: [],
    adminUsers: [],
    adminAllJobs: [],
    adminTransactions: [],
    syncedAt: nowIso_(),
  };

  if (session) {
    var allApps = readRecords_(ws.spreadsheet, 'Applications').map(parseAppRow_);
    var acceptedJobMap = {};
    for (var ai = 0; ai < allApps.length; ai++) {
      var ap = allApps[ai];
      if (ap.workerId === session.uid && (ap.status === 'accepted' || ap.status === 'completed')) {
        acceptedJobMap[ap.jobId] = true;
      }
    }

    result.publicJobs = allJobs
      .filter(function (j) { return j.isPublic; })
      .map(function (j) { return redactJobContactForViewer_(j, session.uid, session.isAdmin, acceptedJobMap); });

    result.employerJobs = allJobs.filter(function (j) { return j.employerId === session.uid; });

    result.applications = allApps
      .filter(function (a) {
        return a.workerId === session.uid || a.employerId === session.uid || session.isAdmin;
      })
      .map(function (a) {
        var copy = Object.assign({}, a);
        if (a.employerId !== session.uid && a.workerId !== session.uid && !session.isAdmin) {
          delete copy.workerPhone;
        }
        return copy;
      });

    var allTx = readRecords_(ws.spreadsheet, 'Transactions').map(parseTxRow_);
    result.transactions = allTx.filter(function (tx) {
      return (
        tx.participantIds.indexOf(session.uid) >= 0 ||
        tx.toUid === session.uid ||
        tx.fromUid === session.uid
      );
    }).reverse();

    var allNotifs = readRecords_(ws.spreadsheet, 'Notifications').map(parseNotifRow_);
    result.notifications = sortNotifsForDisplayServer_(
      allNotifs.filter(function (n) {
        return n.recipientUid === session.uid;
      })
    );

    var allConns = readRecords_(ws.spreadsheet, 'Connections').map(parseConnRow_);
    result.connections = allConns.filter(function (c) {
      return c.followerUid === session.uid;
    });

    var allFiles = readRecords_(ws.spreadsheet, 'Drive_Files').map(parseDriveRow_);
    result.driveFiles = allFiles.filter(function (f) {
      if (session.isAdmin) return true;
      if (String(f.category || '') === 'kyc_document') return false;
      return f.ownerUid === session.uid;
    }).reverse();

    var allPayReqs = readRecords_(ws.spreadsheet, 'Payment_Requests').map(parsePaymentRequestRow_);
    result.paymentRequests = allPayReqs.filter(function (p) { return p.uid === session.uid; }).reverse();

    var allComms = readRecords_(ws.spreadsheet, 'Referral_Commissions').map(parseCommissionRow_);
    result.referralCommissions = allComms.filter(function (c) {
      return c.referrerUid === session.uid || c.referredUid === session.uid;
    }).reverse();

    if (session.isAdmin) {
      result.adminUsers = allUsers.map(function (uRow) { return toPrivateUser_(uRow, true, activeAdminsMap); });
      result.adminAllJobs = allJobs;
      result.adminTransactions = allTx.reverse();
      result.adminPaymentRequests = allPayReqs.reverse();
      result.adminReferralCommissions = allComms.reverse();
    }
  }

  return applyTimestampDelta_(result, sinceTimestamp);
}

function applyTimestampDelta_(result, sinceTimestamp) {
  if (!sinceTimestamp) return result;
  var parsedMs = Date.parse(String(sinceTimestamp));
  if (isNaN(parsedMs) || parsedMs <= 0) return result;
  // 5-second skew cushion so rows written in the same second as last sync are never missed
  var cutoffMs = parsedMs - 5000;

  var filterDelta = function (list, keyField, tsFields) {
    var arr = Array.isArray(list) ? list : [];
    var activeIds = [];
    var changed = [];
    for (var i = 0; i < arr.length; i++) {
      var item = arr[i];
      if (!item) continue;
      var k = String(item[keyField] || '').trim();
      if (k) activeIds.push(k);
      var newestMs = NaN;
      for (var t = 0; t < tsFields.length; t++) {
        var rawTs = item[tsFields[t]];
        if (!rawTs) continue;
        var ms = Date.parse(String(rawTs));
        if (!isNaN(ms) && (isNaN(newestMs) || ms > newestMs)) {
          newestMs = ms;
        }
      }
      if (isNaN(newestMs) || newestMs >= cutoffMs) {
        changed.push(item);
      }
    }
    return { activeIds: activeIds, changed: changed };
  };

  var dJobs = filterDelta(result.publicJobs, 'id', ['updatedAt', 'completedAt', 'createdAt']);
  var dProfiles = filterDelta(result.publicProfiles, 'uid', ['updatedAt', 'lastLoginAt', 'lastWorkAt', 'createdAt']);
  var dReviews = filterDelta(result.reviews, 'id', ['createdAt']);
  var dDevApps = filterDelta(result.developerApps, 'id', ['updatedAt', 'createdAt']);
  var dEmpJobs = filterDelta(result.employerJobs, 'id', ['updatedAt', 'completedAt', 'createdAt']);
  var dApps = filterDelta(result.applications, 'id', ['updatedAt', 'createdAt']);
  var dTx = filterDelta(result.transactions, 'id', ['updatedAt', 'createdAt']);
  var dNotifs = filterDelta(result.notifications, 'id', ['createdAt']);
  var dConns = filterDelta(result.connections, 'id', ['createdAt']);
  var dDrive = filterDelta(result.driveFiles, 'id', ['createdTime']);
  var dPay = filterDelta(result.paymentRequests, 'id', ['reviewedAt', 'createdAt']);
  var dAdminPay = filterDelta(result.adminPaymentRequests, 'id', ['reviewedAt', 'createdAt']);
  var dComm = filterDelta(result.referralCommissions, 'id', ['updatedAt', 'createdAt']);
  var dAdminComm = filterDelta(result.adminReferralCommissions, 'id', ['updatedAt', 'createdAt']);
  var dAdminUsers = filterDelta(result.adminUsers, 'uid', ['updatedAt', 'createdAt']);
  var dAdminJobs = filterDelta(result.adminAllJobs, 'id', ['updatedAt', 'completedAt', 'createdAt']);
  var dAdminTx = filterDelta(result.adminTransactions, 'id', ['updatedAt', 'createdAt']);

  result.deltaMode = true;
  result.activeIds = {
    publicJobs: dJobs.activeIds,
    publicProfiles: dProfiles.activeIds,
    reviews: dReviews.activeIds,
    developerApps: dDevApps.activeIds,
    employerJobs: dEmpJobs.activeIds,
    applications: dApps.activeIds,
    transactions: dTx.activeIds,
    notifications: dNotifs.activeIds,
    connections: dConns.activeIds,
    driveFiles: dDrive.activeIds,
    paymentRequests: dPay.activeIds,
    adminPaymentRequests: dAdminPay.activeIds,
    referralCommissions: dComm.activeIds,
    adminReferralCommissions: dAdminComm.activeIds,
    adminUsers: dAdminUsers.activeIds,
    adminAllJobs: dAdminJobs.activeIds,
    adminTransactions: dAdminTx.activeIds,
  };
  result.publicJobs = dJobs.changed;
  result.publicProfiles = dProfiles.changed;
  result.reviews = dReviews.changed;
  result.developerApps = dDevApps.changed;
  result.employerJobs = dEmpJobs.changed;
  result.applications = dApps.changed;
  result.transactions = dTx.changed;
  result.notifications = dNotifs.changed;
  result.connections = dConns.changed;
  result.driveFiles = dDrive.changed;
  result.paymentRequests = dPay.changed;
  result.adminPaymentRequests = dAdminPay.changed;
  result.referralCommissions = dComm.changed;
  result.adminReferralCommissions = dAdminComm.changed;
  result.adminUsers = dAdminUsers.changed;
  result.adminAllJobs = dAdminJobs.changed;
  result.adminTransactions = dAdminTx.changed;
  return result;
}

function verifySessionFromCacheOnly_(token) {
  if (!token) return null;
  var tokenHash = sha256Hex_(token);
  var cached = CacheService.getScriptCache().get('RM_SESS_' + tokenHash);
  if (!cached) return null;
  var parsed = safeJson_(cached, null);
  if (parsed && Date.parse(String(parsed.expiresAt || '')) > Date.now()) {
    return parsed;
  }
  return null;
}

// ==================== PROFILE & KYC ====================

function handleUpdateProfile_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var existing = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  if (!existing) return { ok: false, error: 'Profile not found.' };

  var pub = payload.publicUpdates || {};
  var priv = payload.privateUpdates || {};
  var targetUid = String(payload.targetUid || session.uid);
  if (targetUid !== session.uid) {
    return { ok: false, error: 'You can only edit your own profile details.' };
  }
  var existingIsAdmin = isAdminEmail_(existing.email, ws.spreadsheet);
  var existingIsPrime = isPrimeAdminEmail_(existing.email);
  if (existingIsPrime && !isPrimeAdminEmail_(session.email)) {
    return { ok: false, error: 'Only Prime Super Admin can edit Prime Super Admin details.' };
  }

  var updates = { updatedAt: nowIso_() };

  if (existingIsAdmin) {
    updates.referralCode = '';
    updates.verificationStatus = 'verified';
    updates.availableForWork = false;
  }

  var existingExtra = safeJson_(existing.extraJson, {});
  var isCoreLockedForMember =
    !existingIsAdmin && existingExtra && existingExtra.profileCoreLocked === true;

  if (pub.displayName !== undefined && !isCoreLockedForMember) {
    updates.displayName = clip_(pub.displayName || existing.displayName, 80);
  }
  if (pub.publicDisplayName !== undefined) updates.publicDisplayName = clip_(pub.publicDisplayName, 80);
  if (pub.businessName !== undefined) updates.businessName = clip_(pub.businessName, 100);
  // Enforce two-role policy on self-edits: admins stay 'admin', regular users stay 'user'
  updates.role = existingIsAdmin ? 'admin' : 'user';
  if (!existingIsAdmin && pub.networkIdentity !== undefined && ['worker', 'employee', 'shop_owner', 'contractor', 'freelancer'].indexOf(pub.networkIdentity) >= 0) {
    updates.networkIdentity = pub.networkIdentity;
  }
  if (pub.city !== undefined && !isCoreLockedForMember) updates.city = clip_(pub.city, 80);
  if (!existingIsAdmin && pub.skills !== undefined && Array.isArray(pub.skills)) {
    updates.skillsJson = JSON.stringify(pub.skills.slice(0, 12).map(function (s) { return clip_(s, 60); }));
  }
  if (pub.bio !== undefined) updates.bio = clip_(pub.bio, 400);
  if (pub.avatarUrl !== undefined) {
    var rawUpdAvatar = String(pub.avatarUrl || '').trim();
    updates.avatarUrl = rawUpdAvatar.length <= 48000 ? rawUpdAvatar : clip_(rawUpdAvatar, 48000);
  }
  if (pub.coverTheme !== undefined) updates.coverTheme = clip_(pub.coverTheme, 24);
  if (pub.websiteUrl !== undefined) updates.websiteUrl = clip_(pub.websiteUrl, 240);
  if (pub.instagramHandle !== undefined) updates.instagramHandle = clip_(pub.instagramHandle, 80);
  if (pub.instagramUrl !== undefined) updates.instagramUrl = clip_(pub.instagramUrl, 240);
  if (pub.profilePhotos !== undefined && Array.isArray(pub.profilePhotos)) {
    var safePhotos = pub.profilePhotos.slice(0, 8).filter(function (ph) {
      return ph && String(ph.url || '').length <= 48000;
    });
    updates.profilePhotosJson = clip_(JSON.stringify(safePhotos), 48000);
  }
  if (!existingIsAdmin && pub.qualifications !== undefined && Array.isArray(pub.qualifications)) {
    var existingQuals = safeJson_(existing.qualificationsJson, []);
    var prevMap = {};
    if (Array.isArray(existingQuals)) {
      for (var qi = 0; qi < existingQuals.length; qi++) {
        if (existingQuals[qi] && existingQuals[qi].id) {
          prevMap[String(existingQuals[qi].id)] = existingQuals[qi];
        }
      }
    }
    var sanitizedQuals = pub.qualifications.slice(0, 20).map(function (q) {
      var prev = q && q.id ? prevMap[String(q.id)] : null;
      var isUnchangedApproved =
        Boolean(prev) &&
        String(prev.status || '') === 'approved' &&
        String(prev.level || '') === String(q.level || '') &&
        String(prev.title || '') === String(q.title || '') &&
        String(prev.institute || '') === String(q.institute || '') &&
        String(prev.rollNumber || '') === String(q.rollNumber || '') &&
        String(prev.passingYear || '') === String(q.passingYear || '') &&
        String(prev.gradeOrPercent || '') === String(q.gradeOrPercent || '') &&
        String(prev.stream || '') === String(q.stream || '') &&
        String(prev.marksheetUrl || '') === String(q.marksheetUrl || '') &&
        String(prev.marksheetFileId || '') === String(q.marksheetFileId || '');
      if (isUnchangedApproved) {
        return Object.assign({}, q, {
          status: 'approved',
          submittedAt: prev.submittedAt || prev.addedAt || updates.updatedAt,
          reviewedAt: prev.reviewedAt || '',
          reviewedBy: prev.reviewedBy || '',
        });
      }
      var copyQ = Object.assign({}, q, {
        status: 'pending',
        submittedAt: updates.updatedAt,
      });
      delete copyQ.reviewedAt;
      delete copyQ.reviewedBy;
      delete copyQ.rejectionReason;
      return copyQ;
    });
    updates.qualificationsJson = JSON.stringify(sanitizedQuals);
  }
  if (pub.socialWhatsApp !== undefined) updates.socialWhatsApp = clip_(pub.socialWhatsApp, 80);
  if (pub.socialLinkedIn !== undefined) updates.socialLinkedIn = clip_(pub.socialLinkedIn, 160);
  if (pub.socialInstagram !== undefined) updates.socialInstagram = clip_(pub.socialInstagram, 80);
  if (!existingIsAdmin && pub.availableForWork !== undefined) updates.availableForWork = Boolean(pub.availableForWork);

  if (!existingIsAdmin && priv.networkIdentity !== undefined && ['worker', 'employee', 'shop_owner', 'contractor', 'freelancer'].indexOf(priv.networkIdentity) >= 0) {
    updates.networkIdentity = priv.networkIdentity;
  }
  if (priv.phone !== undefined && !isCoreLockedForMember) updates.phone = clip_(priv.phone, 24);
  if (priv.fullAddress !== undefined && !isCoreLockedForMember) updates.fullAddress = clip_(priv.fullAddress, 240);
  if (priv.upiId !== undefined) updates.upiId = clip_(priv.upiId, 80);
  if (priv.themeMode !== undefined) updates.themeMode = clip_(priv.themeMode, 16);
  if (priv.accentTheme !== undefined) updates.accentTheme = clip_(priv.accentTheme, 16);
  if (priv.layoutDensity !== undefined) updates.layoutDensity = clip_(priv.layoutDensity, 16);
  if (priv.dpiScale !== undefined) updates.dpiScale = clip_(priv.dpiScale, 8);
  if (priv.textStyle !== undefined) updates.textStyle = clip_(priv.textStyle, 24);
  if (priv.cardStyle !== undefined) updates.cardStyle = clip_(priv.cardStyle, 24);
  if (priv.bottomNavStyle !== undefined) updates.bottomNavStyle = clip_(priv.bottomNavStyle, 32);
  if (priv.headerStyle !== undefined) updates.headerStyle = clip_(priv.headerStyle, 32);
  if (priv.sidebarStyle !== undefined) updates.sidebarStyle = clip_(priv.sidebarStyle, 32);
  if (priv.reducedMotion !== undefined) updates.reducedMotion = Boolean(priv.reducedMotion);
  if (priv.tactileFeedback !== undefined) updates.tactileFeedback = Boolean(priv.tactileFeedback);
  if (priv.defaultStartTab !== undefined) updates.defaultStartTab = clip_(priv.defaultStartTab, 24);
  if (priv.defaultMapView !== undefined) updates.defaultMapView = clip_(priv.defaultMapView, 24);
  if (priv.language !== undefined) updates.language = clip_(priv.language, 16);
  if (priv.pushEnabled !== undefined) updates.pushEnabled = Boolean(priv.pushEnabled);
  var incomingExtra =
    (pub.extra && typeof pub.extra === 'object' ? Object.assign({}, pub.extra) : null) ||
    (priv.extra && typeof priv.extra === 'object' ? Object.assign({}, priv.extra) : null);
  if (incomingExtra) {
    if (!existingIsAdmin && incomingExtra.profileCoreLocked === false) {
      delete incomingExtra.profileCoreLocked;
    }
    updates.extraJson = mergeSafeExtraJson_(existing.extraJson, incomingExtra);
  }

  updateRowByField_(ws.spreadsheet, 'Users', 'uid', session.uid, updates);
  var updated = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  var updAdminsMap = getActiveAdminEmailSet_(ws.spreadsheet);
  return {
    ok: true,
    publicProfile: toPublicProfile_(updated, '', updAdminsMap),
    privateUser: toPrivateUser_(updated, Boolean(session.isAdmin), updAdminsMap),
  };
}

function handleSaveKycDocuments_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var existing = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  if (!existing) return { ok: false, error: 'User profile not found.' };

  var isVerified = String(existing.verificationStatus || '') === 'verified';
  var rawDocs = Array.isArray(payload.kycDocuments) ? payload.kycDocuments : [];
  var allowedDocs = ['aadhaar', 'pan', 'gst', 'trade_license', 'passport'];
  var seen = {};
  var cleanDocs = [];
  var prevDocs = safeJson_(existing.kycDocumentsJson, []);
  var prevDocsByType = {};
  if (Array.isArray(prevDocs)) {
    for (var pi = 0; pi < prevDocs.length; pi++) {
      if (prevDocs[pi] && prevDocs[pi].docType) {
        prevDocsByType[prevDocs[pi].docType] = prevDocs[pi];
      }
    }
  }
  var nowTs = nowIso_();
  for (var i = 0; i < rawDocs.length && cleanDocs.length < 5; i++) {
    var d = rawDocs[i];
    if (!d || allowedDocs.indexOf(d.docType) < 0 || seen[d.docType]) continue;
    seen[d.docType] = true;
    var prev = prevDocsByType[d.docType] || {};
    var addedAt = clip_(d.addedAt || prev.addedAt || nowTs, 40);
    var docEntry = {
      id: clip_(d.id || prev.id || generateId_('kyc'), 60),
      docType: d.docType,
      docNumberMasked: clip_(d.docNumberMasked || '', 32),
      idLastFour: clip_(d.idLastFour || '', 16),
      frontFileId: d.frontFileId ? clip_(d.frontFileId, 120) : '',
      frontUrl: d.frontUrl ? clip_(d.frontUrl, 24000) : '',
      backFileId: d.backFileId ? clip_(d.backFileId, 120) : '',
      backUrl: d.backUrl ? clip_(d.backUrl, 24000) : '',
      note: d.note ? clip_(d.note, 200) : '',
      isPrimary: Boolean(d.isPrimary),
      lockState: isVerified && d.isPrimary ? 'permanent' : 'temporary',
      addedAt: addedAt,
      submittedAt: clip_(d.submittedAt || prev.submittedAt || addedAt, 40),
    };
    if (d.reviewedAt || prev.reviewedAt) docEntry.reviewedAt = clip_(d.reviewedAt || prev.reviewedAt, 40);
    if (d.approvedAt || prev.approvedAt) docEntry.approvedAt = clip_(d.approvedAt || prev.approvedAt, 40);
    if (d.rejectedAt || prev.rejectedAt) docEntry.rejectedAt = clip_(d.rejectedAt || prev.rejectedAt, 40);
    if (d.reviewedBy || prev.reviewedBy) docEntry.reviewedBy = clip_(d.reviewedBy || prev.reviewedBy, 80);
    if (d.rejectionReason || prev.rejectionReason) docEntry.rejectionReason = clip_(d.rejectionReason || prev.rejectionReason, 240);
    cleanDocs.push(docEntry);
  }

  var primary = null;
  for (var j = 0; j < cleanDocs.length; j++) {
    if (cleanDocs[j].isPrimary) {
      primary = cleanDocs[j];
      break;
    }
  }
  if (!primary && cleanDocs.length > 0) primary = cleanDocs[0];

  var nextStatus = isVerified
    ? 'verified'
    : (payload.verificationStatus === 'unverified' ? 'unverified' : (primary ? 'pending' : 'unverified'));

  var updates = {
    kycDocumentsJson: JSON.stringify(cleanDocs),
    idType: primary ? primary.docType : 'none',
    idLastFour: primary ? primary.idLastFour : '',
    aadhaarMasked: primary && primary.docType === 'aadhaar' ? primary.docNumberMasked : '',
    aadhaarFrontFileId: primary ? primary.frontFileId : '',
    aadhaarFrontUrl: primary ? primary.frontUrl : '',
    aadhaarBackFileId: primary ? primary.backFileId : '',
    aadhaarBackUrl: primary ? primary.backUrl : '',
    businessRegNote: payload.businessRegNote !== undefined
      ? clip_(payload.businessRegNote, 240)
      : (primary && primary.note ? primary.note : String(existing.businessRegNote || '')),
    verificationStatus: nextStatus,
    updatedAt: nowIso_(),
  };
  if (payload.aadhaarHash && /^[a-f0-9]{64}$/i.test(String(payload.aadhaarHash).trim())) {
    updates.aadhaarHash = String(payload.aadhaarHash).trim().toLowerCase();
  }

  updateRowByField_(ws.spreadsheet, 'Users', 'uid', session.uid, updates);
  return { ok: true };
}

function handleSubmitVerification_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var existing = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  if (!existing) return { ok: false, error: 'User profile not found.' };
  if (String(existing.verificationStatus || '') === 'verified') {
    return { ok: false, error: 'Aadhaar KYC is verified and locked by Admin. Editing is disabled.' };
  }

  var allowedDocs = ['aadhaar', 'pan', 'gst', 'trade_license', 'passport'];
  var idType = allowedDocs.indexOf(payload.idType) >= 0 ? payload.idType : 'aadhaar';
  var idLastFour = clip_(payload.idLastFour || '', 16);
  if (idLastFour.length < 4) {
    return { ok: false, error: 'Enter a valid 12-digit Aadhaar or ID number.' };
  }

  var updates = {
    idType: idType,
    idLastFour: idLastFour,
    businessRegNote: clip_(payload.businessRegNote || '', 240),
    verificationStatus: 'pending',
    updatedAt: nowIso_(),
  };
  if (payload.aadhaarMasked) updates.aadhaarMasked = clip_(payload.aadhaarMasked, 24);
  if (payload.aadhaarHash && /^[a-f0-9]{64}$/i.test(String(payload.aadhaarHash).trim())) {
    updates.aadhaarHash = String(payload.aadhaarHash).trim().toLowerCase();
  }
  if (payload.aadhaarFrontFileId !== undefined) updates.aadhaarFrontFileId = clip_(payload.aadhaarFrontFileId || '', 120);
  if (payload.aadhaarFrontUrl !== undefined) updates.aadhaarFrontUrl = clip_(payload.aadhaarFrontUrl || '', 600);
  if (payload.aadhaarBackFileId !== undefined) updates.aadhaarBackFileId = clip_(payload.aadhaarBackFileId || '', 120);
  if (payload.aadhaarBackUrl !== undefined) updates.aadhaarBackUrl = clip_(payload.aadhaarBackUrl || '', 600);

  updateRowByField_(ws.spreadsheet, 'Users', 'uid', session.uid, updates);
  return { ok: true };
}

function handleUpdateAadhaarKyc_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var existing = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  if (!existing) return { ok: false, error: 'User profile not found.' };
  if (String(existing.verificationStatus || '') === 'verified') {
    return { ok: false, error: 'Aadhaar KYC is verified and locked by Admin. Editing is disabled.' };
  }

  var updates = {
    idType: 'aadhaar',
    updatedAt: nowIso_(),
  };
  if (payload.idLastFour !== undefined) updates.idLastFour = clip_(payload.idLastFour || '', 16);
  if (payload.aadhaarMasked !== undefined) updates.aadhaarMasked = clip_(payload.aadhaarMasked || '', 24);
  if (payload.aadhaarHash && /^[a-f0-9]{64}$/i.test(String(payload.aadhaarHash).trim())) {
    updates.aadhaarHash = String(payload.aadhaarHash).trim().toLowerCase();
  }
  if (payload.aadhaarFrontFileId !== undefined) updates.aadhaarFrontFileId = clip_(payload.aadhaarFrontFileId || '', 120);
  if (payload.aadhaarFrontUrl !== undefined) updates.aadhaarFrontUrl = clip_(payload.aadhaarFrontUrl || '', 600);
  if (payload.aadhaarBackFileId !== undefined) updates.aadhaarBackFileId = clip_(payload.aadhaarBackFileId || '', 120);
  if (payload.aadhaarBackUrl !== undefined) updates.aadhaarBackUrl = clip_(payload.aadhaarBackUrl || '', 600);
  if (payload.businessRegNote !== undefined) updates.businessRegNote = clip_(payload.businessRegNote || '', 240);

  updateRowByField_(ws.spreadsheet, 'Users', 'uid', session.uid, updates);
  return { ok: true };
}

function handleDeleteAadhaarKyc_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var existing = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  if (!existing) return { ok: false, error: 'User profile not found.' };
  if (String(existing.verificationStatus || '') === 'verified') {
    return { ok: false, error: 'Aadhaar KYC is verified and locked by Admin and cannot be deleted.' };
  }

  var target = String(payload.target || 'all');
  var updates = { updatedAt: nowIso_() };
  var toTrash = [];

  if (target === 'front' || target === 'all') {
    if (existing.aadhaarFrontFileId) toTrash.push(String(existing.aadhaarFrontFileId));
    updates.aadhaarFrontFileId = '';
    updates.aadhaarFrontUrl = '';
  }
  if (target === 'back' || target === 'all') {
    if (existing.aadhaarBackFileId) toTrash.push(String(existing.aadhaarBackFileId));
    updates.aadhaarBackFileId = '';
    updates.aadhaarBackUrl = '';
  }
  if (target === 'all') {
    updates.idType = 'none';
    updates.idLastFour = '';
    updates.aadhaarMasked = '';
    if (String(existing.verificationStatus || '') === 'pending') {
      updates.verificationStatus = 'unverified';
    }
  }

  for (var i = 0; i < toTrash.length; i++) {
    try {
      DriveApp.getFileById(toTrash[i]).setTrashed(true);
    } catch (e) {
      // Ignore if already deleted
    }
    deleteRowByField_(ws.spreadsheet, 'Drive_Files', 'id', toTrash[i]);
  }

  updateRowByField_(ws.spreadsheet, 'Users', 'uid', session.uid, updates);
  return { ok: true };
}

// ==================== JOBS, APPLICATIONS, ESCROW, REVIEWS ====================

function handleCreateJob_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var employer = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  if (!employer) return { ok: false, error: 'User profile missing.' };
  var employerAadhaarOk = isWorkerAadhaarKycVerifiedServer_(employer, ws.spreadsheet);
  if (!employerAadhaarOk) {
    var kycStatusStr = String(employer.verificationStatus || 'unverified');
    return {
      ok: false,
      error:
        kycStatusStr === 'pending'
          ? 'Your Aadhaar verification is pending Admin approval. You can post jobs once Admin approves your Aadhaar.'
          : 'Proper Aadhaar verification approved by Admin is mandatory before posting any job. Please upload your Aadhaar in Profile -> KYC Vault and get Admin approval.',
    };
  }
  var createCheck = evaluateSubscriptionServiceServer_(ws.spreadsheet, employer, session, 'postJobs');
  if (!createCheck.allowed) {
    return { ok: false, error: createCheck.reason };
  }

  var categories = ['shops', 'trades', 'delivery', 'cleaning', 'office'];
  var payUnits = ['hourly', 'daily', 'monthly', 'fixed'];
  var category = categories.indexOf(payload.category) >= 0 ? payload.category : 'shops';
  var wr = payload.wage_range || {};
  var period = payUnits.indexOf(wr.period || payload.payUnit) >= 0 ? (wr.period || payload.payUnit) : 'daily';
  var minW = Math.max(50, Math.min(500000, Math.round(Number(wr.min || payload.payAmount) || 500)));
  var maxW = Math.max(minW, Math.min(500000, Math.round(Number(wr.max || minW) || minW)));
  var wageRangeObj = {
    min: minW,
    max: maxW,
    period: period,
    label: clip_(wr.label || ('₹' + minW + (maxW > minW ? ' – ₹' + maxW : '') + ' / ' + period), 80),
  };

  var jobId = generateId_('job');
  var now = nowIso_();
  var fundEscrowNow = Boolean(payload.fundEscrowNow);
  var contactVisibility = payload.contactVisibility === 'public' ? 'public' : 'after_approval';
  var employerContactPhone = clip_(payload.employerContactPhone || employer.phone || employer.socialWhatsApp || '', 24);
  var workPhotos = sanitizeWorkPhotos_(payload.workPhotos);

  var newJobRecord = {
    id: jobId,
    employerId: session.uid,
    employerName: clip_(employer.displayName || 'Employer', 80),
    shopName: clip_(payload.shopName || employer.businessName || employer.displayName || 'Local Shop', 100),
    employerVerified: employerAadhaarOk,
    title: clip_(payload.title || '', 120),
    category: category,
    description: clip_(payload.description || '', 1500),
    payAmount: minW,
    payUnit: period,
    wageRangeJson: JSON.stringify(wageRangeObj),
    workersNeeded: Math.max(1, Math.min(50, Math.round(Number(payload.workersNeeded) || 1))),
    shiftTime: clip_(payload.shiftTime || 'Day Shift', 80),
    address: clip_(payload.address || '', 240),
    landmark: clip_(payload.landmark || '', 140),
    city: clip_(payload.city || getDefaultCity_(), 80),
    lat: Number(payload.lat) || getDefaultLat_(),
    lng: Number(payload.lng) || getDefaultLng_(),
    skillsJson: JSON.stringify(Array.isArray(payload.skills) ? payload.skills.slice(0, 8) : []),
    requiredQualificationsJson: JSON.stringify(
      Array.isArray(payload.requiredQualifications) ? payload.requiredQualifications.slice(0, 12) : []
    ),
    qualificationNote: clip_(payload.qualificationNote || '', 300),
    contactVisibility: contactVisibility,
    employerContactPhone: employerContactPhone,
    workPhotosJson: JSON.stringify(workPhotos),
    status: 'open',
    escrowStatus: fundEscrowNow ? 'funded' : 'unfunded',
    assignedWorkerId: '',
    assignedWorkerName: '',
    disputeReason: '',
    isPublic: true,
    extraJson: (payload.extra && typeof payload.extra === 'object') ? mergeSafeExtraJson_('', payload.extra) : '',
    createdAt: now,
    updatedAt: now,
  };
  appendRecord_(ws.spreadsheet, 'Jobs', newJobRecord);

  if (fundEscrowNow) {
    appendRecord_(ws.spreadsheet, 'Transactions', {
      id: generateId_('tx'),
      fromUid: session.uid,
      toUid: session.uid,
      participantIdsJson: JSON.stringify([session.uid]),
      jobId: jobId,
      type: 'escrow_lock',
      method: 'wallet',
      amount: minW,
      status: 'held',
      reference: 'ESC-' + jobId.slice(-6).toUpperCase(),
      label: clip_('Escrow locked for ' + payload.title, 140),
      createdAt: now,
      updatedAt: now,
    });
  }

  return { ok: true, jobId: jobId };
}

function handleUpdateJob_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var jobId = String(payload.jobId || '');
  var existing = findRecordByField_(ws.spreadsheet, 'Jobs', 'id', jobId);
  if (!existing) return { ok: false, error: 'Job not found.' };
  if (String(existing.employerId) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'Only the employer who posted this job can edit it.' };
  }

  var categories = ['shops', 'trades', 'delivery', 'cleaning', 'office'];
  var payUnits = ['hourly', 'daily', 'monthly', 'fixed'];
  var updates = { updatedAt: nowIso_() };

  if (payload.title !== undefined) updates.title = clip_(payload.title, 120);
  if (payload.shopName !== undefined) updates.shopName = clip_(payload.shopName, 100);
  if (payload.category !== undefined && categories.indexOf(payload.category) >= 0) {
    updates.category = payload.category;
  }
  if (payload.description !== undefined) updates.description = clip_(payload.description, 1500);
  if (payload.workersNeeded !== undefined) {
    var nextWorkersNeeded = Math.max(1, Math.min(50, Math.round(Number(payload.workersNeeded) || 1)));
    updates.workersNeeded = nextWorkersNeeded;
    var existingApps = readRecords_(ws.spreadsheet, 'Applications').filter(function (a) {
      return String(a.jobId) === jobId && (String(a.status) === 'accepted' || String(a.status) === 'completed');
    });
    var hiredSoFar = Math.max(existingApps.length, existing.assignedWorkerId ? 1 : 0);
    if (String(existing.status) === 'assigned' && nextWorkersNeeded > hiredSoFar) {
      updates.status = 'open';
      updates.isPublic = true;
    }
  }
  if (payload.shiftTime !== undefined) updates.shiftTime = clip_(payload.shiftTime, 80);
  if (payload.address !== undefined) updates.address = clip_(payload.address, 240);
  if (payload.landmark !== undefined) updates.landmark = clip_(payload.landmark, 140);
  if (payload.city !== undefined) updates.city = clip_(payload.city, 80);
  if (payload.lat !== undefined) updates.lat = Number(payload.lat) || Number(existing.lat) || getDefaultLat_();
  if (payload.lng !== undefined) updates.lng = Number(payload.lng) || Number(existing.lng) || getDefaultLng_();
  if (payload.skills !== undefined && Array.isArray(payload.skills)) {
    updates.skillsJson = JSON.stringify(payload.skills.slice(0, 8).map(function (s) { return clip_(s, 60); }));
  }
  if (payload.requiredQualifications !== undefined && Array.isArray(payload.requiredQualifications)) {
    updates.requiredQualificationsJson = JSON.stringify(payload.requiredQualifications.slice(0, 12));
  }
  if (payload.qualificationNote !== undefined) {
    updates.qualificationNote = clip_(payload.qualificationNote || '', 300);
  }
  if (payload.contactVisibility !== undefined) {
    updates.contactVisibility = payload.contactVisibility === 'public' ? 'public' : 'after_approval';
  }
  if (payload.employerContactPhone !== undefined) {
    updates.employerContactPhone = clip_(payload.employerContactPhone, 24);
  }
  if (payload.workPhotos !== undefined) {
    updates.workPhotosJson = JSON.stringify(sanitizeWorkPhotos_(payload.workPhotos));
  }
  if (payload.wage_range || payload.payAmount !== undefined) {
    var wr = payload.wage_range || {};
    var period = payUnits.indexOf(wr.period || payload.payUnit) >= 0
      ? (wr.period || payload.payUnit)
      : String(existing.payUnit || 'daily');
    var minW = Math.max(50, Math.min(500000, Math.round(Number(wr.min || payload.payAmount || existing.payAmount) || 500)));
    var maxW = Math.max(minW, Math.min(500000, Math.round(Number(wr.max || minW) || minW)));
    updates.payAmount = minW;
    updates.payUnit = period;
    updates.wageRangeJson = JSON.stringify({
      min: minW,
      max: maxW,
      period: period,
      label: clip_(wr.label || ('₹' + minW + (maxW > minW ? ' – ₹' + maxW : '') + ' / ' + period), 80),
    });
  }
  if (payload.extra && typeof payload.extra === 'object') {
    updates.extraJson = mergeSafeExtraJson_(existing.extraJson, payload.extra);
  }

  updateRowByField_(ws.spreadsheet, 'Jobs', 'id', jobId, updates);
  var updated = findRecordByField_(ws.spreadsheet, 'Jobs', 'id', jobId);
  return { ok: true, job: updated ? parseJobRow_(updated) : null };
}

function handleDeleteJob_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var jobId = String(payload.jobId || '');
  var existing = findRecordByField_(ws.spreadsheet, 'Jobs', 'id', jobId);
  if (!existing) return { ok: false, error: 'Job not found.' };
  if (String(existing.employerId) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'Only the employer or admin can delete this job.' };
  }
  if ((String(existing.escrowStatus) === 'disputed' || String(existing.status) === 'assigned') && !session.isAdmin) {
    return { ok: false, error: 'Cannot delete an assigned or disputed job. Complete or resolve escrow first.' };
  }
  deleteRowByField_(ws.spreadsheet, 'Jobs', 'id', jobId);
  return { ok: true };
}

function handleToggleJobStatus_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var jobId = String(payload.jobId || '');
  var existing = findRecordByField_(ws.spreadsheet, 'Jobs', 'id', jobId);
  if (!existing) return { ok: false, error: 'Job not found.' };
  if (String(existing.employerId) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'Only the employer can pause or reopen this job.' };
  }
  var nextStatus = payload.status === 'paused' ? 'paused' : 'open';
  updateRowByField_(ws.spreadsheet, 'Jobs', 'id', jobId, {
    status: nextStatus,
    isPublic: nextStatus === 'open',
    updatedAt: nowIso_(),
  });
  return { ok: true, status: nextStatus };
}

function handleSeedSampleJobs_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var employer = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  var centerLat = Number(payload && payload.center && payload.center.lat) || getDefaultLat_();
  var centerLng = Number(payload && payload.center && payload.center.lng) || getDefaultLng_();
  var now = nowIso_();

  var samples = [
    {
      title: 'Counter Sales & Stock Helper',
      shopName: 'Shree Sai Electronics & Repairs',
      category: 'shops',
      description: 'Assist walk-in customers with accessories, maintain shelf inventory, and help with evening billing counter tally.',
      min: 750, max: 950, period: 'daily', label: '₹750 – ₹950 / Daily',
      workersNeeded: 2, shiftTime: '10:00 AM - 7:30 PM',
      address: 'Shop 14, Main Market Road, Ganj', landmark: 'Near Bus Stand Chowk', city: 'Betul, Madhya Pradesh',
      dLat: 0.004, dLng: 0.006, skills: ['Customer Service', 'Hindi & English', 'Inventory'],
    },
    {
      title: 'Split AC Servicing & Wiring Check',
      shopName: 'Satpura Home Cooling Services',
      category: 'trades',
      description: 'Routine foam jet servicing and voltage stabilizer check for two 1.5-ton split AC units at a ground-floor clinic.',
      min: 1200, max: 1600, period: 'fixed', label: '₹1,200 – ₹1,600 / Fixed',
      workersNeeded: 1, shiftTime: '11:00 AM - 3:00 PM',
      address: 'B-12 Commercial Plaza, Kothi Bazar', landmark: 'Near District Hospital Road', city: 'Betul, Madhya Pradesh',
      dLat: -0.006, dLng: 0.008, skills: ['AC Repair', 'Electrical', 'Own Toolkit'],
    },
    {
      title: 'Local Grocery & Parcel Delivery Rider',
      shopName: 'Apna Fresh Mart Betul',
      category: 'delivery',
      description: 'Deliver pre-packed grocery crates within a 5 km radius on two-wheeler. Fuel allowance included.',
      min: 850, max: 1150, period: 'daily', label: '₹850 – ₹1,150 / Daily',
      workersNeeded: 3, shiftTime: '8:00 AM - 4:00 PM',
      address: 'Plot 7, Sadar Bazar Main Road', landmark: 'Next to State Bank ATM', city: 'Betul, Madhya Pradesh',
      dLat: 0.009, dLng: -0.007, skills: ['Two-Wheeler', 'Map Navigation', 'Punctual'],
    },
    {
      title: 'Clinic & Office Deep Cleaning Staff',
      shopName: 'SparkleCare Facility Services',
      category: 'cleaning',
      description: 'Morning sanitization, floor mopping, glass wiping, and restroom disinfection for a dental clinic. Supplies provided.',
      min: 250, max: 350, period: 'hourly', label: '₹250 – ₹350 / Hourly',
      workersNeeded: 2, shiftTime: '7:00 AM - 11:00 AM',
      address: 'C-18 Health Enclave, Civil Lines', landmark: 'Behind Collectorate Road', city: 'Betul, Madhya Pradesh',
      dLat: 0.002, dLng: -0.006, skills: ['Sanitization', 'Housekeeping', 'Floor Care'],
    },
    {
      title: 'Full-Time Billing & Tally Data Entry',
      shopName: 'Navkar Logistics & Traders Pvt. Ltd.',
      category: 'office',
      description: 'Enter daily dispatch invoices into Tally Prime, verify GST challans, and coordinate parcel manifests.',
      min: 16000, max: 21000, period: 'monthly', label: '₹16,000 – ₹21,000 / Monthly',
      workersNeeded: 1, shiftTime: '9:30 AM - 5:30 PM',
      address: '2nd Floor, Tikari Business Square', landmark: 'Near Railway Station Road', city: 'Betul, Madhya Pradesh',
      dLat: -0.004, dLng: -0.010, skills: ['Tally Prime', 'Excel', 'GST Invoicing'],
    },
  ];

  var newJobRows = [];
  for (var i = 0; i < samples.length; i++) {
    var s = samples[i];
    newJobRows.push({
      id: generateId_('job'),
      employerId: session.uid,
      employerName: clip_((employer && employer.displayName) || 'Work Workers Host', 80),
      shopName: s.shopName,
      employerVerified: Boolean(employer && String(employer.verificationStatus) === 'verified'),
      title: s.title,
      category: s.category,
      description: s.description,
      payAmount: s.min,
      payUnit: s.period,
      wageRangeJson: JSON.stringify({ min: s.min, max: s.max, period: s.period, label: s.label }),
      workersNeeded: s.workersNeeded,
      shiftTime: s.shiftTime,
      address: s.address,
      landmark: s.landmark,
      city: s.city,
      lat: Number((centerLat + s.dLat).toFixed(6)),
      lng: Number((centerLng + s.dLng).toFixed(6)),
      skillsJson: JSON.stringify(s.skills),
      status: 'open',
      escrowStatus: 'funded',
      assignedWorkerId: '',
      assignedWorkerName: '',
      disputeReason: '',
      isPublic: true,
      createdAt: now,
      updatedAt: now,
    });
  }
  appendRecordsBatch_(ws.spreadsheet, 'Jobs', newJobRows);
  return { ok: true, count: samples.length };
}

function isWorkerSubscriptionActive_(userRow, graceDays) {
  if (!userRow) return false;
  if (String(userRow.subscriptionStatus || 'none') !== 'active') return false;
  var expRaw = String(userRow.subscriptionExpiresAt || '').trim();
  if (!expRaw) return true;
  var expMs = Date.parse(expRaw);
  if (isNaN(expMs)) return true;
  var endAdjusted = /^\d{4}-\d{2}-\d{2}$/.test(expRaw) ? expMs + (24 * 60 * 60 * 1000 - 1000) : expMs;
  var graceMs = Math.max(0, Number(graceDays) || 0) * 24 * 60 * 60 * 1000;
  return Date.now() <= (endAdjusted + graceMs);
}

function resolveDefaultSubscriptionControlServer_() {
  return {
    masterEnabled: true,
    requireKycWithSubscription: true,
    gracePeriodDays: 0,
    roles: {
      worker: { enabled: true, lockedServices: { applyJobs: true, postJobs: false } },
      employee: { enabled: true, lockedServices: { applyJobs: true, postJobs: false } },
      shop_owner: { enabled: false, lockedServices: { applyJobs: false, postJobs: true } },
      contractor: { enabled: false, lockedServices: { applyJobs: false, postJobs: true } },
      freelancer: { enabled: false, lockedServices: { applyJobs: true, postJobs: true } },
    },
  };
}

function isWorkerAadhaarKycVerifiedServer_(userRow, spreadsheet) {
  if (!userRow) return false;
  var email = normalizeEmail_(userRow.email || '');
  if (email && (isPrimeAdminEmail_(email) || (spreadsheet && isAdminEmail_(email, spreadsheet)))) {
    return true;
  }
  if (String(userRow.verificationStatus || 'unverified') !== 'verified') {
    return false;
  }
  if (String(userRow.idType || '') === 'aadhaar') return true;
  if (String(userRow.aadhaarMasked || '').trim().length > 0) return true;
  if (String(userRow.aadhaarFrontUrl || '').trim().length > 0) return true;
  if (String(userRow.aadhaarFrontFileId || '').trim().length > 0) return true;
  if (String(userRow.aadhaarBackUrl || '').trim().length > 0) return true;
  var docs = safeJson_(userRow.kycDocumentsJson, []);
  if (Array.isArray(docs)) {
    for (var i = 0; i < docs.length; i++) {
      if (docs[i] && String(docs[i].docType || '') === 'aadhaar') return true;
    }
  }
  return false;
}

function evaluateSubscriptionServiceServer_(spreadsheet, userRow, session, serviceKey) {
  if (session && session.isAdmin) {
    return { allowed: true, reason: '' };
  }
  var aadhaarVerified = serviceKey === 'applyJobs'
    ? isWorkerAadhaarKycVerifiedServer_(userRow, spreadsheet)
    : false;
  if (serviceKey === 'applyJobs' && !aadhaarVerified) {
    var kycStat = String((userRow && userRow.verificationStatus) || 'unverified');
    return {
      allowed: false,
      reason: kycStat === 'pending'
        ? 'Your Aadhaar KYC verification is under Admin review. You can apply once Admin approves your Aadhaar.'
        : 'Minimum Aadhaar KYC verification is mandatory before applying for any job. Submit your Aadhaar in Profile -> KYC Vault and get Admin approval.',
    };
  }

  var pubCfg = getPublicConfigMap_(spreadsheet);
  var defaults = resolveDefaultSubscriptionControlServer_();
  var parsed = safeJson_(pubCfg.COMMERCE_SUBSCRIPTION_CONTROL_JSON, null);
  var masterEnabled = (parsed && typeof parsed.masterEnabled === 'boolean')
    ? parsed.masterEnabled
    : defaults.masterEnabled;
  var requireKyc = (parsed && typeof parsed.requireKycWithSubscription === 'boolean')
    ? parsed.requireKycWithSubscription
    : defaults.requireKycWithSubscription;
  var graceDays = (parsed && parsed.gracePeriodDays !== undefined)
    ? Math.max(0, Math.min(30, Number(parsed.gracePeriodDays) || 0))
    : defaults.gracePeriodDays;

  // When Admin toggles Master Subscription Control OFF (Free Access Mode), unlock subscription-only services while preserving mandatory Aadhaar KYC for applyJobs
  if (!masterEnabled) {
    return { allowed: true, reason: '' };
  }

  var identity = String((userRow && userRow.networkIdentity) || '').trim();
  if (['worker', 'employee', 'shop_owner', 'contractor', 'freelancer'].indexOf(identity) < 0) {
    var legacyRole = String((userRow && userRow.role) || '');
    identity = legacyRole === 'employer' ? 'shop_owner' : (legacyRole === 'both' ? 'contractor' : 'worker');
  }

  var defRole = defaults.roles[identity] || defaults.roles.worker;
  var incRole = parsed && parsed.roles && parsed.roles[identity] ? parsed.roles[identity] : null;
  var roleEnabled = (incRole && typeof incRole.enabled === 'boolean') ? incRole.enabled : defRole.enabled;
  var lockedMap = (incRole && incRole.lockedServices) || defRole.lockedServices || {};
  var serviceLocked = Boolean(roleEnabled && lockedMap[serviceKey]);

  var kycApproved = serviceKey === 'applyJobs'
    ? aadhaarVerified
    : (!requireKyc || (String((userRow && userRow.verificationStatus) || 'unverified') === 'verified'));
  var subActive = !serviceLocked || isWorkerSubscriptionActive_(userRow, graceDays);

  if (kycApproved && subActive) {
    return { allowed: true, reason: '' };
  }
  if (!kycApproved && !subActive) {
    return {
      allowed: false,
      reason: 'Both Registration KYC Approval and an Active Pro Membership are required before using this service.',
    };
  }
  if (!kycApproved) {
    return {
      allowed: false,
      reason: 'Registration KYC verification must be approved by Admin before continuing.',
    };
  }
  var customMsg = (incRole && typeof incRole.customLockMessage === 'string' && incRole.customLockMessage.trim())
    ? incRole.customLockMessage.trim()
    : 'An Active Pro Membership (Admin-approved) is required for this service.';
  return { allowed: false, reason: customMsg };
}

function computeWalletAvailableForUid_(spreadsheet, uid, excludeRequestId) {
  var txs = readRecords_(spreadsheet, 'Transactions');
  var avail = 0;
  var existingRefRefs = {};
  for (var i = 0; i < txs.length; i++) {
    var t = txs[i];
    var amt = Number(t.amount) || 0;
    var type = String(t.type || '');
    var fromU = String(t.fromUid || '');
    var toU = String(t.toUid || '');
    if (type === 'deposit' && toU === uid) avail += amt;
    else if (type === 'withdrawal' && fromU === uid) avail -= amt;
    else if (type === 'escrow_lock' && fromU === uid) avail -= amt;
    else if (type === 'escrow_refund' && toU === uid) avail += amt;
    else if (type === 'escrow_release' && toU === uid) avail += amt;
    else if (type === 'referral_commission' && toU === uid) {
      avail += amt;
      if (t.reference) existingRefRefs[String(t.reference).toUpperCase()] = true;
    }
    else if (type === 'platform_fee' && fromU === uid) avail -= amt;
    else if (type === 'admin_credit' && toU === uid) avail += amt;
    else if (type === 'admin_debit' && fromU === uid) avail -= amt;
    else if (type === 'admin_payout' && fromU === uid && toU !== uid) avail -= amt;
  }
  // Reconcile any Referral_Commissions rows missing a matching Transactions row
  var comms = readRecords_(spreadsheet, 'Referral_Commissions');
  for (var ci = 0; ci < comms.length; ci++) {
    var c = comms[ci];
    var isBuyer = String(c.recipientRole || '') === 'referred_buyer' || Number(c.referralLevel) === 0;
    var beneficiary = isBuyer ? String(c.referredUid || '') : String(c.referrerUid || '');
    if (beneficiary !== uid) continue;
    var cAmt = Number(c.commissionAmount) || 0;
    if (cAmt <= 0) continue;
    var cLvl = Number(c.referralLevel) === 2 ? 2 : (Number(c.referralLevel) === 3 ? 3 : 1);
    var expectedRef = isBuyer
      ? ('REF-BUYER-' + String(c.paymentRequestId || c.id || '').slice(-6).toUpperCase())
      : ('REF-L' + cLvl + '-' + String(c.paymentRequestId || c.id || '').slice(-6).toUpperCase());
    if (!existingRefRefs[expectedRef]) {
      avail += cAmt;
    }
  }
  // Hold funds for currently pending withdrawal requests (excluding the one being settled)
  var payReqs = readRecords_(spreadsheet, 'Payment_Requests');
  for (var pr = 0; pr < payReqs.length; pr++) {
    var r = payReqs[pr];
    if (
      String(r.uid || '') === uid &&
      String(r.purpose || '') === 'withdrawal_request' &&
      String(r.status || '') === 'pending' &&
      (!excludeRequestId || String(r.id || '') !== String(excludeRequestId))
    ) {
      avail -= Math.max(0, Number(r.finalAmount) || 0);
    }
  }
  return Math.max(0, Math.round(avail * 100) / 100);
}

function handleApplyJob_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var job = findRecordByField_(ws.spreadsheet, 'Jobs', 'id', String(payload.jobId || ''));
  if (!job || String(job.status) !== 'open') {
    return { ok: false, error: 'This job is no longer open.' };
  }
  if (String(job.employerId) === session.uid && !session.isAdmin) {
    return { ok: false, error: 'You cannot apply to your own job.' };
  }
  var worker = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  if (!worker) {
    return { ok: false, error: 'Profile record not found.' };
  }

  var elig = evaluateSubscriptionServiceServer_(ws.spreadsheet, worker, session, 'applyJobs');
  if (!elig.allowed) {
    return { ok: false, error: elig.reason };
  }

  // Prevent duplicate active applications from same worker on same job
  var existingApps = readRecords_(ws.spreadsheet, 'Applications');
  for (var ai = 0; ai < existingApps.length; ai++) {
    var ap = existingApps[ai];
    if (
      String(ap.jobId) === String(job.id) &&
      String(ap.workerId) === session.uid &&
      (String(ap.status) === 'pending' || String(ap.status) === 'accepted')
    ) {
      return { ok: false, error: 'You have already applied to this job.' };
    }
  }

  var now = nowIso_();
  var appId = generateId_('app');
  var workerPhone = clip_(
    payload.workerPhone || (worker && (worker.phone || worker.socialWhatsApp)) || '',
    24
  );
  if (payload.workerPhone && worker && !String(worker.phone || '').trim()) {
    updateRowByField_(ws.spreadsheet, 'Users', 'uid', session.uid, {
      phone: workerPhone,
      updatedAt: now,
    });
  }

  var newAppRec = {
    id: appId,
    jobId: String(job.id),
    jobTitle: clip_(job.title, 120),
    employerId: String(job.employerId),
    workerId: session.uid,
    workerName: clip_((worker && worker.displayName) || 'Worker', 80),
    workerVerified: Boolean(worker && String(worker.verificationStatus) === 'verified'),
    workerPhone: workerPhone,
    note: clip_(payload.note || 'Ready to start on time.', 400),
    eta: clip_(payload.eta || '30 mins', 60),
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  appendRecord_(ws.spreadsheet, 'Applications', newAppRec);

  createNotification_(ws.spreadsheet, {
    recipientUid: String(job.employerId),
    senderUid: session.uid,
    type: 'job_accepted',
    title: 'New worker applied for your job',
    message: ((worker && worker.displayName) || 'A worker') + ' applied for "' + job.title + '" (ETA: ' + (payload.eta || '30 mins') + '). Open My Work to inspect their history & mobile number.',
    targetView: 'my_work',
    jobId: String(job.id),
  });
  return { ok: true, applicationId: appId, application: parseAppRow_(newAppRec) };
}

function handleWithdrawApplication_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var appId = String(payload.applicationId || '');
  var app = findRecordByField_(ws.spreadsheet, 'Applications', 'id', appId);
  if (!app) return { ok: false, error: 'Application not found.' };
  if (String(app.workerId) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'You can only withdraw your own application.' };
  }
  if (String(app.status) !== 'pending' && !session.isAdmin) {
    return { ok: false, error: 'Only pending applications can be withdrawn.' };
  }
  deleteRowByField_(ws.spreadsheet, 'Applications', 'id', appId);
  return { ok: true };
}

function handleConfirmHire_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var job = findRecordByField_(ws.spreadsheet, 'Jobs', 'id', String(payload.jobId || ''));
  var app = findRecordByField_(ws.spreadsheet, 'Applications', 'id', String(payload.applicationId || ''));
  if (!job || !app) return { ok: false, error: 'Job or application not found.' };
  if (String(job.employerId) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'Only the employer can confirm a hire.' };
  }
  var workerRow = findRecordByField_(ws.spreadsheet, 'Users', 'uid', String(app.workerId));
  if (!isWorkerAadhaarKycVerifiedServer_(workerRow, ws.spreadsheet)) {
    return {
      ok: false,
      error: (String(app.workerName || 'Worker')) + ' does not have verified Aadhaar KYC. Minimum Aadhaar KYC verification is mandatory before hiring.',
    };
  }

  var pubCfg = getPublicConfigMap_(ws.spreadsheet);
  var chargesEnabled =
    String(pubCfg.COMMERCE_ENABLE_JOB_FEES !== undefined ? pubCfg.COMMERCE_ENABLE_JOB_FEES : 'true').toLowerCase() !== 'false' &&
    payload.enableJobFees !== false;
  var feePctRaw =
    pubCfg.COMMERCE_JOB_FEE_PCT !== undefined && pubCfg.COMMERCE_JOB_FEE_PCT !== ''
      ? Number(pubCfg.COMMERCE_JOB_FEE_PCT)
      : Number(payload.jobAcceptanceFeePercent !== undefined ? payload.jobAcceptanceFeePercent : 2);
  var feePct = chargesEnabled ? Math.min(50, Math.max(0, isNaN(feePctRaw) ? 2 : feePctRaw)) : 0;
  var feeAmount = chargesEnabled && feePct > 0 ? Math.round((((Number(job.payAmount) || 0) * feePct) / 100) * 100) / 100 : 0;
  var workerAvail = computeWalletAvailableForUid_(ws.spreadsheet, String(app.workerId));

  if (chargesEnabled && feeAmount > 0 && workerAvail < feeAmount) {
    createNotification_(ws.spreadsheet, {
      recipientUid: String(app.workerId),
      senderUid: session.uid,
      type: 'payment_released',
      title: 'Low Wallet Balance — Job Acceptance Blocked',
      message: job.shopName + ' tried to accept you for "' + job.title + '" (₹' + job.payAmount + '), which needs a ₹' + feeAmount.toFixed(2) + ' (' + feePct + '%) wallet acceptance fee, but your balance is ₹' + workerAvail.toFixed(2) + '. Add funds to your Wallet right away!',
      targetView: 'wallet',
      jobId: String(job.id),
    });
    SpreadsheetApp.flush();
    bumpDataVersion_();
    return {
      ok: false,
      insufficientWorkerBalance: true,
      error: (String(app.workerName || 'Worker')) + "'s wallet balance is ₹" + workerAvail.toFixed(2) + ', which is below the ₹' + feeAmount.toFixed(2) + ' (' + feePct + '%) job acceptance fee. We sent an urgent wallet top-up alert to the worker.',
    };
  }

  var now = nowIso_();
  var pinRaw = String(payload.checkInPin || '').replace(/[^0-9]/g, '').slice(0, 4);
  var checkInPin = pinRaw.length === 4 ? pinRaw : String(1000 + Math.floor(Math.random() * 9000));
  var payoutRaw = String(payload.payoutPin || '').replace(/[^0-9]/g, '').slice(0, 4);
  var payoutPin = payoutRaw.length === 4 ? payoutRaw : String(1000 + Math.floor(Math.random() * 9000));
  if (payoutPin === checkInPin) {
    payoutPin = String(1000 + ((Number(payoutPin) + 1379) % 9000));
  }
  var checkInToken = clip_(payload.checkInToken || ('RM1|CHK|' + String(job.id) + '|' + String(app.workerId) + '|' + checkInPin + '|' + generateId_('c').slice(-6).toUpperCase()), 180);
  var payoutToken = clip_(payload.payoutToken || ('RM1|PAY|' + String(job.id) + '|' + String(job.employerId) + '|' + payoutPin + '|' + generateId_('p').slice(-6).toUpperCase()), 180);
  updateRowByField_(ws.spreadsheet, 'Applications', 'id', String(app.id), {
    status: 'accepted',
    updatedAt: now,
  });

  var jobExtra = safeJson_(job.extraJson, {});
  var existingExtraWorkerIds = Array.isArray(jobExtra && jobExtra.assignedWorkerIds)
    ? jobExtra.assignedWorkerIds.map(function (id) { return String(id || '').trim(); }).filter(Boolean)
    : [];
  var acceptedJobApps = readRecords_(ws.spreadsheet, 'Applications').filter(function (a) {
    return String(a.jobId) === String(job.id) && (String(a.status) === 'accepted' || String(a.status) === 'completed');
  });
  var hiredMap = {};
  var hiredWorkerIds = [];
  var addHiredId = function (uidVal) {
    var clean = String(uidVal || '').trim();
    if (clean && !hiredMap[clean]) {
      hiredMap[clean] = true;
      hiredWorkerIds.push(clean);
    }
  };
  for (var ei = 0; ei < existingExtraWorkerIds.length; ei++) addHiredId(existingExtraWorkerIds[ei]);
  if (job.assignedWorkerId) addHiredId(job.assignedWorkerId);
  for (var ai = 0; ai < acceptedJobApps.length; ai++) addHiredId(acceptedJobApps[ai].workerId);
  addHiredId(app.workerId);

  var jobWorkersNeeded = Math.max(1, Number(job.workersNeeded) || 1);
  var hiredCount = hiredWorkerIds.length;
  var allSlotsFilled = hiredCount >= jobWorkersNeeded;
  var nextJobStatus = allSlotsFilled ? 'assigned' : 'open';
  var nextIsPublic = !allSlotsFilled;
  var displayAssignedName = (jobWorkersNeeded > 1 && hiredCount > 1)
    ? clip_(String(app.workerName || 'Worker') + ' (' + hiredCount + '/' + jobWorkersNeeded + ' hired)', 80)
    : clip_(app.workerName, 80);

  var nextEscrowStatus = String(job.escrowStatus) === 'funded' ? 'funded' : (chargesEnabled ? 'funded' : 'waived');
  updateRowByField_(ws.spreadsheet, 'Jobs', 'id', String(job.id), {
    status: nextJobStatus,
    isPublic: nextIsPublic,
    escrowStatus: nextEscrowStatus,
    assignedWorkerId: String(app.workerId),
    assignedWorkerName: displayAssignedName,
    extraJson: mergeSafeExtraJson_(job.extraJson, { assignedWorkerIds: hiredWorkerIds }),
    checkInPin: checkInPin,
    checkInToken: checkInToken,
    payoutPin: payoutPin,
    payoutToken: payoutToken,
    updatedAt: now,
  });

  if (chargesEnabled && String(job.escrowStatus) !== 'funded') {
    var participants = String(job.employerId) === String(app.workerId)
      ? [String(job.employerId)]
      : [String(job.employerId), String(app.workerId)];
    appendRecord_(ws.spreadsheet, 'Transactions', {
      id: generateId_('tx'),
      fromUid: String(job.employerId),
      toUid: String(app.workerId),
      participantIdsJson: JSON.stringify(participants),
      jobId: String(job.id),
      type: 'escrow_lock',
      method: 'wallet',
      amount: Number(job.payAmount) || 0,
      status: 'held',
      reference: 'ESC-' + String(job.id).slice(-6).toUpperCase(),
      label: clip_('Escrow reserved for ' + job.title, 140),
      createdAt: now,
      updatedAt: now,
    });
  }

  if (feeAmount > 0) {
    appendRecord_(ws.spreadsheet, 'Transactions', {
      id: generateId_('tx'),
      fromUid: String(app.workerId),
      toUid: 'platform_fee',
      participantIdsJson: JSON.stringify([String(app.workerId)]),
      jobId: String(job.id),
      type: 'platform_fee',
      method: 'wallet',
      amount: feeAmount,
      status: 'completed',
      reference: 'FEE-' + String(job.id).slice(-6).toUpperCase(),
      label: clip_(feePct + '% job acceptance fee for ' + job.title + ' (₹' + job.payAmount + ')', 140),
      createdAt: now,
      updatedAt: now,
    });
  }

  updateRowByField_(ws.spreadsheet, 'Users', 'uid', String(job.employerId), {
    lastWorkAt: now,
    updatedAt: now,
  });

  createNotification_(ws.spreadsheet, {
    recipientUid: String(app.workerId),
    senderUid: session.uid,
    type: 'hire_confirmed',
    title: 'Job confirmed — Escrow protected',
    message: job.shopName + ' confirmed you for "' + job.title + '".' + (feeAmount > 0 ? (' ₹' + feeAmount.toFixed(2) + ' (' + feePct + '%) wallet acceptance fee deducted.') : '') + ' Show your Arrival QR or PIN ' + checkInPin + ' upon arrival.',
    targetView: 'my_work',
    jobId: String(job.id),
  });
  return {
    ok: true,
    checkInPin: checkInPin,
    checkInToken: checkInToken,
    payoutPin: payoutPin,
    payoutToken: payoutToken,
  };
}

function handleVerifyCheckIn_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var job = findRecordByField_(ws.spreadsheet, 'Jobs', 'id', String(payload.jobId || ''));
  if (!job) return { ok: false, error: 'Job not found.' };
  if (String(job.employerId) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'Only the employer can verify shift check-in.' };
  }
  var entered = String(payload.enteredPin || '').replace(/[^0-9]/g, '').slice(0, 4);
  var stored = String(job.checkInPin || payload.expectedPin || '').replace(/[^0-9]/g, '').slice(0, 4);
  if (entered.length !== 4 || (stored.length === 4 && entered !== stored)) {
    return { ok: false, error: 'Incorrect 4-digit Shift Check-In PIN.' };
  }
  var now = nowIso_();
  updateRowByField_(ws.spreadsheet, 'Jobs', 'id', String(job.id), {
    status: 'in_progress',
    checkInPin: stored || entered,
    checkInToken: clip_(payload.checkInToken || job.checkInToken || '', 180),
    checkedInAt: now,
    updatedAt: now,
  });
  if (job.assignedWorkerId) {
    updateRowByField_(ws.spreadsheet, 'Users', 'uid', String(job.assignedWorkerId), {
      lastWorkAt: now,
      updatedAt: now,
    });
    createNotification_(ws.spreadsheet, {
      recipientUid: String(job.assignedWorkerId),
      senderUid: session.uid,
      type: 'hire_confirmed',
      title: 'Shift Check-In Verified — Work Started',
      message: job.shopName + ' verified your arrival QR/PIN for "' + job.title + '". Your shift is now In Progress.',
      targetView: 'my_work',
      jobId: String(job.id),
    });
  }
  return { ok: true, checkedInAt: now };
}

function handleVerifyPayout_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var job = findRecordByField_(ws.spreadsheet, 'Jobs', 'id', String(payload.jobId || ''));
  if (!job) return { ok: false, error: 'Job not found.' };
  if (String(job.assignedWorkerId) !== session.uid && String(job.employerId) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'Only the assigned worker can verify the employer payout pass.' };
  }
  var entered = String(payload.enteredPin || '').replace(/[^0-9]/g, '').slice(0, 4);
  var stored = String(job.payoutPin || payload.expectedPin || '').replace(/[^0-9]/g, '').slice(0, 4);
  if (entered.length !== 4 || (stored.length === 4 && entered !== stored)) {
    return { ok: false, error: 'Incorrect 4-digit Employer Payout PIN.' };
  }
  var now = nowIso_();
  updateRowByField_(ws.spreadsheet, 'Jobs', 'id', String(job.id), {
    payoutPin: stored || entered,
    payoutToken: clip_(payload.payoutToken || job.payoutToken || '', 180),
    payoutVerifiedAt: now,
    updatedAt: now,
  });
  if (job.employerId) {
    createNotification_(ws.spreadsheet, {
      recipientUid: String(job.employerId),
      senderUid: session.uid,
      type: 'hire_confirmed',
      title: 'Employer Payout Pass Verified',
      message: (job.assignedWorkerName || 'Worker') + ' verified your Employer Payout QR/PIN for "' + job.title + '". Safe to finalize completion.',
      targetView: 'my_work',
      jobId: String(job.id),
    });
  }
  return { ok: true, payoutVerifiedAt: now };
}

function handleSendJobInvite_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var job = findRecordByField_(ws.spreadsheet, 'Jobs', 'id', String(payload.jobId || ''));
  var workerUid = String(payload.workerUid || '');
  if (!job || !workerUid) return { ok: false, error: 'Job and worker are required.' };
  if (String(job.employerId) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'You can only invite workers to your own open jobs.' };
  }
  var note = clip_(payload.note || '', 240);
  createNotification_(ws.spreadsheet, {
    recipientUid: workerUid,
    senderUid: session.uid,
    type: 'job_invite',
    title: 'Job Invite from ' + job.shopName,
    message: job.employerName + ' invited you to apply for "' + job.title + '" (' + job.city + ').' + (note ? ' Note: ' + note : ''),
    targetView: 'explore',
    jobId: String(job.id),
  });
  return { ok: true };
}

function handleCompleteJob_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var job = findRecordByField_(ws.spreadsheet, 'Jobs', 'id', String(payload.jobId || ''));
  if (!job) return { ok: false, error: 'Job not found.' };
  if (String(job.employerId) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'Only the employer can release escrow.' };
  }

  var workerId = String(job.assignedWorkerId || payload.workerId || '');
  if (!workerId) return { ok: false, error: 'No assigned worker found.' };
  var now = nowIso_();
  var baseWage = Math.max(0, Number(job.payAmount) || 0);
  var rawAdj = Number(payload.finalAdjustmentAmount || 0);
  var adjustment = isNaN(rawAdj) ? 0 : Math.max(-baseWage, Math.min(500000, Math.round(rawAdj)));
  var adjustmentNote = clip_(payload.finalAdjustmentNote || '', 120);
  var finalTotalPaid = Math.max(0, baseWage + adjustment);
  var receiptId = clip_(
    payload.completedReceiptId || ('RM-' + String(job.id).replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase()),
    32
  );

  updateRowByField_(ws.spreadsheet, 'Jobs', 'id', String(job.id), {
    status: 'completed',
    escrowStatus: 'released',
    completedAt: now,
    finalAdjustmentAmount: adjustment,
    finalAdjustmentNote: adjustmentNote,
    finalTotalPaid: finalTotalPaid,
    completedReceiptId: receiptId,
    updatedAt: now,
  });
  if (payload.applicationId) {
    updateRowByField_(ws.spreadsheet, 'Applications', 'id', String(payload.applicationId), {
      status: 'completed',
      updatedAt: now,
    });
  }
  if (payload.heldTxId) {
    updateRowByField_(ws.spreadsheet, 'Transactions', 'id', String(payload.heldTxId), {
      status: 'completed',
      updatedAt: now,
    });
  }

  var participants = String(job.employerId) === workerId
    ? [String(job.employerId)]
    : [String(job.employerId), workerId];

  appendRecord_(ws.spreadsheet, 'Transactions', {
    id: generateId_('tx'),
    fromUid: String(job.employerId),
    toUid: workerId,
    participantIdsJson: JSON.stringify(participants),
    jobId: String(job.id),
    type: 'escrow_release',
    method: 'wallet',
    amount: finalTotalPaid,
    status: 'completed',
    reference: receiptId,
    label: clip_(
      adjustment !== 0
        ? ('Payout released for ' + job.title + ' (incl. ' + (adjustment > 0 ? '+' : '-') + '₹' + Math.abs(adjustment) + ' ' + (adjustmentNote || 'adj') + ')')
        : ('Payout released for ' + job.title),
      140
    ),
    createdAt: now,
    updatedAt: now,
  });

  updateRowByField_(ws.spreadsheet, 'Users', 'uid', workerId, {
    lastWorkAt: now,
    updatedAt: now,
  });
  if (String(job.employerId) !== workerId) {
    updateRowByField_(ws.spreadsheet, 'Users', 'uid', String(job.employerId), {
      lastWorkAt: now,
      updatedAt: now,
    });
  }

  createNotification_(ws.spreadsheet, {
    recipientUid: workerId,
    senderUid: session.uid,
    type: 'payment_released',
    title: 'Payment credited to your wallet',
    message: '₹' + finalTotalPaid + ' released for "' + job.title + '" (Receipt #' + receiptId + '). Download receipt & rate ' + job.shopName + '.',
    targetView: 'wallet',
    jobId: String(job.id),
  });
  return { ok: true, finalTotalPaid: finalTotalPaid, completedReceiptId: receiptId };
}

function handleRaiseDispute_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var job = findRecordByField_(ws.spreadsheet, 'Jobs', 'id', String(payload.jobId || ''));
  if (!job) return { ok: false, error: 'Job not found.' };
  if (String(job.employerId) !== session.uid && String(job.assignedWorkerId) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'Only job participants can raise a dispute.' };
  }
  var now = nowIso_();
  updateRowByField_(ws.spreadsheet, 'Jobs', 'id', String(job.id), {
    escrowStatus: 'disputed',
    disputeReason: clip_(payload.reason || 'Dispute raised.', 400),
    updatedAt: now,
  });
  if (payload.heldTxId) {
    updateRowByField_(ws.spreadsheet, 'Transactions', 'id', String(payload.heldTxId), {
      status: 'disputed',
      updatedAt: now,
    });
  }
  return { ok: true };
}

function handleWalletTransaction_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var type = payload.type === 'withdrawal' ? 'withdrawal' : 'deposit';
  var method = ['upi', 'card', 'wallet'].indexOf(payload.method) >= 0 ? payload.method : 'upi';
  var amount = Math.max(1, Math.min(500000, Math.round(Number(payload.amount) || 0)));
  if (amount < 1) return { ok: false, error: 'Invalid transaction amount.' };

  var now = nowIso_();
  appendRecord_(ws.spreadsheet, 'Transactions', {
    id: generateId_('tx'),
    fromUid: session.uid,
    toUid: session.uid,
    participantIdsJson: JSON.stringify([session.uid]),
    jobId: '',
    type: type,
    method: method,
    amount: amount,
    status: 'completed',
    reference: clip_(payload.reference || ('TX-' + Date.now()), 80),
    label: clip_(payload.label || 'Wallet transaction', 140),
    createdAt: now,
    updatedAt: now,
  });
  return { ok: true };
}

function handleSubmitReview_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var reviewer = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  var targetUid = String(payload.targetUid || '');
  var jobId = String(payload.jobId || '').trim();
  if (!targetUid || (targetUid === session.uid && !session.isAdmin)) {
    return { ok: false, error: 'Invalid review target.' };
  }
  var comment = clip_(String(payload.comment || '').trim(), 500);
  if (comment.length < 3) {
    return { ok: false, error: 'Please write a short review description (at least 3 characters).' };
  }

  // Enforce strict one-time rating per (jobId, reviewerId, targetUid)
  var existingReviews = readRecords_(ws.spreadsheet, 'Reviews');
  if (jobId) {
    for (var i = 0; i < existingReviews.length; i++) {
      var rev = existingReviews[i];
      if (
        String(rev.jobId) === jobId &&
        String(rev.reviewerId) === session.uid &&
        String(rev.targetUid) === targetUid
      ) {
        return { ok: false, error: 'You have already submitted your rating for this completed shift.' };
      }
    }
  }

  var rating = Math.max(1, Math.min(5, Math.round(Number(payload.rating) || 5)));
  var now = nowIso_();

  appendRecord_(ws.spreadsheet, 'Reviews', {
    id: generateId_('rev'),
    jobId: jobId,
    jobTitle: clip_(payload.jobTitle || '', 120),
    reviewerId: session.uid,
    reviewerName: clip_((reviewer && reviewer.displayName) || 'Member', 80),
    targetUid: targetUid,
    targetName: clip_(payload.targetName || 'Member', 80),
    rating: rating,
    tagsJson: JSON.stringify(Array.isArray(payload.tags) ? payload.tags.slice(0, 5) : []),
    comment: comment,
    isPublic: true,
    createdAt: now,
  });

  // Recompute target user's average rating and count in Users sheet
  var totalScore = rating;
  var totalCount = 1;
  for (var j = 0; j < existingReviews.length; j++) {
    if (String(existingReviews[j].targetUid) === targetUid) {
      totalScore += Number(existingReviews[j].rating) || 0;
      totalCount += 1;
    }
  }
  var newAvg = Math.round((totalScore / totalCount) * 10) / 10;
  updateRowByField_(ws.spreadsheet, 'Users', 'uid', targetUid, {
    ratingAvg: newAvg,
    ratingCount: totalCount,
    updatedAt: now,
  });

  createNotification_(ws.spreadsheet, {
    recipientUid: targetUid,
    senderUid: session.uid,
    type: 'new_review',
    title: 'New ' + rating + '-star review received',
    message: ((reviewer && reviewer.displayName) || 'A member') + ' rated you ' + rating + '/5 for "' + (payload.jobTitle || 'a shift') + '".',
    targetView: 'my_work',
    jobId: jobId,
  });
  return { ok: true, ratingAvg: newAvg, ratingCount: totalCount };
}

function handleToggleConnection_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var targetUid = String(payload.targetUid || '');
  if (!targetUid || targetUid === session.uid) return { ok: false, error: 'Invalid target user.' };

  var allConns = readRecords_(ws.spreadsheet, 'Connections');
  for (var i = 0; i < allConns.length; i++) {
    if (String(allConns[i].followerUid) === session.uid && String(allConns[i].targetUid) === targetUid) {
      deleteRowByField_(ws.spreadsheet, 'Connections', 'id', String(allConns[i].id));
      return { ok: true, added: false };
    }
  }

  appendRecord_(ws.spreadsheet, 'Connections', {
    id: generateId_('conn'),
    followerUid: session.uid,
    targetUid: targetUid,
    targetName: clip_(payload.targetName || 'Member', 80),
    targetRole: ['worker', 'employer', 'both'].indexOf(payload.targetRole) >= 0 ? payload.targetRole : 'both',
    isPinned: false,
    createdAt: nowIso_(),
  });
  return { ok: true, added: true };
}

function handleTogglePinWorker_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var targetUid = String(payload.targetUid || '');
  if (!targetUid || targetUid === session.uid) {
    return { ok: false, error: 'Invalid worker profile.' };
  }

  var allConns = readRecords_(ws.spreadsheet, 'Connections');
  for (var i = 0; i < allConns.length; i++) {
    if (String(allConns[i].followerUid) === session.uid && String(allConns[i].targetUid) === targetUid) {
      var nextPinned = !toBool_(allConns[i].isPinned);
      updateRowByField_(ws.spreadsheet, 'Connections', 'id', String(allConns[i].id), {
        isPinned: nextPinned,
      });
      return { ok: true, isPinned: nextPinned };
    }
  }

  appendRecord_(ws.spreadsheet, 'Connections', {
    id: generateId_('conn'),
    followerUid: session.uid,
    targetUid: targetUid,
    targetName: clip_(payload.targetName || 'Worker', 80),
    targetRole: ['worker', 'employer', 'both'].indexOf(payload.targetRole) >= 0 ? payload.targetRole : 'worker',
    isPinned: true,
    createdAt: nowIso_(),
  });
  return { ok: true, isPinned: true };
}

function handleMarkNotificationRead_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var notif = findRecordByField_(ws.spreadsheet, 'Notifications', 'id', String(payload.notifId || ''));
  if (!notif) return { ok: true };
  if (String(notif.recipientUid) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'Unauthorized notification update.' };
  }
  updateRowByField_(ws.spreadsheet, 'Notifications', 'id', String(notif.id), { read: true });
  return { ok: true };
}

function handleMarkAllNotificationsRead_(token) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var all = readRecords_(ws.spreadsheet, 'Notifications');
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].recipientUid) === session.uid && !toBool_(all[i].read)) {
      updateRowByField_(ws.spreadsheet, 'Notifications', 'id', String(all[i].id), { read: true });
    }
  }
  return { ok: true };
}

function ensureSheetHeadersPresent_(spreadsheet, sheetName, requiredCols) {
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() === 0) return;
  var lastCol = Math.max(1, sheet.getLastColumn());
  var existing = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var missing = [];
  for (var i = 0; i < requiredCols.length; i++) {
    if (existing.indexOf(requiredCols[i]) < 0) missing.push(requiredCols[i]);
  }
  if (missing.length > 0) {
    sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
    delete SHEET_HEADER_CACHE_[spreadsheet.getId() + ':' + sheetName];
  }
}

function handleUpdateNotificationFlags_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  ensureSheetHeadersPresent_(ws.spreadsheet, 'Notifications', ['pinned', 'saved']);
  var notif = findRecordByField_(ws.spreadsheet, 'Notifications', 'id', String(payload.notifId || ''));
  if (!notif) return { ok: false, error: 'Notification not found.' };
  if (String(notif.recipientUid) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'Unauthorized notification update.' };
  }
  var nextPinned = payload.togglePin
    ? !toBool_(notif.pinned)
    : (payload.pinned !== undefined ? Boolean(payload.pinned) : toBool_(notif.pinned));
  var nextSaved = payload.toggleSave
    ? !toBool_(notif.saved)
    : (payload.saved !== undefined ? Boolean(payload.saved) : toBool_(notif.saved));
  updateRowByField_(ws.spreadsheet, 'Notifications', 'id', String(notif.id), {
    pinned: nextPinned,
    saved: nextSaved,
  });
  return { ok: true, pinned: nextPinned, saved: nextSaved };
}

// ==================== GOOGLE DRIVE SUBFOLDERS & FILE CRUD ====================

function handleDriveList_(token) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var all = readRecords_(ws.spreadsheet, 'Drive_Files').map(parseDriveRow_);
  var filtered = all.filter(function (f) {
    return f.ownerUid === session.uid || session.isAdmin;
  }).reverse();
  return {
    ok: true,
    folderId: ws.folder.getId(),
    folderUrl: ws.folder.getUrl(),
    files: filtered,
  };
}

function handleDriveFoldersList_(token) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var allFiles = readRecords_(ws.spreadsheet, 'Drive_Files').map(parseDriveRow_).filter(function (f) {
    return f.ownerUid === session.uid || session.isAdmin;
  });
  var countByFolder = {};
  for (var i = 0; i < allFiles.length; i++) {
    var fn = allFiles[i].folderName || DRIVE_CATEGORY_FOLDERS[allFiles[i].category] || 'General';
    countByFolder[fn] = (countByFolder[fn] || 0) + 1;
  }

  var folders = [];
  var iter = ws.folder.getFolders();
  while (iter.hasNext()) {
    var sub = iter.next();
    if (!sub.isTrashed()) {
      var name = sub.getName();
      folders.push({
        id: sub.getId(),
        name: name,
        url: sub.getUrl(),
        fileCount: countByFolder[name] || 0,
      });
    }
  }
  return {
    ok: true,
    rootFolderId: ws.folder.getId(),
    rootFolderUrl: ws.folder.getUrl(),
    folders: folders,
  };
}

function handleEnsureDriveFolder_(token, payload) {
  var ws = ensureWorkspace_();
  requireAuth_(ws.spreadsheet, token);
  var folderName = sanitizeFolderName_(payload.folderName || '');
  if (folderName.length < 2) {
    return { ok: false, error: 'Enter a folder name (at least 2 characters).' };
  }
  var sub = ensureDriveSubfolder_(ws.folder, folderName);
  return {
    ok: true,
    folder: {
      id: sub.getId(),
      name: sub.getName(),
      url: sub.getUrl(),
      fileCount: 0,
    },
  };
}

function handleDriveUpload_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);

  var fileName = clip_(payload.fileName || 'upload.bin', 140).replace(/[\\/:*?"<>|]/g, '_');
  var mimeType = String(payload.mimeType || 'application/octet-stream');
  var base64Data = String(payload.base64Data || '');
  var rawCat = sanitizeColumnName_(payload.category || 'work_proof').toLowerCase();
  var category = rawCat || 'work_proof';

  if (ALLOWED_MIME_PREFIXES.indexOf(mimeType) < 0) {
    return { ok: false, error: 'Unsupported file type: ' + mimeType };
  }
  if (!base64Data) {
    return { ok: false, error: 'Missing file content.' };
  }

  var bytes = Utilities.base64Decode(base64Data);
  if (bytes.length > CONFIG.MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'File exceeds the 5 MB limit for Apps Script upload.' };
  }

  var defaultFolderForCat = DRIVE_CATEGORY_FOLDERS[category] || ('Feature_' + sanitizeFolderName_(category));
  var targetFolderName = payload.folderName
    ? sanitizeFolderName_(payload.folderName)
    : (defaultFolderForCat || 'Work_Proofs');
  var targetFolder = ensureDriveSubfolder_(ws.folder, targetFolderName);

  var blob = Utilities.newBlob(bytes, mimeType, fileName);
  var created = targetFolder.createFile(blob);
  var isPrivate = (category === 'kyc_document' || category === 'user_record' || payload.isPrivate === true);

  if (!isPrivate) {
    try {
      created.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e) {
      // Domain policy may disallow public links; keep file safely in folder
    }
  }

  var fileId = created.getId();
  var record = {
    id: fileId,
    ownerUid: session.uid,
    category: category,
    name: created.getName(),
    mimeType: mimeType,
    size: String(bytes.length),
    webViewLink: created.getUrl(),
    thumbnailLink: (!isPrivate && mimeType.indexOf('image/') === 0)
      ? ('https://lh3.googleusercontent.com/d/' + fileId + '=w800')
      : '',
    createdTime: nowIso_(),
    folderName: targetFolder.getName(),
    folderId: targetFolder.getId(),
  };

  appendRecord_(ws.spreadsheet, 'Drive_Files', record);

  if (payload.setAsAvatar && category === 'profile_photo') {
    updateRowByField_(ws.spreadsheet, 'Users', 'uid', session.uid, {
      avatarUrl: 'https://lh3.googleusercontent.com/d/' + fileId + '=w800',
      updatedAt: nowIso_(),
    });
  }

  return { ok: true, file: record };
}

function handleDriveUpdate_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var fileId = String(payload.fileId || '');
  var rec = findRecordByField_(ws.spreadsheet, 'Drive_Files', 'id', fileId);
  if (!rec) return { ok: false, error: 'File record not found.' };
  if (String(rec.ownerUid) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'You do not have permission to edit this file.' };
  }

  var updates = {};
  var driveFile = null;
  try {
    driveFile = DriveApp.getFileById(fileId);
  } catch (e) {
    driveFile = null;
  }

  if (payload.name !== undefined && String(payload.name).trim()) {
    var cleanName = clip_(payload.name, 140).replace(/[\\/:*?"<>|]/g, '_');
    updates.name = cleanName;
    if (driveFile) {
      try { driveFile.setName(cleanName); } catch (e) {}
    }
  }

  if (payload.category !== undefined) {
    var allowedCats = ['profile_photo', 'shop_photo', 'kyc_document', 'work_proof', 'user_record'];
    if (allowedCats.indexOf(payload.category) >= 0) {
      updates.category = payload.category;
      var nextFolderName = payload.folderName
        ? sanitizeFolderName_(payload.folderName)
        : (DRIVE_CATEGORY_FOLDERS[payload.category] || 'Work_Proofs');
      var nextFolder = ensureDriveSubfolder_(ws.folder, nextFolderName);
      updates.folderName = nextFolder.getName();
      updates.folderId = nextFolder.getId();
      if (driveFile) {
        try { driveFile.moveTo(nextFolder); } catch (e) {}
      }
      var isPriv = (payload.category === 'kyc_document' || payload.category === 'user_record');
      if (isPriv && driveFile) {
        try { driveFile.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) {}
        updates.thumbnailLink = '';
      }
    }
  } else if (payload.folderName !== undefined && String(payload.folderName).trim()) {
    var customSub = ensureDriveSubfolder_(ws.folder, payload.folderName);
    updates.folderName = customSub.getName();
    updates.folderId = customSub.getId();
    if (driveFile) {
      try { driveFile.moveTo(customSub); } catch (e) {}
    }
  }

  var updatedRec = null;
  // Optional fast in-place Drive file replacement when caller sends base64Data
  if (payload.base64Data) {
    if (String(rec.category || '') === 'kyc_document') {
      var ownerForEdit = findRecordByField_(ws.spreadsheet, 'Users', 'uid', String(rec.ownerUid || ''));
      if (
        ownerForEdit &&
        String(ownerForEdit.verificationStatus || '') === 'verified' &&
        (String(ownerForEdit.aadhaarFrontFileId || '') === fileId ||
          String(ownerForEdit.aadhaarBackFileId || '') === fileId)
      ) {
        return { ok: false, error: 'Verified KYC documents are locked by Admin and cannot be replaced.' };
      }
    }
    var newMime = String(payload.mimeType || rec.mimeType || 'image/jpeg');
    if (ALLOWED_MIME_PREFIXES.indexOf(newMime) < 0) {
      return { ok: false, error: 'Unsupported file type: ' + newMime };
    }
    var newBytes = Utilities.base64Decode(String(payload.base64Data));
    if (newBytes.length > CONFIG.MAX_UPLOAD_BYTES) {
      return { ok: false, error: 'File exceeds the 5 MB limit for Apps Script upload.' };
    }
    var targetCat = String(updates.category || rec.category || 'work_proof');
    var targetFolderName = updates.folderName || rec.folderName || DRIVE_CATEGORY_FOLDERS[targetCat] || 'Work_Proofs';
    var targetFolder = ensureDriveSubfolder_(ws.folder, targetFolderName);
    var nextFileName = updates.name || String(rec.name || 'updated.jpg');
    var newCreated = targetFolder.createFile(Utilities.newBlob(newBytes, newMime, nextFileName));
    var isPrivSwap = (targetCat === 'kyc_document' || targetCat === 'user_record');
    if (!isPrivSwap) {
      try {
        newCreated.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (e) {}
    }
    if (driveFile) {
      try { driveFile.setTrashed(true); } catch (e) {}
    }
    var newFileId = newCreated.getId();
    var swappedRec = {
      id: newFileId,
      ownerUid: String(rec.ownerUid || session.uid),
      category: targetCat,
      name: newCreated.getName(),
      mimeType: newMime,
      size: String(newBytes.length),
      webViewLink: newCreated.getUrl(),
      thumbnailLink: (!isPrivSwap && newMime.indexOf('image/') === 0)
        ? ('https://lh3.googleusercontent.com/d/' + newFileId + '=w800')
        : '',
      createdTime: nowIso_(),
      folderName: targetFolder.getName(),
      folderId: targetFolder.getId(),
    };
    updateRowByField_(ws.spreadsheet, 'Drive_Files', 'id', fileId, swappedRec);
    return { ok: true, file: parseDriveRow_(swappedRec), replacedFileId: fileId };
  }

  updateRowByField_(ws.spreadsheet, 'Drive_Files', 'id', fileId, updates);
  updatedRec = findRecordByField_(ws.spreadsheet, 'Drive_Files', 'id', fileId);
  return { ok: true, file: updatedRec ? parseDriveRow_(updatedRec) : null };
}

function handleDriveDelete_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var fileId = String(payload.fileId || '');
  var rec = findRecordByField_(ws.spreadsheet, 'Drive_Files', 'id', fileId);
  if (!rec) return { ok: false, error: 'File record not found.' };
  if (String(rec.ownerUid) !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'You do not have permission to delete this file.' };
  }

  // Enforce strict Aadhaar KYC Lock after Admin verification
  if (String(rec.category || '') === 'kyc_document') {
    var owner = findRecordByField_(ws.spreadsheet, 'Users', 'uid', String(rec.ownerUid || ''));
    if (
      owner &&
      String(owner.verificationStatus || '') === 'verified' &&
      (String(owner.aadhaarFrontFileId || '') === fileId ||
        String(owner.aadhaarBackFileId || '') === fileId)
    ) {
      return { ok: false, error: 'Verified Aadhaar KYC documents are locked by Admin and cannot be deleted.' };
    }
  }

  try {
    DriveApp.getFileById(fileId).setTrashed(true);
  } catch (e) {
    // Already trashed or missing
  }
  deleteRowByField_(ws.spreadsheet, 'Drive_Files', 'id', fileId);
  return { ok: true };
}

function handleDriveGet_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var fileId = String((payload && payload.fileId) || '').trim();
  if (!fileId) return { ok: false, error: 'Missing fileId.' };
  var rec = findRecordByField_(ws.spreadsheet, 'Drive_Files', 'id', fileId);
  if (!rec) return { ok: false, error: 'Drive image record not found.' };
  var isPrivate = String(rec.category || '') === 'kyc_document' || String(rec.category || '') === 'user_record';
  if (isPrivate && String(rec.ownerUid || '') !== session.uid && !session.isAdmin) {
    return { ok: false, error: 'Permission denied for this private Drive file.' };
  }
  var parsed = parseDriveRow_(rec);
  var dataUrl = '';
  if (payload && payload.includeDataUrl) {
    try {
      var driveFile = DriveApp.getFileById(fileId);
      if (driveFile && driveFile.getSize() <= 2 * 1024 * 1024) {
        var blob = driveFile.getBlob();
        var mime = blob.getContentType() || parsed.mimeType || 'image/jpeg';
        dataUrl = 'data:' + mime + ';base64,' + Utilities.base64Encode(blob.getBytes());
      }
    } catch (e) {
      // Non-fatal: metadata still returned
    }
  }
  return { ok: true, file: parsed, dataUrl: dataUrl || undefined };
}

function handleAdminBulkSyncUsers_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) {
    return { ok: false, error: 'Admin permission required to sync users to Drive & Sheet.' };
  }
  var incomingUsers = Array.isArray(payload && payload.users) ? payload.users : [];
  if (incomingUsers.length === 0) {
    return { ok: true, syncedCount: 0, createdCount: 0, updatedCount: 0, folderCount: 0 };
  }
  var maxBatch = Math.min(incomingUsers.length, 200);
  var existingRows = readRecords_(ws.spreadsheet, 'Users');
  var existingByUid = {};
  var existingByEmail = {};
  for (var i = 0; i < existingRows.length; i++) {
    var row = existingRows[i];
    if (row.uid) existingByUid[String(row.uid)] = row;
    var normEm = normalizeEmail_(row.email);
    if (normEm) existingByEmail[normEm] = row;
  }

  var usersRootFolder = null;
  if (payload && payload.createDriveFolders !== false) {
    try {
      usersRootFolder = getOrCreateSubFolder_(ws.folder, 'Users Media');
    } catch (eRoot) {
      usersRootFolder = null;
    }
  }

  var createdCount = 0;
  var updatedCount = 0;
  var folderCount = 0;
  var newUserRows = [];
  var queuedNewByUid = {};
  var now = nowIso_();

  for (var uIdx = 0; uIdx < maxBatch; uIdx++) {
    var u = incomingUsers[uIdx] || {};
    var uid = clip_(String(u.uid || '').trim(), 128);
    var email = normalizeEmail_(u.email || '');
    if (!uid || !email) continue;

    var displayName = clip_(String(u.displayName || email.split('@')[0] || 'Member'), 80);
    var existing = existingByUid[uid] || existingByEmail[email] || null;
    var extraObj = existing && existing.extraJson ? safeJson_(existing.extraJson, {}) : {};
    if (u.pinHash) extraObj.pinHash = String(u.pinHash).slice(0, 128);
    if (u.pinSalt) extraObj.pinSalt = String(u.pinSalt).slice(0, 64);
    if (u.hasPin !== undefined) extraObj.hasPin = Boolean(u.hasPin);
    if (u.pinSetAt) extraObj.pinSetAt = String(u.pinSetAt).slice(0, 48);

    var safeKycJson = Array.isArray(u.kycDocuments)
      ? JSON.stringify(u.kycDocuments.slice(0, 10))
      : (existing ? String(existing.kycDocumentsJson || '[]') : '[]');
    if (safeKycJson.length > 45000) safeKycJson = '[]';

    var rowPatch = {
      uid: existing ? String(existing.uid) : uid,
      email: email,
      role: isPrimeAdminEmail_(email) || u.role === 'admin' ? 'admin' : (existing ? String(existing.role || 'worker') : 'worker'),
      networkIdentity: clip_(String(u.networkIdentity || (existing ? existing.networkIdentity : 'worker')), 32),
      displayName: displayName,
      publicDisplayName: displayName,
      phone: clip_(String(u.phone || (existing ? existing.phone : '')), 32),
      city: clip_(String(u.city || (existing ? existing.city : getDefaultCity_())), 120),
      fullAddress: clip_(String(u.fullAddress || (existing ? existing.fullAddress : '')), 300),
      upiId: clip_(String(u.upiId || (existing ? existing.upiId : '')), 120),
      idType: clip_(String(u.idType || (existing ? existing.idType : 'none')), 32),
      idLastFour: clip_(String(u.idLastFour || (existing ? existing.idLastFour : '')), 16),
      aadhaarMasked: clip_(String(u.aadhaarMasked || (existing ? existing.aadhaarMasked : '')), 32),
      aadhaarFrontFileId: clip_(String(u.aadhaarFrontFileId || (existing ? existing.aadhaarFrontFileId : '')), 160),
      aadhaarFrontUrl: clip_(String(u.aadhaarFrontUrl || (existing ? existing.aadhaarFrontUrl : '')), 45000),
      aadhaarBackFileId: clip_(String(u.aadhaarBackFileId || (existing ? existing.aadhaarBackFileId : '')), 160),
      aadhaarBackUrl: clip_(String(u.aadhaarBackUrl || (existing ? existing.aadhaarBackUrl : '')), 45000),
      kycDocumentsJson: safeKycJson,
      businessRegNote: clip_(String(u.businessRegNote || (existing ? existing.businessRegNote : '')), 300),
      verificationNote: clip_(String(u.verificationNote || (existing ? existing.verificationNote : '')), 300),
      verificationStatus: clip_(String(u.verificationStatus || (existing ? existing.verificationStatus : 'unverified')), 24),
      accountStatus: clip_(String(u.accountStatus || (existing ? existing.accountStatus : 'active')), 24),
      extraJson: JSON.stringify(extraObj).slice(0, 24000),
      updatedAt: now,
    };

    if (existing) {
      var queuedRow = queuedNewByUid[String(existing.uid)];
      if (queuedRow) {
        for (var pk in rowPatch) {
          if (Object.prototype.hasOwnProperty.call(rowPatch, pk)) {
            queuedRow[pk] = rowPatch[pk];
          }
        }
      } else {
        updateRowByField_(ws.spreadsheet, 'Users', 'uid', String(existing.uid), rowPatch);
      }
      updatedCount++;
    } else {
      rowPatch.passwordHash = '';
      rowPatch.passwordSalt = '';
      rowPatch.referralCode = isPrimeAdminEmail_(email) ? '' : 'WW' + uid.slice(-6).toUpperCase();
      rowPatch.skillsJson = '[]';
      rowPatch.bio = '';
      rowPatch.avatarUrl = clip_(String(u.avatarUrl || ''), 500);
      rowPatch.coverTheme = 'indigo';
      rowPatch.profilePhotosJson = '[]';
      rowPatch.qualificationsJson = '[]';
      rowPatch.subscriptionStatus = 'none';
      rowPatch.availableForWork = true;
      rowPatch.isPublic = true;
      rowPatch.ratingAvg = 0;
      rowPatch.ratingCount = 0;
      rowPatch.completedJobs = 0;
      rowPatch.themeMode = 'light';
      rowPatch.accentTheme = 'royal';
      rowPatch.layoutDensity = 'comfortable';
      rowPatch.dpiScale = '450';
      rowPatch.textStyle = 'modern';
      rowPatch.cardStyle = 'glass3d';
      rowPatch.bottomNavStyle = 'dock_glass';
      rowPatch.headerStyle = 'glass_3d';
      rowPatch.sidebarStyle = 'glass_rail';
      rowPatch.reducedMotion = false;
      rowPatch.tactileFeedback = true;
      rowPatch.defaultStartTab = 'jobs';
      rowPatch.defaultMapView = 'map';
      rowPatch.language = 'en';
      rowPatch.pushEnabled = true;
      rowPatch.lastLoginAt = now;
      rowPatch.createdAt = clip_(String(u.createdAt || now), 48);
      newUserRows.push(rowPatch);
      queuedNewByUid[String(rowPatch.uid)] = rowPatch;
      existingByUid[uid] = rowPatch;
      existingByEmail[email] = rowPatch;
      createdCount++;
    }

    if (usersRootFolder) {
      try {
        var safeFolderName = (displayName.replace(/[^a-zA-Z0-9 _-]+/g, '').trim().slice(0, 32) || 'User') + '_' + uid.slice(-6);
        getOrCreateSubFolder_(usersRootFolder, safeFolderName);
        folderCount++;
      } catch (eFld) {
        // Non-fatal per-user folder creation failure
      }
    }
  }

  if (newUserRows.length > 0) {
    appendRecordsBatch_(ws.spreadsheet, 'Users', newUserRows);
  }

  return {
    ok: true,
    syncedCount: createdCount + updatedCount,
    createdCount: createdCount,
    updatedCount: updatedCount,
    folderCount: folderCount,
    syncedAt: now,
  };
}

// ==================== STORAGE ANALYTICS & 7-DAY AUTO-CLEANUP ====================

function handleGetStorageStats_(token) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var allFiles = readRecords_(ws.spreadsheet, 'Drive_Files');
  var visibleFiles = session.isAdmin
    ? allFiles
    : allFiles.filter(function (f) { return String(f.ownerUid) === session.uid; });

  var catLabels = {
    shop_photo: 'Job & Worksite Photos',
    profile_photo: 'Profile Photos',
    kyc_document: 'Aadhaar & KYC Private',
    work_proof: 'Work Proofs & Receipts',
    user_record: 'Account Backups',
  };
  var order = ['shop_photo', 'profile_photo', 'kyc_document', 'work_proof', 'user_record'];
  var buckets = {};
  for (var i = 0; i < order.length; i++) {
    buckets[order[i]] = { category: order[i], label: catLabels[order[i]], fileCount: 0, totalBytes: 0 };
  }
  var totalBytes = 0;
  for (var j = 0; j < visibleFiles.length; j++) {
    var f = visibleFiles[j];
    var cat = buckets[f.category] ? String(f.category) : 'work_proof';
    var sz = Math.max(0, Number(f.size) || 0);
    totalBytes += sz;
    buckets[cat].fileCount += 1;
    buckets[cat].totalBytes += sz;
  }

  var triggerActive = false;
  try {
    var triggers = ScriptApp.getProjectTriggers();
    for (var t = 0; t < triggers.length; t++) {
      if (triggers[t].getHandlerFunction() === 'runScheduledJobPhotoCleanup_') {
        triggerActive = true;
        break;
      }
    }
  } catch (e) {
    triggerActive = false;
  }

  var props = PropertiesService.getScriptProperties();
  var lastAt = props.getProperty('LAST_JOB_PHOTO_CLEANUP_AT') || '';
  var lastCount = Number(props.getProperty('LAST_JOB_PHOTO_CLEANUP_COUNT') || 0) || 0;

  return {
    ok: true,
    stats: {
      totalFiles: visibleFiles.length,
      totalBytes: totalBytes,
      categories: order.map(function (c) { return buckets[c]; }),
      cleanupTriggerActive: triggerActive,
      lastCleanupAt: lastAt || undefined,
      lastCleanupDeletedCount: lastCount,
    },
  };
}

function handleSetupCleanupTrigger_(token) {
  var ws = ensureWorkspace_();
  requireAuth_(ws.spreadsheet, token);
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'runScheduledJobPhotoCleanup_') {
      return {
        ok: true,
        cleanupTriggerActive: true,
        message: 'Daily 7-day completed job photo auto-cleanup trigger is already active.',
      };
    }
  }
  ScriptApp.newTrigger('runScheduledJobPhotoCleanup_')
    .timeBased()
    .everyDays(1)
    .atHour(3)
    .create();
  return {
    ok: true,
    cleanupTriggerActive: true,
    message: 'Daily Google Apps Script auto-cleanup trigger installed (runs every day at 3 AM for jobs completed > 7 days ago).',
  };
}

function handleCleanupExpiredJobPhotos_(token) {
  var ws = ensureWorkspace_();
  requireAuth_(ws.spreadsheet, token);
  var result = executeExpiredJobPhotoCleanup_(ws);
  return { ok: true, result: result };
}

/**
 * Top-level Apps Script Time-Driven Trigger entry point.
 * Automatically trashes Google Drive work photos for jobs completed more than 7 days ago.
 */
function runScheduledJobPhotoCleanup_() {
  var ws = ensureWorkspace_();
  return executeExpiredJobPhotoCleanup_(ws);
}

function executeExpiredJobPhotoCleanup_(ws) {
  var RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
  var nowMs = Date.now();
  var nowIso = nowIso_();
  var jobs = readRecords_(ws.spreadsheet, 'Jobs');
  var driveFiles = readRecords_(ws.spreadsheet, 'Drive_Files');
  var driveById = {};
  for (var d = 0; d < driveFiles.length; d++) {
    driveById[String(driveFiles[d].id)] = driveFiles[d];
  }

  var deletedFilesCount = 0;
  var cleanedJobsCount = 0;
  var freedBytes = 0;

  for (var i = 0; i < jobs.length; i++) {
    var job = jobs[i];
    if (String(job.status || '') !== 'completed') continue;
    var photos = safeJson_(job.workPhotosJson, []);
    if (!Array.isArray(photos) || photos.length === 0) continue;

    var completedIso = String(job.completedAt || job.updatedAt || job.createdAt || '');
    var completedMs = Date.parse(completedIso);
    if (isNaN(completedMs)) continue;
    if (nowMs - completedMs < RETENTION_MS) continue;

    for (var p = 0; p < photos.length; p++) {
      var ph = photos[p] || {};
      var fid = String(ph.driveFileId || '');
      if (!fid && ph.url) {
        var m = String(ph.url).match(/[?&]id=([a-zA-Z0-9_-]+)/);
        if (m) fid = m[1];
      }
      if (fid) {
        try {
          DriveApp.getFileById(fid).setTrashed(true);
        } catch (e) {
          // Already removed
        }
        if (driveById[fid]) {
          freedBytes += Number(driveById[fid].size) || 0;
        }
        deleteRowByField_(ws.spreadsheet, 'Drive_Files', 'id', fid);
        deletedFilesCount += 1;
      } else {
        freedBytes += Number(ph.sizeBytes) || 0;
        deletedFilesCount += 1;
      }
    }

    updateRowByField_(ws.spreadsheet, 'Jobs', 'id', String(job.id), {
      workPhotosJson: '[]',
      updatedAt: nowIso,
    });
    cleanedJobsCount += 1;
  }

  try {
    var props = PropertiesService.getScriptProperties();
    props.setProperty('LAST_JOB_PHOTO_CLEANUP_AT', nowIso);
    props.setProperty('LAST_JOB_PHOTO_CLEANUP_COUNT', String(deletedFilesCount));
  } catch (e) {
    // Ignore
  }

  return {
    deletedFilesCount: deletedFilesCount,
    cleanedJobsCount: cleanedJobsCount,
    freedBytes: freedBytes,
    cleanedAt: nowIso,
  };
}

function handleSaveUserBackup_(token) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var u = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
  if (!u) return { ok: false, error: 'User not found.' };

  var safeName = String(u.displayName || 'Member').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
  var fileName = 'WorkWorkers_User_' + safeName + '_' + session.uid.slice(0, 6) + '.json';
  var backup = {
    app: 'Work Workers',
    savedAt: nowIso_(),
    spreadsheetUrl: ws.spreadsheet.getUrl(),
    profile: toPublicProfile_(u),
    account: toPrivateUser_(u),
  };

  var backupFolder = ensureDriveSubfolder_(ws.folder, DRIVE_CATEGORY_FOLDERS.user_record);
  var blob = Utilities.newBlob(JSON.stringify(backup, null, 2), 'application/json', fileName);
  var created = backupFolder.createFile(blob);
  var record = {
    id: created.getId(),
    ownerUid: session.uid,
    category: 'user_record',
    name: created.getName(),
    mimeType: 'application/json',
    size: String(blob.getBytes().length),
    webViewLink: created.getUrl(),
    thumbnailLink: '',
    createdTime: nowIso_(),
    folderName: backupFolder.getName(),
    folderId: backupFolder.getId(),
  };
  appendRecord_(ws.spreadsheet, 'Drive_Files', record);
  return { ok: true, file: record };
}

// ==================== FUTURE-PROOF AUTO-SHEET COLLECTION ENGINE ====================

// ==================== UNIVERSAL ENGINE v2 (ZERO-REDEPLOY DYNAMIC BACKEND) ====================

var BLOCKED_EXTRA_KEYS_ = [
  'passwordHash',
  'passwordSalt',
  'tokenHash',
  'isAdmin',
  'isPrimeAdmin',
  'role',
  'verificationStatus',
  'subscriptionStatus',
  'accountStatus',
  'aadhaarHash',
  '__proto__',
  'constructor',
  'prototype',
];

function sanitizeCollectionName_(raw) {
  var clean = String(raw || '').trim().replace(/[^a-zA-Z0-9_ ]+/g, '').replace(/\s+/g, '_').slice(0, 40);
  if (clean.length < 2) throw new Error('Collection / Sheet name must be at least 2 letters or numbers.');
  if (clean.charAt(0) === '_' || RESERVED_SYSTEM_SHEETS.indexOf(clean) >= 0) {
    throw new Error('"' + clean + '" is a protected system table. Use a custom sheet name.');
  }
  return clean;
}

function sanitizeColumnName_(raw) {
  return String(raw || '').trim().replace(/[^a-zA-Z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
}

function normalizeCollectionPolicy_(raw, fallback) {
  var val = String(raw || '').trim();
  if (VALID_COLLECTION_POLICIES.indexOf(val) >= 0) return val;
  return fallback || 'owner_only';
}

function clearCollectionsMetaCache_() {
  try {
    CacheService.getScriptCache().remove('RM_COLLECTIONS_META');
    CacheService.getScriptCache().remove('RM_COLLECTION_POLICIES');
  } catch (e) {}
}

function getCollectionPoliciesMap_(spreadsheet) {
  var cache = CacheService.getScriptCache();
  try {
    var cached = cache.get('RM_COLLECTION_POLICIES');
    if (cached) {
      var parsed = safeJson_(cached, null);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {}

  var map = {};
  var rows = readRecords_(spreadsheet, '_Collection_Policies');
  for (var i = 0; i < rows.length; i++) {
    var colName = String(rows[i].collection || '').trim();
    if (!colName) continue;
    map[colName] = {
      collection: colName,
      policy: normalizeCollectionPolicy_(rows[i].policy, 'owner_only'),
      description: String(rows[i].description || ''),
      updatedBy: String(rows[i].updatedBy || ''),
      updatedAt: String(rows[i].updatedAt || ''),
    };
  }
  try {
    cache.put('RM_COLLECTION_POLICIES', JSON.stringify(map), 180);
  } catch (e) {}
  return map;
}

function saveCollectionPolicy_(spreadsheet, collectionName, policy, description, actorEmail) {
  var cleanPolicy = normalizeCollectionPolicy_(policy, 'owner_only');
  var now = nowIso_();
  var existing = findRecordByField_(spreadsheet, '_Collection_Policies', 'collection', collectionName);
  var payload = {
    collection: collectionName,
    policy: cleanPolicy,
    description: clip_(description || (existing ? existing.description : ''), 240),
    updatedBy: clip_(actorEmail || 'system', 120),
    updatedAt: now,
  };
  if (existing) {
    updateRowByField_(spreadsheet, '_Collection_Policies', 'collection', collectionName, payload);
  } else {
    appendRecord_(spreadsheet, '_Collection_Policies', payload);
  }
  clearCollectionsMetaCache_();
  return payload;
}

function resolveCollectionPolicy_(spreadsheet, collectionName) {
  if (SHEET_SCHEMAS[collectionName]) {
    if (collectionName === 'Developer_Apps' || collectionName === 'Jobs' || collectionName === 'Reviews') {
      return 'public_read_admin_write';
    }
    return 'admin_only';
  }
  var map = getCollectionPoliciesMap_(spreadsheet);
  if (map[collectionName] && map[collectionName].policy) {
    return map[collectionName].policy;
  }
  return 'owner_only';
}

function ensureDynamicSheet_(spreadsheet, collectionName, requestedColumns) {
  var name = sanitizeCollectionName_(collectionName);
  var baseCols = ['id', 'ownerUid', 'createdAt', 'updatedAt'];
  var cleanCustom = [];
  if (Array.isArray(requestedColumns)) {
    for (var i = 0; i < requestedColumns.length; i++) {
      var col = sanitizeColumnName_(requestedColumns[i]);
      if (col && baseCols.indexOf(col) < 0 && cleanCustom.indexOf(col) < 0) {
        cleanCustom.push(col);
      }
    }
  }

  var sheet = spreadsheet.getSheetByName(name);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(name);
    var initHeaders = baseCols.concat(cleanCustom);
    sheet.getRange(1, 1, 1, initHeaders.length).setValues([initHeaders]);
    sheet.setFrozenRows(1);
    clearCollectionsMetaCache_();
    return { sheet: sheet, headers: initHeaders, created: true };
  }

  var lastCol = Math.max(1, sheet.getLastColumn());
  var existingHeaders = sheet.getLastRow() > 0
    ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h || '').trim(); }).filter(Boolean)
    : [];

  if (existingHeaders.length === 0) {
    var fresh = baseCols.concat(cleanCustom);
    sheet.getRange(1, 1, 1, fresh.length).setValues([fresh]);
    sheet.setFrozenRows(1);
    clearCollectionsMetaCache_();
    return { sheet: sheet, headers: fresh, created: false };
  }

  // Auto-evolve schema: append any newly introduced columns without touching existing data
  var toAdd = [];
  for (var b = 0; b < baseCols.length; b++) {
    if (existingHeaders.indexOf(baseCols[b]) < 0) toAdd.push(baseCols[b]);
  }
  for (var c = 0; c < cleanCustom.length; c++) {
    if (existingHeaders.indexOf(cleanCustom[c]) < 0) toAdd.push(cleanCustom[c]);
  }
  if (toAdd.length > 0) {
    sheet.getRange(1, existingHeaders.length + 1, 1, toAdd.length).setValues([toAdd]);
    existingHeaders = existingHeaders.concat(toAdd);
    clearCollectionsMetaCache_();
  }
  return { sheet: sheet, headers: existingHeaders, created: false };
}

function buildCollectionsInventory_(spreadsheet, includeProtectedCore) {
  var policiesMap = getCollectionPoliciesMap_(spreadsheet);
  var sheets = spreadsheet.getSheets();
  var list = [];
  for (var i = 0; i < sheets.length; i++) {
    var sh = sheets[i];
    var name = sh.getName();
    var isReserved = RESERVED_SYSTEM_SHEETS.indexOf(name) >= 0 || name.charAt(0) === '_';
    if (isReserved && !includeProtectedCore) continue;
    var lastRow = sh.getLastRow();
    var lastCol = sh.getLastColumn();
    var headers = (lastRow > 0 && lastCol > 0)
      ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h || '').trim(); }).filter(Boolean)
      : [];
    var isCore = Boolean(SHEET_SCHEMAS[name]);
    var polMeta = policiesMap[name];
    list.push({
      name: name,
      headers: headers,
      rowCount: Math.max(0, lastRow - 1),
      isCore: isCore,
      isReserved: isReserved,
      policy: isCore ? (isReserved ? 'admin_only' : resolveCollectionPolicy_(spreadsheet, name)) : (polMeta ? polMeta.policy : 'owner_only'),
      description: polMeta ? polMeta.description : '',
      updatedAt: polMeta ? polMeta.updatedAt : '',
    });
  }
  return list;
}

function handleUniversalCapabilities_(token) {
  var ws = ensureWorkspace_();
  var session = token ? verifySession_(ws.spreadsheet, token) : null;
  var isAdm = Boolean(session && session.isAdmin);
  var collections = buildCollectionsInventory_(ws.spreadsheet, isAdm);
  return {
    ok: true,
    engineVersion: CONFIG.UNIVERSAL_ENGINE_VERSION,
    engineName: CONFIG.UNIVERSAL_ENGINE_NAME,
    zeroRedeployReady: true,
    capabilities: UNIVERSAL_CAPABILITIES,
    validPolicies: VALID_COLLECTION_POLICIES,
    dataVersion: getDataVersion_(),
    spreadsheetId: ws.spreadsheet.getId(),
    spreadsheetUrl: ws.spreadsheet.getUrl(),
    folderId: ws.folder.getId(),
    folderUrl: ws.folder.getUrl(),
    collections: collections,
    serverTime: nowIso_(),
  };
}

function handleCollectionList_(token) {
  var ws = ensureWorkspace_();
  var session = token ? verifySession_(ws.spreadsheet, token) : null;
  var isAdm = Boolean(session && session.isAdmin);
  var allList = buildCollectionsInventory_(ws.spreadsheet, false);
  var visible = [];
  for (var i = 0; i < allList.length; i++) {
    var item = allList[i];
    if (item.policy === 'admin_only' && !isAdm) continue;
    visible.push(item);
  }
  return { ok: true, collections: visible, engineVersion: CONFIG.UNIVERSAL_ENGINE_VERSION };
}

function handleEnsureCollection_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var name = sanitizeCollectionName_(payload.collection);
  var policiesMap = getCollectionPoliciesMap_(ws.spreadsheet);
  var existingSheet = ws.spreadsheet.getSheetByName(name);
  var existingPolicy = policiesMap[name] ? policiesMap[name].policy : null;

  if (existingSheet && existingPolicy === 'admin_only' && !session.isAdmin) {
    return { ok: false, error: 'Admin authorization required for this collection.' };
  }
  if (existingSheet && existingPolicy === 'public_read_admin_write' && !session.isAdmin) {
    return { ok: false, error: 'Only Admin can modify this collection schema.' };
  }

  var info = ensureDynamicSheet_(ws.spreadsheet, name, payload.columns || []);

  var finalPolicy = existingPolicy || 'owner_only';
  if (!existingPolicy) {
    var requestedPolicy = normalizeCollectionPolicy_(payload.policy, 'owner_only');
    // Non-admins can only initialize private/auth collections; Admin can set any policy
    if (!session.isAdmin && (requestedPolicy === 'admin_only' || requestedPolicy === 'public_read_admin_write')) {
      requestedPolicy = 'owner_only';
    }
    var saved = saveCollectionPolicy_(ws.spreadsheet, name, requestedPolicy, payload.description || '', session.email);
    finalPolicy = saved.policy;
  } else if (payload.policy && session.isAdmin) {
    var updatedPol = saveCollectionPolicy_(ws.spreadsheet, name, payload.policy, payload.description || '', session.email);
    finalPolicy = updatedPol.policy;
  }

  return {
    ok: true,
    collection: {
      name: info.sheet.getName(),
      headers: info.headers,
      rowCount: Math.max(0, info.sheet.getLastRow() - 1),
      isCore: Boolean(SHEET_SCHEMAS[info.sheet.getName()]),
      policy: finalPolicy,
      description: String(payload.description || (policiesMap[name] ? policiesMap[name].description : '')),
    },
    created: info.created,
  };
}

function handleUniversalSetPolicy_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) {
    return { ok: false, error: 'Admin authorization required to change collection access policy.' };
  }
  var name = sanitizeCollectionName_(payload.collection);
  if (SHEET_SCHEMAS[name]) {
    return { ok: false, error: 'Core system sheet policies are managed automatically.' };
  }
  var policy = normalizeCollectionPolicy_(payload.policy, '');
  if (VALID_COLLECTION_POLICIES.indexOf(policy) < 0) {
    return { ok: false, error: 'Invalid policy. Allowed: ' + VALID_COLLECTION_POLICIES.join(', ') };
  }
  var saved = saveCollectionPolicy_(ws.spreadsheet, name, policy, payload.description || '', session.email);
  return { ok: true, policyRecord: saved };
}

function matchesWhereClause_(obj, clause) {
  if (!clause || !clause.field) return true;
  var field = String(clause.field);
  var op = String(clause.op || 'eq').toLowerCase();
  var rawVal = obj[field];
  var target = clause.value;

  if (op === 'eq') return String(rawVal === undefined || rawVal === null ? '' : rawVal) === String(target === undefined || target === null ? '' : target);
  if (op === 'neq') return String(rawVal === undefined || rawVal === null ? '' : rawVal) !== String(target === undefined || target === null ? '' : target);
  if (op === 'contains') return String(rawVal || '').toLowerCase().indexOf(String(target || '').toLowerCase()) >= 0;
  if (op === 'in') {
    if (!Array.isArray(target)) return false;
    var strVal = String(rawVal === undefined || rawVal === null ? '' : rawVal);
    for (var i = 0; i < target.length; i++) {
      if (String(target[i]) === strVal) return true;
    }
    return false;
  }
  if (op === 'gte' || op === 'lte') {
    var numA = Number(rawVal);
    var numB = Number(target);
    if (!isNaN(numA) && !isNaN(numB) && rawVal !== '' && target !== '') {
      return op === 'gte' ? numA >= numB : numA <= numB;
    }
    var strA = String(rawVal || '');
    var strB = String(target || '');
    return op === 'gte' ? strA >= strB : strA <= strB;
  }
  return true;
}

function handleCollectionFetch_(token, payload) {
  var ws = ensureWorkspace_();
  var name = sanitizeCollectionName_(payload.collection);
  var session = token ? verifySession_(ws.spreadsheet, token) : null;
  var isAdm = Boolean(session && session.isAdmin);
  var policy = resolveCollectionPolicy_(ws.spreadsheet, name);

  // Enforce server-side read access policy
  if (policy === 'admin_only' && !isAdm) {
    return { ok: false, error: 'Admin authorization required to read "' + name + '".' };
  }
  if ((policy === 'owner_only' || policy === 'auth_read_owner_write') && !session) {
    return { ok: false, error: 'Sign-in required to access "' + name + '".' };
  }

  var sheet = ws.spreadsheet.getSheetByName(name);
  if (!sheet || sheet.getLastRow() <= 1) {
    return {
      ok: true,
      collection: name,
      policy: policy,
      headers: sheet && sheet.getLastColumn() > 0
        ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String)
        : [],
      rows: [],
      total: 0,
      page: 1,
      pageSize: Math.max(1, Math.min(200, Math.round(Number(payload.pageSize) || 50))),
    };
  }

  var lastCol = sheet.getLastColumn();
  var allValues = sheet.getRange(1, 1, sheet.getLastRow(), lastCol).getValues();
  var headers = allValues[0].map(function (h) { return String(h || '').trim(); });
  var search = String(payload.search || '').trim().toLowerCase();
  var whereList = Array.isArray(payload.where) ? payload.where : [];
  var enforceOwnerFilter = (policy === 'owner_only' && !isAdm) || (payload.ownerOnly === true && Boolean(session));
  var page = Math.max(1, Math.round(Number(payload.page) || 1));
  var pageSize = Math.max(1, Math.min(200, Math.round(Number(payload.pageSize) || 50)));

  var records = [];
  for (var r = allValues.length - 1; r >= 1; r--) {
    var row = allValues[r];
    if (row[0] === '' || row[0] === null) continue;
    var obj = {};
    var haystack = '';
    for (var c = 0; c < headers.length; c++) {
      if (!headers[c]) continue;
      obj[headers[c]] = row[c];
      if (search) haystack += ' ' + String(row[c] || '').toLowerCase();
    }
    if (enforceOwnerFilter && String(obj.ownerUid || '') !== session.uid) {
      continue;
    }
    if (search && haystack.indexOf(search) < 0) {
      continue;
    }
    var passesWhere = true;
    for (var w = 0; w < whereList.length; w++) {
      if (!matchesWhereClause_(obj, whereList[w])) {
        passesWhere = false;
        break;
      }
    }
    if (passesWhere) {
      records.push(obj);
    }
  }

  // Optional sorting
  if (payload.sortBy) {
    var sortField = String(payload.sortBy);
    var sortAsc = String(payload.sortDir || 'desc').toLowerCase() === 'asc';
    records.sort(function (a, b) {
      var av = a[sortField];
      var bv = b[sortField];
      var na = Number(av);
      var nb = Number(bv);
      if (!isNaN(na) && !isNaN(nb) && av !== '' && bv !== '') {
        return sortAsc ? (na - nb) : (nb - na);
      }
      var sa = String(av === undefined || av === null ? '' : av);
      var sb = String(bv === undefined || bv === null ? '' : bv);
      if (sa < sb) return sortAsc ? -1 : 1;
      if (sa > sb) return sortAsc ? 1 : -1;
      return 0;
    });
  }

  // Optional server-side aggregates (countBy, sumFields)
  var aggregateResult = undefined;
  if (payload.aggregate && typeof payload.aggregate === 'object') {
    aggregateResult = { totalMatched: records.length };
    if (payload.aggregate.countBy) {
      var groupField = String(payload.aggregate.countBy);
      var countsByKey = {};
      for (var ci = 0; ci < records.length; ci++) {
        var gk = String(records[ci][groupField] || 'unspecified');
        countsByKey[gk] = (countsByKey[gk] || 0) + 1;
      }
      aggregateResult.countBy = countsByKey;
    }
    if (Array.isArray(payload.aggregate.sumFields)) {
      var sums = {};
      for (var sf = 0; sf < payload.aggregate.sumFields.length; sf++) {
        var fName = String(payload.aggregate.sumFields[sf]);
        var totalSum = 0;
        for (var si = 0; si < records.length; si++) {
          var vNum = Number(records[si][fName]);
          if (!isNaN(vNum)) totalSum += vNum;
        }
        sums[fName] = Math.round(totalSum * 100) / 100;
      }
      aggregateResult.sums = sums;
    }
  }

  var total = records.length;
  var start = (page - 1) * pageSize;
  var sliced = records.slice(start, start + pageSize);

  return {
    ok: true,
    collection: name,
    policy: policy,
    headers: headers,
    rows: sliced,
    total: total,
    page: page,
    pageSize: pageSize,
    aggregate: aggregateResult,
  };
}

function handleCollectionCreate_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var name = sanitizeCollectionName_(payload.collection);
  var policiesMap = getCollectionPoliciesMap_(ws.spreadsheet);
  var existingSheet = ws.spreadsheet.getSheetByName(name);
  var policy = policiesMap[name] ? policiesMap[name].policy : (existingSheet ? 'owner_only' : null);

  if ((policy === 'admin_only' || policy === 'public_read_admin_write') && !session.isAdmin) {
    return { ok: false, error: 'Admin authorization required to add records to "' + name + '".' };
  }

  var recordInput = payload.record || {};
  var keys = Object.keys(recordInput);
  var info = ensureDynamicSheet_(ws.spreadsheet, name, keys);

  if (!policy) {
    var initPolicy = normalizeCollectionPolicy_(payload.policy, 'owner_only');
    if (!session.isAdmin && (initPolicy === 'admin_only' || initPolicy === 'public_read_admin_write')) {
      initPolicy = 'owner_only';
    }
    saveCollectionPolicy_(ws.spreadsheet, name, initPolicy, payload.description || '', session.email);
  }

  var now = nowIso_();
  var customId = payload.id ? clip_(payload.id, 80).replace(/[^a-zA-Z0-9_-]+/g, '_') : '';
  var id = customId || generateId_('rec');
  var fullRecord = {
    id: id,
    ownerUid: session.uid,
    createdAt: now,
    updatedAt: now,
  };
  for (var i = 0; i < keys.length; i++) {
    var col = sanitizeColumnName_(keys[i]);
    if (!col || ['id', 'ownerUid', 'createdAt', 'updatedAt'].indexOf(col) >= 0) continue;
    var val = recordInput[keys[i]];
    fullRecord[col] = (typeof val === 'object' && val !== null)
      ? JSON.stringify(val)
      : sanitizeCell_(val);
  }

  var row = [];
  for (var h = 0; h < info.headers.length; h++) {
    var v = fullRecord[info.headers[h]];
    row.push(v === undefined || v === null ? '' : v);
  }
  info.sheet.appendRow(row);
  clearCollectionsMetaCache_();
  return { ok: true, id: id, record: fullRecord, headers: info.headers };
}

function handleUniversalUpsert_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var name = sanitizeCollectionName_(payload.collection);
  var policy = resolveCollectionPolicy_(ws.spreadsheet, name);
  if ((policy === 'admin_only' || policy === 'public_read_admin_write') && !session.isAdmin) {
    return { ok: false, error: 'Admin authorization required to write to "' + name + '".' };
  }

  var recordInput = payload.record || {};
  var matchField = sanitizeColumnName_(payload.matchField || 'id') || 'id';
  var matchValue = payload.matchValue !== undefined
    ? String(payload.matchValue)
    : (payload.id ? String(payload.id) : (recordInput[matchField] !== undefined ? String(recordInput[matchField]) : ''));

  var sheet = ws.spreadsheet.getSheetByName(name);
  if (sheet && sheet.getLastRow() > 1 && matchValue) {
    var lastCol = sheet.getLastColumn();
    var allHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h || '').trim(); });
    var mIdx = allHeaders.indexOf(matchField);
    var idIdx = allHeaders.indexOf('id');
    if (mIdx >= 0 && idIdx >= 0) {
      var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, allHeaders.length).getValues();
      for (var r = 0; r < rows.length; r++) {
        if (String(rows[r][mIdx]) === matchValue) {
          var existingId = String(rows[r][idIdx]);
          var upd = handleCollectionUpdate_(token, {
            collection: name,
            id: existingId,
            updates: recordInput,
          });
          if (upd && upd.ok) upd.upserted = 'updated';
          return upd;
        }
      }
    }
  }

  var created = handleCollectionCreate_(token, {
    collection: name,
    id: matchField === 'id' ? matchValue : (payload.id || ''),
    record: recordInput,
    policy: payload.policy,
    description: payload.description,
  });
  if (created && created.ok) created.upserted = 'created';
  return created;
}

function handleCollectionUpdate_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var name = sanitizeCollectionName_(payload.collection);
  var policy = resolveCollectionPolicy_(ws.spreadsheet, name);
  if ((policy === 'admin_only' || policy === 'public_read_admin_write') && !session.isAdmin) {
    return { ok: false, error: 'Admin authorization required to edit records in "' + name + '".' };
  }

  var recordId = String(payload.id || '');
  var updatesInput = payload.updates || {};
  if (!recordId) return { ok: false, error: 'Record ID is required.' };

  var keys = Object.keys(updatesInput);
  var info = ensureDynamicSheet_(ws.spreadsheet, name, keys);
  var sheet = info.sheet;
  var headers = info.headers;
  var idIdx = headers.indexOf('id');
  var ownerIdx = headers.indexOf('ownerUid');
  if (idIdx < 0 || sheet.getLastRow() <= 1) return { ok: false, error: 'Record not found.' };

  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
  for (var r = 0; r < values.length; r++) {
    if (String(values[r][idIdx]) === recordId) {
      var ownerUid = ownerIdx >= 0 ? String(values[r][ownerIdx] || '') : '';
      if (ownerUid && ownerUid !== session.uid && !session.isAdmin) {
        return { ok: false, error: 'Only the record creator or admin can edit this row.' };
      }
      var nextRow = values[r].slice();
      for (var k = 0; k < keys.length; k++) {
        var col = sanitizeColumnName_(keys[k]);
        if (!col || ['id', 'ownerUid', 'createdAt'].indexOf(col) >= 0) continue;
        var colIdx = headers.indexOf(col);
        if (colIdx >= 0) {
          var val = updatesInput[keys[k]];
          nextRow[colIdx] = (typeof val === 'object' && val !== null)
            ? JSON.stringify(val)
            : sanitizeCell_(val);
        }
      }
      var updIdx = headers.indexOf('updatedAt');
      if (updIdx >= 0) nextRow[updIdx] = nowIso_();
      sheet.getRange(r + 2, 1, 1, headers.length).setValues([nextRow]);

      var updatedObj = {};
      for (var c = 0; c < headers.length; c++) updatedObj[headers[c]] = nextRow[c];
      return { ok: true, record: updatedObj, headers: headers };
    }
  }
  return { ok: false, error: 'Record not found.' };
}

function handleCollectionDelete_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var recordId = String(payload.id || '');
  var name = sanitizeCollectionName_(payload.collection);
  var policy = resolveCollectionPolicy_(ws.spreadsheet, name);
  if ((policy === 'admin_only' || policy === 'public_read_admin_write') && !session.isAdmin) {
    return { ok: false, error: 'Admin authorization required to delete records in "' + name + '".' };
  }

  var sheet = ws.spreadsheet.getSheetByName(name);
  if (!sheet || sheet.getLastRow() <= 1) return { ok: false, error: 'Record not found.' };

  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  var idIdx = headers.indexOf('id');
  var ownerIdx = headers.indexOf('ownerUid');
  if (idIdx < 0) return { ok: false, error: 'Sheet is missing id column.' };

  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
  for (var r = values.length - 1; r >= 0; r--) {
    if (String(values[r][idIdx]) === recordId) {
      var ownerUid = ownerIdx >= 0 ? String(values[r][ownerIdx] || '') : '';
      if (ownerUid && ownerUid !== session.uid && !session.isAdmin) {
        return { ok: false, error: 'Only the record creator or admin can delete this row.' };
      }
      sheet.deleteRow(r + 2);
      clearCollectionsMetaCache_();
      return { ok: true };
    }
  }
  return { ok: false, error: 'Record not found.' };
}

function mergeSafeExtraJson_(existingRaw, incomingObj) {
  var base = safeJson_(existingRaw, {});
  if (!base || typeof base !== 'object' || Array.isArray(base)) base = {};
  if (!incomingObj || typeof incomingObj !== 'object' || Array.isArray(incomingObj)) {
    return JSON.stringify(base);
  }
  var keys = Object.keys(incomingObj);
  for (var i = 0; i < keys.length; i++) {
    var k = sanitizeColumnName_(keys[i]);
    if (!k || BLOCKED_EXTRA_KEYS_.indexOf(k) >= 0) continue;
    var val = incomingObj[keys[i]];
    if (val === null) {
      delete base[k];
    } else if (typeof val === 'string') {
      base[k] = sanitizeCell_(clip_(val, 4000));
    } else if (typeof val === 'number' || typeof val === 'boolean') {
      base[k] = val;
    } else if (typeof val === 'object') {
      base[k] = val;
    }
  }
  var encoded = JSON.stringify(base);
  if (encoded.length > CONFIG.MAX_EXTRA_JSON_BYTES) {
    throw new Error('Custom extra fields exceed maximum safe JSON size (' + CONFIG.MAX_EXTRA_JSON_BYTES + ' bytes).');
  }
  return encoded;
}

function handleCoreRecordPatch_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var entity = String(payload.entity || '').trim();
  var recordId = String(payload.id || '').trim();
  var extra = payload.extra;

  var ENTITY_RULES = {
    Users: { idCol: 'uid', ownerCol: 'uid', adminOnly: false },
    Jobs: { idCol: 'id', ownerCol: 'employerId', adminOnly: false },
    Applications: { idCol: 'id', ownerCol: 'workerId', secondaryOwnerCol: 'employerId', adminOnly: false },
    Reviews: { idCol: 'id', ownerCol: 'reviewerId', adminOnly: false },
    Payment_Requests: { idCol: 'id', ownerCol: 'uid', adminOnly: true },
    Developer_Apps: { idCol: 'id', ownerCol: '', adminOnly: true },
  };

  var rule = ENTITY_RULES[entity];
  if (!rule) {
    return { ok: false, error: 'Unsupported core entity for extra fields: ' + entity };
  }
  if (!recordId) {
    return { ok: false, error: 'Target record ID is required.' };
  }
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) {
    return { ok: false, error: 'extra object is required.' };
  }
  if (rule.adminOnly && !session.isAdmin) {
    return { ok: false, error: 'Admin authorization required to patch ' + entity + '.' };
  }

  var existing = findRecordByField_(ws.spreadsheet, entity, rule.idCol, recordId);
  if (!existing) {
    return { ok: false, error: entity + ' record not found.' };
  }

  if (!session.isAdmin) {
    var isPrimaryOwner = rule.ownerCol && String(existing[rule.ownerCol] || '') === session.uid;
    var isSecondaryOwner = rule.secondaryOwnerCol && String(existing[rule.secondaryOwnerCol] || '') === session.uid;
    if (!isPrimaryOwner && !isSecondaryOwner) {
      return { ok: false, error: 'You do not have permission to update this ' + entity + ' record.' };
    }
  }

  // Prime Super Admin protection on Users
  if (entity === 'Users' && isPrimeAdminEmail_(existing.email) && !isPrimeAdminEmail_(session.email)) {
    return { ok: false, error: 'Only Prime Super Admin can modify Prime Super Admin fields.' };
  }

  // Non-admin members cannot unlock their own protected profile identity fields
  var safeExtra = Object.assign({}, extra);
  if (entity === 'Users' && !session.isAdmin && safeExtra.profileCoreLocked === false) {
    return { ok: false, error: 'Only Admin can unlock Legal Full Name, Contact, and Location.' };
  }

  var mergedJson = mergeSafeExtraJson_(existing.extraJson, safeExtra);
  var patchObj = { extraJson: mergedJson };
  if (SHEET_SCHEMAS[entity].indexOf('updatedAt') >= 0) {
    patchObj.updatedAt = nowIso_();
  }
  updateRowByField_(ws.spreadsheet, entity, rule.idCol, recordId, patchObj);

  return {
    ok: true,
    entity: entity,
    id: recordId,
    extra: safeJson_(mergedJson, {}),
  };
}

function handleUniversalKvGet_(token, payload) {
  var ws = ensureWorkspace_();
  var session = token ? verifySession_(ws.spreadsheet, token) : null;
  var isAdm = Boolean(session && session.isAdmin);
  var prefix = sanitizeColumnName_(payload.namespace || 'FEATURE_').toUpperCase();
  var keyFilter = payload.key ? sanitizeColumnName_(payload.key).toUpperCase() : '';

  var rows = readRecords_(ws.spreadsheet, 'App_Config');
  var entries = {};
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i].key || '').trim();
    if (!k || PROTECTED_INTERNAL_CONFIG_KEYS.indexOf(k) >= 0) continue;
    if (keyFilter && k !== keyFilter) continue;
    if (!keyFilter && prefix && k.indexOf(prefix) !== 0) continue;
    var scope = String(rows[i].scope || 'private');
    if (scope !== 'public' && !isAdm) continue;
    if (String(rows[i].isActive || 'true').toLowerCase() === 'false' && !isAdm) continue;
    entries[k] = {
      key: k,
      value: safeJson_(rows[i].value, String(rows[i].value || '')),
      rawValue: String(rows[i].value || ''),
      scope: scope,
      label: String(rows[i].label || k),
      updatedAt: String(rows[i].updatedAt || ''),
    };
  }
  return { ok: true, entries: entries };
}

function handleUniversalKvSet_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) {
    return { ok: false, error: 'Admin authorization required to save feature configuration.' };
  }
  var cleanKey = sanitizeColumnName_(payload.key || '').toUpperCase();
  if (!cleanKey || cleanKey.length < 3) {
    return { ok: false, error: 'Configuration key must be at least 3 characters.' };
  }
  if (PROTECTED_INTERNAL_CONFIG_KEYS.indexOf(cleanKey) >= 0) {
    return { ok: false, error: 'Protected internal key cannot be modified.' };
  }
  var scope = payload.scope === 'public' ? 'public' : 'private';
  var serialized = (typeof payload.value === 'object' && payload.value !== null)
    ? JSON.stringify(payload.value)
    : String(payload.value === undefined || payload.value === null ? '' : payload.value);

  var now = nowIso_();
  var existing = findRecordByField_(ws.spreadsheet, 'App_Config', 'key', cleanKey);
  var rowData = {
    key: cleanKey,
    label: clip_(payload.label || cleanKey, 100),
    value: clip_(serialized, 45000),
    category: clip_(payload.category || 'feature_store', 40),
    scope: scope,
    description: clip_(payload.description || 'Managed by Universal Engine Feature Store', 240),
    isActive: true,
    updatedBy: session.email,
    updatedAt: now,
  };
  if (existing) {
    updateRowByField_(ws.spreadsheet, 'App_Config', 'key', cleanKey, rowData);
  } else {
    appendRecord_(ws.spreadsheet, 'App_Config', rowData);
  }
  return { ok: true, key: cleanKey, scope: scope, updatedAt: now };
}

function handleUniversalKvDelete_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) {
    return { ok: false, error: 'Admin authorization required to delete feature configuration.' };
  }
  var cleanKey = sanitizeColumnName_(payload.key || '').toUpperCase();
  if (!cleanKey || PROTECTED_INTERNAL_CONFIG_KEYS.indexOf(cleanKey) >= 0) {
    return { ok: false, error: 'Invalid or protected key.' };
  }
  deleteRowByField_(ws.spreadsheet, 'App_Config', 'key', cleanKey);
  return { ok: true, key: cleanKey };
}

function handleUniversalNotify_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var title = clip_(payload.title || '', 120);
  var message = clip_(payload.message || '', 500);
  if (!title || !message) {
    return { ok: false, error: 'Notification title and message are required.' };
  }
  var type = sanitizeColumnName_(payload.type || 'system') || 'system';
  var targetView = clip_(payload.targetView || '', 40);
  var jobId = clip_(payload.jobId || '', 80);

  if (payload.broadcast === true) {
    if (!session.isAdmin) {
      return { ok: false, error: 'Only Admin can send broadcast notifications.' };
    }
    var users = readRecords_(ws.spreadsheet, 'Users');
    var sentCount = 0;
    for (var i = 0; i < users.length && sentCount < 500; i++) {
      var targetUid = String(users[i].uid || '');
      if (!targetUid || targetUid === session.uid) continue;
      createNotification_(ws.spreadsheet, {
        recipientUid: targetUid,
        senderUid: session.uid,
        type: type,
        title: title,
        message: message,
        targetView: targetView,
        jobId: jobId,
      });
      sentCount++;
    }
    return { ok: true, broadcast: true, sentCount: sentCount };
  }

  var recipientUid = String(payload.recipientUid || '').trim();
  if (!recipientUid) {
    return { ok: false, error: 'recipientUid is required.' };
  }
  createNotification_(ws.spreadsheet, {
    recipientUid: recipientUid,
    senderUid: session.uid,
    type: type,
    title: title,
    message: message,
    targetView: targetView,
    jobId: jobId,
  });
  return { ok: true, recipientUid: recipientUid };
}

function handleUniversalBatch_(token, payload) {
  var ws = ensureWorkspace_();
  requireAuth_(ws.spreadsheet, token);
  var ops = Array.isArray(payload.operations) ? payload.operations : [];
  if (ops.length === 0) {
    return { ok: false, error: 'operations array is required.' };
  }
  if (ops.length > CONFIG.MAX_BATCH_OPS) {
    return { ok: false, error: 'Maximum ' + CONFIG.MAX_BATCH_OPS + ' operations allowed per batch.' };
  }

  var results = [];
  var allOk = true;
  for (var i = 0; i < ops.length; i++) {
    var step = ops[i] || {};
    var op = String(step.op || '').trim();
    var stepPayload = step.payload || {};
    var stepRes;
    try {
      switch (op) {
        case 'ensure_collection':
          stepRes = handleEnsureCollection_(token, stepPayload);
          break;
        case 'collection_create':
          stepRes = handleCollectionCreate_(token, stepPayload);
          break;
        case 'collection_upsert':
          stepRes = handleUniversalUpsert_(token, stepPayload);
          break;
        case 'collection_update':
          stepRes = handleCollectionUpdate_(token, stepPayload);
          break;
        case 'collection_delete':
          stepRes = handleCollectionDelete_(token, stepPayload);
          break;
        case 'core_record_patch':
          stepRes = handleCoreRecordPatch_(token, stepPayload);
          break;
        case 'kv_set':
          stepRes = handleUniversalKvSet_(token, stepPayload);
          break;
        case 'kv_delete':
          stepRes = handleUniversalKvDelete_(token, stepPayload);
          break;
        case 'notify_create':
          stepRes = handleUniversalNotify_(token, stepPayload);
          break;
        default:
          stepRes = { ok: false, error: 'Unsupported batch op: ' + op };
      }
    } catch (err) {
      stepRes = { ok: false, error: String(err && err.message ? err.message : err) };
    }
    var okFlag = Boolean(stepRes && stepRes.ok);
    if (!okFlag) allOk = false;
    results.push({
      index: i,
      op: op,
      ok: okFlag,
      result: okFlag ? stepRes : undefined,
      error: okFlag ? undefined : (stepRes && stepRes.error ? stepRes.error : 'Operation failed'),
    });
  }

  return {
    ok: allOk,
    totalOps: ops.length,
    results: results,
  };
}

// ==================== ADMIN ACTIONS ====================

function handleAdminVerify_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin authorization required.' };
  var status = payload.status === 'verified' ? 'verified' : 'rejected';
  var targetUid = String(payload.targetUid || '');
  var note = clip_(payload.note || '', 240);

  var targetUser = findRecordByField_(ws.spreadsheet, 'Users', 'uid', targetUid);
  var existingDocs = targetUser ? safeJson_(targetUser.kycDocumentsJson, []) : [];
  var now = nowIso_();
  var reviewerName = clip_(session.displayName || session.email || 'Platform Admin', 80);
  var updatedDocs = Array.isArray(existingDocs)
    ? existingDocs.map(function (d) {
        var nextDoc = Object.assign({}, d, {
          submittedAt: d.submittedAt || d.addedAt || now,
          reviewedAt: now,
          reviewedBy: reviewerName,
          lockState: status === 'verified' ? 'permanent' : 'temporary',
        });
        if (status === 'verified') {
          nextDoc.approvedAt = now;
          delete nextDoc.rejectedAt;
          delete nextDoc.rejectionReason;
        } else {
          nextDoc.rejectedAt = now;
          nextDoc.rejectionReason = note || 'Please re-check your ID details.';
        }
        return nextDoc;
      })
    : [];

  updateRowByField_(ws.spreadsheet, 'Users', 'uid', targetUid, {
    verificationStatus: status,
    verificationNote: note,
    kycDocumentsJson: JSON.stringify(updatedDocs),
    updatedAt: now,
  });
  createNotification_(ws.spreadsheet, {
    recipientUid: targetUid,
    senderUid: session.uid,
    type: 'verification_update',
    title: status === 'verified' ? 'Your KYC is Approved!' : 'KYC Needs Resubmission',
    message: status === 'verified'
      ? ('Your Work Workers Verified badge is now live (approved by ' + reviewerName + ').')
      : ('Admin note: ' + (note || 'Please re-check your ID details.')),
    targetView: 'profile',
  });
  return {
    ok: true,
    verificationStatus: status,
    reviewedAt: now,
    reviewedBy: reviewerName,
    kycDocuments: updatedDocs,
  };
}

function handleAdminSuspend_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin authorization required.' };
  var targetUid = String(payload.targetUid || '');
  var targetRow = findRecordByField_(ws.spreadsheet, 'Users', 'uid', targetUid);
  if (targetRow && isPrimeAdminEmail_(targetRow.email)) {
    return { ok: false, error: 'Prime Super Admin account cannot be suspended.' };
  }
  var suspend = Boolean(payload.suspend);
  updateRowByField_(ws.spreadsheet, 'Users', 'uid', targetUid, {
    accountStatus: suspend ? 'suspended' : 'active',
    isPublic: !suspend,
    updatedAt: nowIso_(),
  });
  return { ok: true };
}

function handleAdminModerateJob_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin authorization required.' };
  var jobId = String(payload.jobId || '');
  if (payload.action === 'delete') {
    deleteRowByField_(ws.spreadsheet, 'Jobs', 'id', jobId);
    return { ok: true };
  }
  var reopen = payload.action === 'reopen';
  updateRowByField_(ws.spreadsheet, 'Jobs', 'id', jobId, {
    status: reopen ? 'open' : 'paused',
    isPublic: reopen,
    updatedAt: nowIso_(),
  });
  return { ok: true };
}

function handleAdminResolveDispute_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin authorization required.' };
  var job = findRecordByField_(ws.spreadsheet, 'Jobs', 'id', String(payload.jobId || ''));
  if (!job) return { ok: false, error: 'Job not found.' };

  var isRelease = payload.resolution === 'release_worker';
  var workerUid = String(job.assignedWorkerId || job.employerId);
  var now = nowIso_();

  updateRowByField_(ws.spreadsheet, 'Jobs', 'id', String(job.id), {
    status: isRelease ? 'completed' : 'cancelled',
    escrowStatus: isRelease ? 'released' : 'refunded',
    updatedAt: now,
  });

  var participants = (isRelease && workerUid !== String(job.employerId))
    ? [String(job.employerId), workerUid]
    : [String(job.employerId)];

  appendRecord_(ws.spreadsheet, 'Transactions', {
    id: generateId_('tx'),
    fromUid: String(job.employerId),
    toUid: isRelease ? workerUid : String(job.employerId),
    participantIdsJson: JSON.stringify(participants),
    jobId: String(job.id),
    type: isRelease ? 'escrow_release' : 'escrow_refund',
    method: 'wallet',
    amount: Number(job.payAmount) || 0,
    status: isRelease ? 'completed' : 'refunded',
    reference: 'ADM-' + String(job.id).slice(-6).toUpperCase(),
    label: clip_((isRelease ? 'Admin dispute payout: ' : 'Admin dispute refund: ') + job.title, 140),
    createdAt: now,
    updatedAt: now,
  });

  createNotification_(ws.spreadsheet, {
    recipientUid: isRelease ? workerUid : String(job.employerId),
    senderUid: session.uid,
    type: 'payment_released',
    title: isRelease ? 'Dispute resolved — Payment released' : 'Dispute resolved — Escrow refunded',
    message: 'Admin resolved the dispute on "' + job.title + '" (₹' + job.payAmount + ').',
    targetView: 'wallet',
    jobId: String(job.id),
  });
  return { ok: true };
}

// ==================== APP CONFIG & API KEYS ENGINE (ADMIN-ONLY) ====================

function maskConfigSecret_(raw) {
  var s = String(raw || '');
  if (!s) return '';
  if (s.length <= 4) return '••••';
  return '••••••••' + s.slice(-4);
}

function getPublicConfigMap_(spreadsheet) {
  var cache = CacheService.getScriptCache();
  try {
    var cached = cache.get('RM_PUBLIC_CFG');
    if (cached) {
      var parsedCache = safeJson_(cached, null);
      if (parsedCache && typeof parsedCache === 'object') return parsedCache;
    }
  } catch (eC) {}

  var out = {};
  // Seed non-secret public defaults from Apps Script Script Properties (overridden by App_Config sheet if set)
  var envMapsKey = getScriptEnv_('GOOGLE_MAPS_API_KEY', '') || getScriptEnv_('VITE_GOOGLE_MAPS_API_KEY', '');
  if (envMapsKey) out.GOOGLE_MAPS_API_KEY = envMapsKey;
  var envShareUrl = getScriptEnv_('APP_SHARE_URL', '');
  if (envShareUrl) out.APP_SHARE_URL = envShareUrl;
  var envVideoUrl = getScriptEnv_('SCIFI_VIDEO_URL', '') || getScriptEnv_('VITE_SCIFI_VIDEO_URL', '');
  if (envVideoUrl) out.SCIFI_VIDEO_URL = envVideoUrl;
  var envHelp = getScriptEnv_('ADMIN_WHATSAPP_HELP', '');
  if (envHelp) out.ADMIN_WHATSAPP_HELP = envHelp;

  var rows = readRecords_(spreadsheet, 'App_Config');
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var key = String(r.key || '').trim();
    var scope = String(r.scope || 'public_client');
    var active = toBool_(r.isActive);
    if (key && active && scope === 'public_client') {
      out[key] = String(r.value || '');
    }
  }
  try {
    cache.put('RM_PUBLIC_CFG', JSON.stringify(out), getCacheTtlSeconds_());
  } catch (ePut) {}
  return out;
}

function parseConfigRowForAdmin_(r) {
  var scope = String(r.scope || 'public_client') === 'server_private' ? 'server_private' : 'public_client';
  var rawVal = String(r.value || '');
  return {
    key: String(r.key || ''),
    label: String(r.label || r.key || ''),
    value: scope === 'public_client' ? rawVal : '',
    maskedValue: maskConfigSecret_(rawVal),
    hasValue: rawVal.length > 0,
    category: String(r.category || 'custom'),
    scope: scope,
    description: String(r.description || ''),
    isActive: toBool_(r.isActive),
    updatedBy: String(r.updatedBy || ''),
    updatedAt: String(r.updatedAt || ''),
  };
}

function handleAdminConfigList_(token) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin authorization required.' };
  var rows = readRecords_(ws.spreadsheet, 'App_Config');
  var entries = [];
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i].key || '').trim().toUpperCase();
    if (PROTECTED_INTERNAL_CONFIG_KEYS.indexOf(k) >= 0) continue;
    entries.push(parseConfigRowForAdmin_(rows[i]));
  }
  return {
    ok: true,
    entries: entries,
    publicConfig: getPublicConfigMap_(ws.spreadsheet),
  };
}

function handleAdminConfigSave_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin authorization required.' };

  var rawKey = String(payload.key || '').trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_');
  if (!/^[A-Z][A-Z0-9_]{1,49}$/.test(rawKey)) {
    return { ok: false, error: 'Config key must be 2–50 uppercase letters, digits, or underscores (e.g. GOOGLE_MAPS_API_KEY).' };
  }
  if (PROTECTED_INTERNAL_CONFIG_KEYS.indexOf(rawKey) >= 0) {
    return { ok: false, error: 'This internal security key can only be modified via App Controller.' };
  }

  var allowedScopes = ['public_client', 'server_private'];
  var scope = allowedScopes.indexOf(String(payload.scope || '')) >= 0 ? String(payload.scope) : 'public_client';
  var allowedCategories = ['maps', 'payments', 'messaging', 'analytics', 'branding', 'custom'];
  var category = allowedCategories.indexOf(String(payload.category || '')) >= 0 ? String(payload.category) : 'custom';

  var label = clip_(payload.label || rawKey, 80);
  var description = clip_(payload.description || '', 260);
  var incomingVal = payload.value !== undefined && payload.value !== null ? String(payload.value).trim() : '';
  if (incomingVal.length > 2000) {
    return { ok: false, error: 'Value exceeds 2000 character limit.' };
  }
  var isActive = payload.isActive === undefined ? true : Boolean(payload.isActive);
  var now = nowIso_();

  var existing = findRecordByField_(ws.spreadsheet, 'App_Config', 'key', rawKey);
  if (existing) {
    // Preserve stored private secret if admin updates metadata/toggle without re-entering secret
    var finalValue = (scope === 'server_private' && !incomingVal && existing.value)
      ? String(existing.value)
      : incomingVal;
    updateRowByField_(ws.spreadsheet, 'App_Config', 'key', rawKey, {
      label: label,
      value: finalValue,
      category: category,
      scope: scope,
      description: description,
      isActive: isActive,
      updatedBy: session.email,
      updatedAt: now,
    });
  } else {
    appendRecord_(ws.spreadsheet, 'App_Config', {
      key: rawKey,
      label: label,
      value: incomingVal,
      category: category,
      scope: scope,
      description: description,
      isActive: isActive,
      updatedBy: session.email,
      updatedAt: now,
    });
  }

  var updatedRow = findRecordByField_(ws.spreadsheet, 'App_Config', 'key', rawKey);
  return {
    ok: true,
    entry: parseConfigRowForAdmin_(updatedRow),
    publicConfig: getPublicConfigMap_(ws.spreadsheet),
  };
}

function handleAdminConfigDelete_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin authorization required.' };

  var rawKey = String(payload.key || '').trim().toUpperCase();
  if (!rawKey) return { ok: false, error: 'Config key is required.' };
  if (PROTECTED_INTERNAL_CONFIG_KEYS.indexOf(rawKey) >= 0) {
    return { ok: false, error: 'Protected App Controller security keys cannot be deleted.' };
  }

  var deleted = deleteRowByField_(ws.spreadsheet, 'App_Config', 'key', rawKey);
  if (!deleted) return { ok: false, error: 'Config key not found.' };

  return {
    ok: true,
    publicConfig: getPublicConfigMap_(ws.spreadsheet),
  };
}

// ==================== APP CONTROLLER (PIN GATE & MULTI-ADMIN REGISTRY) ====================

function upsertInternalConfig_(spreadsheet, key, value, label, description, actor) {
  var now = nowIso_();
  var existing = findRecordByField_(spreadsheet, 'App_Config', 'key', key);
  if (existing) {
    updateRowByField_(spreadsheet, 'App_Config', 'key', key, {
      label: label,
      value: value,
      category: 'custom',
      scope: 'server_private',
      description: description,
      isActive: true,
      updatedBy: actor || 'system',
      updatedAt: now,
    });
  } else {
    appendRecord_(spreadsheet, 'App_Config', {
      key: key,
      label: label,
      value: value,
      category: 'custom',
      scope: 'server_private',
      description: description,
      isActive: true,
      updatedBy: actor || 'system',
      updatedAt: now,
    });
  }
}

function ensureControllerPinInitialized_(spreadsheet) {
  var hashRow = findRecordByField_(spreadsheet, 'App_Config', 'key', 'CONTROLLER_PIN_HASH');
  var saltRow = findRecordByField_(spreadsheet, 'App_Config', 'key', 'CONTROLLER_PIN_SALT');
  if (hashRow && saltRow && String(hashRow.value || '') && String(saltRow.value || '')) {
    return {
      hash: String(hashRow.value),
      salt: String(saltRow.value),
    };
  }
  var envPin =
    getScriptEnv_('CONTROLLER_PIN', '') ||
    getScriptEnv_('DEFAULT_CONTROLLER_PIN', '') ||
    getScriptEnv_('VITE_CONTROLLER_PIN', '');
  if (!/^\d{6}$/.test(envPin)) {
    return null;
  }
  var salt = Utilities.getUuid();
  var hash = hashPassword_(String(envPin), salt);
  upsertInternalConfig_(
    spreadsheet,
    'CONTROLLER_PIN_SALT',
    salt,
    'App Controller PIN Salt',
    'Server-private cryptographic salt for App Controller PIN.',
    'system'
  );
  upsertInternalConfig_(
    spreadsheet,
    'CONTROLLER_PIN_HASH',
    hash,
    'App Controller PIN Hash',
    'Server-private salted SHA-256 hash of App Controller PIN.',
    'system'
  );
  return { hash: hash, salt: salt };
}

function createControllerSession_() {
  var rawToken = 'ctrl_' + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var tokenHash = sha256Hex_(rawToken);
  var expiresAt = new Date(Date.now() + CONFIG.CONTROLLER_TTL_SECONDS * 1000).toISOString();
  try {
    CacheService.getScriptCache().put(
      'RM_CTRL_' + tokenHash,
      JSON.stringify({ ok: true, expiresAt: expiresAt }),
      CONFIG.CONTROLLER_TTL_SECONDS
    );
  } catch (e) {
    // Ignore cache failure
  }
  return { controllerToken: rawToken, expiresAt: expiresAt };
}

function verifyControllerToken_(controllerToken) {
  if (!controllerToken || typeof controllerToken !== 'string') return false;
  var tokenHash = sha256Hex_(controllerToken);
  try {
    var cached = CacheService.getScriptCache().get('RM_CTRL_' + tokenHash);
    if (!cached) return false;
    var parsed = safeJson_(cached, null);
    if (!parsed || Date.parse(String(parsed.expiresAt || '')) <= Date.now()) return false;
    return true;
  } catch (e) {
    return false;
  }
}

function handleControllerVerifyPin_(payload) {
  var pin = String((payload && payload.pin) || '').trim();
  if (!/^\d{6}$/.test(pin)) {
    return { ok: false, error: 'Please enter a valid 6-digit numeric PIN.' };
  }
  var ws = ensureWorkspace_();
  var stored = ensureControllerPinInitialized_(ws.spreadsheet);
  if (!stored) {
    return {
      ok: false,
      error: 'App Controller PIN is not configured yet. Add CONTROLLER_PIN (6 digits) in Apps Script Project Settings -> Script properties.',
    };
  }
  var computed = hashPassword_(pin, stored.salt);
  if (!timingSafeEqual_(computed, stored.hash)) {
    return { ok: false, error: 'Incorrect App Controller PIN. Please try again.' };
  }
  var ctrlSession = createControllerSession_();
  return {
    ok: true,
    controllerToken: ctrlSession.controllerToken,
    expiresAt: ctrlSession.expiresAt,
  };
}

function handleControllerSyncFirebaseEnv_(token, controllerToken, payload) {
  var authorized = verifyControllerToken_(controllerToken);
  if (!authorized && (token || EXEC_FIREBASE_AUTH_.idToken)) {
    var wsAuth = ensureWorkspace_();
    var sess = verifySession_(wsAuth.spreadsheet, token);
    if (sess && (isPrimeAdminEmail_(sess.email) || sess.isAdmin)) {
      authorized = true;
    }
  }
  if (!authorized) {
    return { ok: false, error: 'Controller PIN or Admin Google session required to sync Firebase environment.' };
  }
  var projectId = clip_(String((payload && payload.projectId) || '').trim(), 120);
  var apiKey = clip_(String((payload && payload.apiKey) || '').trim(), 200);
  var props = PropertiesService.getScriptProperties();
  var updated = [];
  if (projectId) {
    props.setProperty('FIREBASE_PROJECT_ID', projectId);
    updated.push('FIREBASE_PROJECT_ID');
  }
  if (apiKey) {
    props.setProperty('FIREBASE_API_KEY', apiKey);
    updated.push('FIREBASE_API_KEY');
  }
  EXEC_PROPS_CACHE_ = null;
  return { ok: true, updated: updated, skipFlush: true };
}

function handleControllerChangePin_(controllerToken, payload) {
  if (!verifyControllerToken_(controllerToken)) {
    return { ok: false, error: 'App Controller session expired. Please unlock with your PIN again.' };
  }
  var currentPin = String((payload && payload.currentPin) || '').trim();
  var newPin = String((payload && payload.newPin) || '').trim();
  if (!/^\d{6}$/.test(currentPin) || !/^\d{6}$/.test(newPin)) {
    return { ok: false, error: 'Both current PIN and new PIN must be 6 numeric digits.' };
  }

  var ws = ensureWorkspace_();
  var stored = ensureControllerPinInitialized_(ws.spreadsheet);
  if (!stored) {
    return { ok: false, error: 'App Controller PIN is not configured yet.' };
  }
  var computedCurrent = hashPassword_(currentPin, stored.salt);
  if (!timingSafeEqual_(computedCurrent, stored.hash)) {
    return { ok: false, error: 'Current PIN does not match.' };
  }

  var newSalt = Utilities.getUuid();
  var newHash = hashPassword_(newPin, newSalt);
  upsertInternalConfig_(
    ws.spreadsheet,
    'CONTROLLER_PIN_SALT',
    newSalt,
    'App Controller PIN Salt',
    'Server-private cryptographic salt for App Controller PIN.',
    'controller'
  );
  upsertInternalConfig_(
    ws.spreadsheet,
    'CONTROLLER_PIN_HASH',
    newHash,
    'App Controller PIN Hash',
    'Server-private salted SHA-256 hash of App Controller PIN.',
    'controller'
  );

  var freshSession = createControllerSession_();
  return {
    ok: true,
    controllerToken: freshSession.controllerToken,
    expiresAt: freshSession.expiresAt,
  };
}

function parseAdminRow_(r) {
  return {
    id: String(r.id || ''),
    uid: String(r.uid || ''),
    displayName: String(r.displayName || ''),
    email: normalizeEmail_(r.email),
    phone: String(r.phone || ''),
    designation: String(r.designation || 'App Administrator'),
    city: String(r.city || getDefaultCity_()),
    address: String(r.address || ''),
    notes: String(r.notes || ''),
    status: String(r.status || 'active'),
    isBootstrap: isPrimeAdminEmail_(r.email),
    addedBy: String(r.addedBy || ''),
    createdAt: String(r.createdAt || ''),
    updatedAt: String(r.updatedAt || ''),
  };
}

function handleControllerAdminsList_(token, controllerToken) {
  var ws = ensureWorkspace_();
  var authorized = verifyControllerToken_(controllerToken);
  if (!authorized && token) {
    var sess = verifySession_(ws.spreadsheet, token);
    if (sess && sess.isAdmin) authorized = true;
  }
  if (!authorized) {
    return { ok: false, error: 'Unlock App Controller with PIN to view registered admins.' };
  }

  var rows = readRecords_(ws.spreadsheet, 'Admins');
  var admins = [];
  var hasBootstrap = false;
  var bootEmail = getPrimeAdminEmail_();

  for (var i = 0; i < rows.length; i++) {
    var parsed = parseAdminRow_(rows[i]);
    if (bootEmail && parsed.email === bootEmail) hasBootstrap = true;
    admins.push(parsed);
  }

  if (bootEmail && !hasBootstrap) {
    var bootUser = findRecordByField_(ws.spreadsheet, 'Users', 'email', bootEmail);
    admins.unshift({
      id: 'adm_bootstrap',
      uid: bootUser ? String(bootUser.uid) : 'bootstrap_admin',
      displayName: bootUser ? String(bootUser.displayName || 'Primary Super Admin') : 'Primary Super Admin',
      email: bootEmail,
      phone: bootUser ? String(bootUser.phone || '') : '',
      designation: 'Primary Super Admin',
      city: bootUser ? String(bootUser.city || getDefaultCity_()) : getDefaultCity_(),
      address: bootUser ? String(bootUser.fullAddress || '') : '',
      notes: 'Primary Super Admin configured via environment properties',
      status: 'active',
      isBootstrap: true,
      addedBy: 'system',
      createdAt: bootUser ? String(bootUser.createdAt || '') : '',
      updatedAt: bootUser ? String(bootUser.updatedAt || '') : '',
    });
  }

  return { ok: true, admins: admins };
}

function handleControllerAdminRegister_(token, controllerToken, payload) {
  var ws = ensureWorkspace_();
  var authorized = verifyControllerToken_(controllerToken);
  var actor = 'controller';
  if (token || EXEC_FIREBASE_AUTH_.idToken) {
    var actorSess = verifySession_(ws.spreadsheet, token);
    if (actorSess) {
      if (actorSess.email) actor = actorSess.email;
      if (!authorized && (isPrimeAdminEmail_(actorSess.email) || actorSess.isAdmin)) {
        authorized = true;
      }
    }
  }
  if (!authorized) {
    return { ok: false, error: 'App Controller PIN or Prime Admin login required to register a Co-Admin.' };
  }

  var displayName = clip_(String(payload.displayName || '').trim(), 80);
  var email = normalizeEmail_(payload.email);
  var phone = clip_(String(payload.phone || '').trim(), 24);
  var designation = clip_(String(payload.designation || 'Co-Admin').trim(), 80);
  var city = clip_(String(payload.city || getDefaultCity_()).trim(), 80);
  var address = clip_(String(payload.address || '').trim(), 240);
  var notes = clip_(String(payload.notes || '').trim(), 300);
  var password = String(payload.password || '');
  var providedUid = clip_(String(payload.uid || '').trim(), 120);

  if (displayName.length < 2) {
    displayName = email && email.indexOf('@') > 0 ? email.split('@')[0] : 'Co-Admin';
  }
  if (!email || email.indexOf('@') < 1 || email.indexOf('.') < 3) {
    return { ok: false, error: 'Please enter a valid Co-Admin email address.' };
  }

  var now = nowIso_();
  var users = readRecords_(ws.spreadsheet, 'Users');
  var existingUser = null;
  for (var u = 0; u < users.length; u++) {
    if ((providedUid && String(users[u].uid || '') === providedUid) || normalizeEmail_(users[u].email) === email) {
      existingUser = users[u];
      break;
    }
  }

  var uid = '';
  if (existingUser) {
    uid = String(existingUser.uid);
    var userUpdates = {
      role: 'admin',
      displayName: displayName,
      city: city,
      fullAddress: address || String(existingUser.fullAddress || ''),
      accountStatus: 'active',
      updatedAt: now,
    };
    if (phone) userUpdates.phone = phone;
    if (password.length >= 6 && password.length <= 128) {
      var updatedSalt = Utilities.getUuid();
      userUpdates.passwordSalt = updatedSalt;
      userUpdates.passwordHash = hashPassword_(password, updatedSalt);
    }
    updateRowByField_(ws.spreadsheet, 'Users', 'uid', uid, userUpdates);
  } else {
    uid = providedUid || generateId_('usr');
    var salt = password.length >= 6 && password.length <= 128 ? Utilities.getUuid() : '';
    var passwordHash = salt ? hashPassword_(password, salt) : '';
    appendRecord_(ws.spreadsheet, 'Users', {
      uid: uid,
      email: email,
      passwordHash: passwordHash,
      passwordSalt: salt,
      role: 'admin',
      displayName: displayName,
      businessName: designation,
      phone: phone,
      city: city,
      fullAddress: address,
      skillsJson: '[]',
      bio: notes || (designation + ' — Work Workers'),
      avatarUrl: '',
      coverTheme: 'indigo',
      socialWhatsApp: phone,
      socialLinkedIn: '',
      socialInstagram: '',
      availableForWork: false,
      idType: 'none',
      idLastFour: '',
      businessRegNote: '',
      verificationNote: 'Co-Admin authorized via Google Sign-In',
      verificationStatus: 'verified',
      accountStatus: 'active',
      isPublic: true,
      ratingAvg: 5,
      ratingCount: 0,
      completedJobs: 0,
      themeMode: 'light',
      accentTheme: 'royal',
      layoutDensity: 'comfortable',
      language: 'en',
      pushEnabled: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  var existingAdmins = readRecords_(ws.spreadsheet, 'Admins');
  var existingAdmin = null;
  for (var a = 0; a < existingAdmins.length; a++) {
    if (normalizeEmail_(existingAdmins[a].email) === email) {
      existingAdmin = existingAdmins[a];
      break;
    }
  }

  var adminRecord;
  if (existingAdmin) {
    updateRowByField_(ws.spreadsheet, 'Admins', 'id', String(existingAdmin.id), {
      uid: uid,
      displayName: displayName,
      phone: phone || String(existingAdmin.phone || ''),
      designation: designation,
      city: city,
      address: address,
      notes: notes,
      status: 'active',
      updatedAt: now,
    });
    adminRecord = findRecordByField_(ws.spreadsheet, 'Admins', 'id', String(existingAdmin.id));
  } else {
    var adminId = generateId_('adm');
    adminRecord = {
      id: adminId,
      uid: uid,
      displayName: displayName,
      email: email,
      phone: phone,
      designation: designation,
      city: city,
      address: address,
      notes: notes,
      status: 'active',
      addedBy: actor,
      createdAt: now,
      updatedAt: now,
    };
    appendRecord_(ws.spreadsheet, 'Admins', adminRecord);
  }

  try {
    var cache = CacheService.getScriptCache();
    cache.remove('RM_ADMIN_EMAILS');
    cache.remove('RM_PUBLIC_SNAP');
  } catch (e) {}
  invalidateSheetMemCache_(ws.spreadsheet, 'Users');
  invalidateSheetMemCache_(ws.spreadsheet, 'Admins');

  return {
    ok: true,
    admin: parseAdminRow_(adminRecord),
  };
}

function handleControllerAdminUpdateStatus_(token, controllerToken, payload) {
  var ws = ensureWorkspace_();
  var authorized = verifyControllerToken_(controllerToken);
  if (!authorized && (token || EXEC_FIREBASE_AUTH_.idToken)) {
    var actorSess = verifySession_(ws.spreadsheet, token);
    if (actorSess && (isPrimeAdminEmail_(actorSess.email) || actorSess.isAdmin)) {
      authorized = true;
    }
  }
  if (!authorized) {
    return { ok: false, error: 'App Controller PIN or Prime Admin login required to update admin status.' };
  }
  var adminId = String((payload && payload.id) || '').trim();
  var lookupEmail = normalizeEmail_(payload && payload.email);
  var lookupUid = String((payload && payload.uid) || '').trim();
  var nextStatus = String((payload && payload.status) || '').trim();
  if (['active', 'suspended', 'revoked'].indexOf(nextStatus) < 0) {
    return { ok: false, error: 'Invalid admin status.' };
  }
  var rec = adminId ? findRecordByField_(ws.spreadsheet, 'Admins', 'id', adminId) : null;
  if (!rec && lookupUid) {
    rec = findRecordByField_(ws.spreadsheet, 'Admins', 'uid', lookupUid);
  }
  if (!rec && lookupEmail) {
    rec = findRecordByField_(ws.spreadsheet, 'Admins', 'email', lookupEmail);
  }
  var targetEmail = rec ? normalizeEmail_(rec.email) : lookupEmail;
  if (isPrimeAdminEmail_(targetEmail) && nextStatus !== 'active') {
    return { ok: false, error: 'Primary bootstrap admin cannot be suspended or revoked.' };
  }

  if (rec) {
    updateRowByField_(ws.spreadsheet, 'Admins', 'id', String(rec.id), {
      status: nextStatus,
      updatedAt: nowIso_(),
    });
  }
  var targetUid = (rec && rec.uid) ? String(rec.uid) : lookupUid;
  var syncedRole = (isPrimeAdminEmail_(targetEmail) || nextStatus === 'active') ? 'admin' : 'user';
  if (targetUid) {
    updateRowByField_(ws.spreadsheet, 'Users', 'uid', targetUid, {
      role: syncedRole,
      updatedAt: nowIso_(),
    });
  } else if (targetEmail) {
    updateRowByField_(ws.spreadsheet, 'Users', 'email', targetEmail, {
      role: syncedRole,
      updatedAt: nowIso_(),
    });
  }
  try {
    var cache = CacheService.getScriptCache();
    cache.remove('RM_ADMIN_EMAILS');
    cache.remove('RM_PUBLIC_SNAP');
  } catch (e) {}
  invalidateSheetMemCache_(ws.spreadsheet, 'Users');
  invalidateSheetMemCache_(ws.spreadsheet, 'Admins');
  var updated = rec ? findRecordByField_(ws.spreadsheet, 'Admins', 'id', String(rec.id)) : null;
  return {
    ok: true,
    admin: updated ? parseAdminRow_(updated) : null,
  };
}

// ==================== DEVELOPER APPS SHOWCASE (DEDICATED SHEET) ====================

function isSafeDeveloperHttpUrl_(raw) {
  var s = String(raw || '').trim();
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(s);
}

function isSafeDeveloperIconUrl_(raw) {
  var s = String(raw || '').trim();
  if (!s) return true;
  if (isSafeDeveloperHttpUrl_(s)) return true;
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s);
}

function parseDeveloperAppRow_(r) {
  return {
    id: String(r.id || ''),
    name: String(r.name || ''),
    appUrl: String(r.appUrl || ''),
    iconUrl: String(r.iconUrl || ''),
    description: String(r.description || ''),
    platform: String(r.platform || 'Web App'),
    category: String(r.category || 'Business'),
    version: String(r.version || ''),
    ctaLabel: String(r.ctaLabel || 'Try App'),
    whatsappInquiry: r.whatsappInquiry === '' ? true : toBool_(r.whatsappInquiry),
    featured: toBool_(r.featured),
    isActive: r.isActive === '' ? true : toBool_(r.isActive),
    sortOrder: Number(r.sortOrder) || 0,
    createdAt: String(r.createdAt || ''),
    updatedAt: String(r.updatedAt || ''),
  };
}

function sortDeveloperAppsList_(list) {
  return list.sort(function (a, b) {
    if (Boolean(a.featured) !== Boolean(b.featured)) {
      return a.featured ? -1 : 1;
    }
    var sa = Number(a.sortOrder) || 0;
    var sb = Number(b.sortOrder) || 0;
    if (sa !== sb) return sa - sb;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}

function getPublicDeveloperApps_(spreadsheet) {
  var cache = CacheService.getScriptCache();
  try {
    var cached = cache.get('RM_DEV_APPS');
    if (cached) {
      var parsed = safeJson_(cached, null);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (eD) {}
  var sheet = spreadsheet.getSheetByName('Developer_Apps');
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var rows = readRecords_(spreadsheet, 'Developer_Apps').map(parseDeveloperAppRow_);
  var active = sortDeveloperAppsList_(rows.filter(function (item) {
    return item.isActive && item.name && isSafeDeveloperHttpUrl_(item.appUrl);
  }));
  try {
    cache.put('RM_DEV_APPS', JSON.stringify(active), getCacheTtlSeconds_());
  } catch (eDp) {}
  return active;
}

function handleDeveloperAppsList_(controllerToken) {
  var ws = ensureWorkspace_();
  var includeInactive = verifyControllerToken_(controllerToken);
  var rows = readRecords_(ws.spreadsheet, 'Developer_Apps').map(parseDeveloperAppRow_);
  var filtered = includeInactive
    ? rows
    : rows.filter(function (item) {
        return item.isActive && item.name && isSafeDeveloperHttpUrl_(item.appUrl);
      });
  return {
    ok: true,
    apps: sortDeveloperAppsList_(filtered),
    includeInactive: includeInactive,
  };
}

function handleControllerAppSave_(controllerToken, payload) {
  if (!verifyControllerToken_(controllerToken)) {
    return { ok: false, error: 'App Controller PIN unlock required to save Developer Apps.' };
  }
  var ws = ensureWorkspace_();
  var now = nowIso_();
  var existingId = String((payload && payload.id) || '').trim();
  var name = clip_(String((payload && payload.name) || '').trim(), 80);
  var appUrl = clip_(String((payload && payload.appUrl) || '').trim(), 600);
  var iconUrl = clip_(String((payload && payload.iconUrl) || '').trim(), 48000);
  var description = clip_(String((payload && payload.description) || '').trim(), 600);
  var platform = clip_(String((payload && payload.platform) || 'Web App').trim(), 40) || 'Web App';
  var category = clip_(String((payload && payload.category) || 'Business').trim(), 40) || 'Business';
  var version = clip_(String((payload && payload.version) || '').trim(), 24);
  var ctaLabel = clip_(String((payload && payload.ctaLabel) || 'Try App').trim(), 32) || 'Try App';
  var whatsappInquiry = payload && payload.whatsappInquiry !== undefined ? Boolean(payload.whatsappInquiry) : true;
  var featured = Boolean(payload && payload.featured);
  var isActive = payload && payload.isActive !== undefined ? Boolean(payload.isActive) : true;
  var sortOrder = Math.max(0, Math.min(9999, Math.round(Number(payload && payload.sortOrder) || 0)));

  if (name.length < 2) {
    return { ok: false, error: 'Please enter an App Name (at least 2 characters).' };
  }
  if (!isSafeDeveloperHttpUrl_(appUrl)) {
    return { ok: false, error: 'Please enter a valid App Link URL starting with https:// or http://' };
  }
  if (!isSafeDeveloperIconUrl_(iconUrl)) {
    return { ok: false, error: 'Icon must be a valid https:// image URL or uploaded image.' };
  }
  if (description.length < 4) {
    return { ok: false, error: 'Please add a short description explaining what this app does.' };
  }

  if (existingId) {
    var existing = findRecordByField_(ws.spreadsheet, 'Developer_Apps', 'id', existingId);
    if (existing) {
      updateRowByField_(ws.spreadsheet, 'Developer_Apps', 'id', existingId, {
        name: name,
        appUrl: appUrl,
        iconUrl: iconUrl,
        description: description,
        platform: platform,
        category: category,
        version: version,
        ctaLabel: ctaLabel,
        whatsappInquiry: whatsappInquiry,
        featured: featured,
        isActive: isActive,
        sortOrder: sortOrder,
        updatedAt: now,
      });
      var updatedRec = findRecordByField_(ws.spreadsheet, 'Developer_Apps', 'id', existingId);
      return { ok: true, app: parseDeveloperAppRow_(updatedRec) };
    }
  }

  var newRecord = {
    id: generateId_('dapp'),
    name: name,
    appUrl: appUrl,
    iconUrl: iconUrl,
    description: description,
    platform: platform,
    category: category,
    version: version,
    ctaLabel: ctaLabel,
    whatsappInquiry: whatsappInquiry,
    featured: featured,
    isActive: isActive,
    sortOrder: sortOrder,
    createdAt: now,
    updatedAt: now,
  };
  appendRecord_(ws.spreadsheet, 'Developer_Apps', newRecord);
  return { ok: true, app: parseDeveloperAppRow_(newRecord) };
}

function handleControllerAppDelete_(controllerToken, payload) {
  if (!verifyControllerToken_(controllerToken)) {
    return { ok: false, error: 'App Controller PIN unlock required to delete an app.' };
  }
  var appId = String((payload && payload.id) || '').trim();
  if (!appId) return { ok: false, error: 'App ID is required.' };
  var ws = ensureWorkspace_();
  var deleted = deleteRowByField_(ws.spreadsheet, 'Developer_Apps', 'id', appId);
  if (!deleted) return { ok: false, error: 'Developer app record not found.' };
  return { ok: true };
}

function handleControllerAppUploadIcon_(controllerToken, payload) {
  if (!verifyControllerToken_(controllerToken)) {
    return { ok: false, error: 'App Controller PIN unlock required to upload app icons.' };
  }
  var ws = ensureWorkspace_();
  var fileName = clip_(payload.fileName || 'app-icon.webp', 120).replace(/[\\/:*?"<>|]/g, '_');
  var mimeType = String(payload.mimeType || 'image/jpeg');
  var base64Data = String(payload.base64Data || '');

  if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].indexOf(mimeType) < 0) {
    return { ok: false, error: 'Unsupported icon format. Please upload JPG, PNG, WebP, or GIF.' };
  }
  if (!base64Data) {
    return { ok: false, error: 'Missing icon image data.' };
  }
  var bytes = Utilities.base64Decode(base64Data);
  if (bytes.length > CONFIG.MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'Icon file exceeds the 5 MB limit.' };
  }

  var targetFolder = ensureDriveSubfolder_(ws.folder, DRIVE_CATEGORY_FOLDERS.app_icon || 'Developer_App_Icons');
  var blob = Utilities.newBlob(bytes, mimeType, fileName);
  var created = targetFolder.createFile(blob);
  try {
    created.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    // Domain policy may disallow public links; client also keeps compact fallback if needed
  }

  var fileId = created.getId();
  var iconUrl = 'https://lh3.googleusercontent.com/d/' + fileId + '=w400';
  appendRecord_(ws.spreadsheet, 'Drive_Files', {
    id: fileId,
    ownerUid: 'controller',
    category: 'app_icon',
    name: created.getName(),
    mimeType: mimeType,
    size: String(bytes.length),
    webViewLink: created.getUrl(),
    thumbnailLink: iconUrl,
    createdTime: nowIso_(),
    folderName: targetFolder.getName(),
    folderId: targetFolder.getId(),
  });

  return {
    ok: true,
    iconUrl: iconUrl,
    fileId: fileId,
    webViewLink: created.getUrl(),
  };
}

// ==================== LOW-LEVEL SHEET & CRYPTO HELPERS ====================

function sortNotifsForDisplayServer_(list) {
  return list.slice().sort(function (a, b) {
    var ap = a.pinned ? 1 : 0;
    var bp = b.pinned ? 1 : 0;
    if (bp !== ap) return bp - ap;
    var at = a.createdAt ? Date.parse(a.createdAt) || 0 : 0;
    var bt = b.createdAt ? Date.parse(b.createdAt) || 0 : 0;
    return bt - at;
  });
}

function pruneNotificationsForUserServer_(spreadsheet, recipientUid, maxPerUser) {
  var cap = maxPerUser || 10;
  var all = readRecords_(spreadsheet, 'Notifications');
  var userRows = [];
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].recipientUid) === String(recipientUid)) {
      userRows.push({ row: all[i], idx: i });
    }
  }
  userRows.sort(function (a, b) {
    var at = a.row.createdAt ? Date.parse(a.row.createdAt) || 0 : 0;
    var bt = b.row.createdAt ? Date.parse(b.row.createdAt) || 0 : 0;
    if (bt !== at) return bt - at;
    return b.idx - a.idx;
  });
  var protectedCount = 0;
  var regular = [];
  for (var j = 0; j < userRows.length; j++) {
    var r = userRows[j].row;
    if (toBool_(r.pinned) || toBool_(r.saved)) {
      protectedCount += 1;
    } else {
      regular.push(r);
    }
  }
  var regularBudget = Math.max(0, cap - protectedCount);
  for (var k = regularBudget; k < regular.length; k++) {
    deleteRowByField_(spreadsheet, 'Notifications', 'id', String(regular[k].id));
  }
}

function createNotification_(spreadsheet, n) {
  ensureSheetHeadersPresent_(spreadsheet, 'Notifications', ['pinned', 'saved']);
  appendRecord_(spreadsheet, 'Notifications', {
    id: generateId_('notif'),
    recipientUid: n.recipientUid,
    senderUid: n.senderUid,
    type: n.type || 'system',
    title: clip_(n.title || '', 100),
    message: clip_(n.message || '', 300),
    read: false,
    pinned: Boolean(n.pinned),
    saved: Boolean(n.saved),
    targetView: n.targetView || '',
    jobId: n.jobId || '',
    createdAt: nowIso_(),
  });
  pruneNotificationsForUserServer_(spreadsheet, n.recipientUid, 10);
}

var SHEET_HEADER_CACHE_ = {};
var SHEET_HEADER_INDEX_CACHE_ = {};

function getSheetHeaders_(spreadsheet, sheet, sheetName) {
  var cacheKey = spreadsheet.getId() + ':' + sheetName;
  if (SHEET_HEADER_CACHE_[cacheKey]) {
    return SHEET_HEADER_CACHE_[cacheKey];
  }
  var lastCol = sheet.getLastColumn();
  var actual = [];
  if (lastCol <= 0) {
    actual = SHEET_SCHEMAS[sheetName] || [];
  } else {
    var row1 = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    for (var i = 0; i < row1.length; i++) {
      actual.push(String(row1[i] || '').trim());
    }
  }
  var idxMap = {};
  for (var j = 0; j < actual.length; j++) {
    if (actual[j]) idxMap[actual[j]] = j;
  }
  SHEET_HEADER_CACHE_[cacheKey] = actual;
  SHEET_HEADER_INDEX_CACHE_[cacheKey] = idxMap;
  return actual;
}

function getSheetHeaderIndexMap_(spreadsheet, sheet, sheetName) {
  var cacheKey = spreadsheet.getId() + ':' + sheetName;
  if (!SHEET_HEADER_INDEX_CACHE_[cacheKey]) {
    getSheetHeaders_(spreadsheet, sheet, sheetName);
  }
  return SHEET_HEADER_INDEX_CACHE_[cacheKey] || {};
}

function invalidateSheetMemCache_(spreadsheet, sheetName) {
  if (!spreadsheet) return;
  delete EXEC_RECORDS_CACHE_[spreadsheet.getId() + ':' + sheetName];
}

function readRecords_(spreadsheet, sheetName) {
  var cacheKey = spreadsheet.getId() + ':' + sheetName;
  if (EXEC_RECORDS_CACHE_[cacheKey]) {
    return EXEC_RECORDS_CACHE_[cacheKey];
  }
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) {
    EXEC_RECORDS_CACHE_[cacheKey] = [];
    return [];
  }
  var headers = getSheetHeaders_(spreadsheet, sheet, sheetName);
  if (headers.length === 0) return [];
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
  var out = [];
  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    if (row[0] === '' || row[0] === null) continue;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      if (headers[c]) {
        obj[headers[c]] = row[c];
      }
    }
    out.push(obj);
  }
  EXEC_RECORDS_CACHE_[cacheKey] = out;
  return out;
}

function appendRecord_(spreadsheet, sheetName, record) {
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) return;
  var headers = getSheetHeaders_(spreadsheet, sheet, sheetName);
  var row = new Array(headers.length);
  for (var i = 0; i < headers.length; i++) {
    var h = headers[i];
    var val = h ? record[h] : '';
    row[i] = val === undefined || val === null ? '' : sanitizeCell_(val);
  }
  sheet.appendRow(row);
  invalidateSheetMemCache_(spreadsheet, sheetName);
}

function appendRecordsBatch_(spreadsheet, sheetName, records) {
  if (!Array.isArray(records) || records.length === 0) return;
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) return;
  var headers = getSheetHeaders_(spreadsheet, sheet, sheetName);
  var rows = new Array(records.length);
  for (var r = 0; r < records.length; r++) {
    var rec = records[r];
    var row = new Array(headers.length);
    for (var c = 0; c < headers.length; c++) {
      var h = headers[c];
      var val = h ? rec[h] : '';
      row[c] = val === undefined || val === null ? '' : sanitizeCell_(val);
    }
    rows[r] = row;
  }
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);
  invalidateSheetMemCache_(spreadsheet, sheetName);
}

function findRecordByField_(spreadsheet, sheetName, fieldName, fieldVal) {
  var records = readRecords_(spreadsheet, sheetName);
  var target = String(fieldVal);
  for (var i = 0; i < records.length; i++) {
    if (String(records[i][fieldName]) === target) {
      return records[i];
    }
  }
  return null;
}

function updateRowByField_(spreadsheet, sheetName, fieldName, fieldVal, updates) {
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return false;
  var headers = getSheetHeaders_(spreadsheet, sheet, sheetName);
  var idxMap = getSheetHeaderIndexMap_(spreadsheet, sheet, sheetName);
  var keyIdx = idxMap[fieldName];
  if (keyIdx === undefined) return false;

  var lastRow = sheet.getLastRow();
  var keyColValues = sheet.getRange(2, keyIdx + 1, lastRow - 1, 1).getValues();
  var target = String(fieldVal);
  for (var r = 0; r < keyColValues.length; r++) {
    if (String(keyColValues[r][0]) === target) {
      var rowRange = sheet.getRange(r + 2, 1, 1, headers.length);
      var updatedRow = rowRange.getValues()[0];
      for (var k in updates) {
        if (!Object.prototype.hasOwnProperty.call(updates, k)) continue;
        var colIdx = idxMap[k];
        if (colIdx !== undefined) {
          updatedRow[colIdx] = sanitizeCell_(updates[k]);
        }
      }
      rowRange.setValues([updatedRow]);
      invalidateSheetMemCache_(spreadsheet, sheetName);
      return true;
    }
  }
  return false;
}

function deleteRowByField_(spreadsheet, sheetName, fieldName, fieldVal) {
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return false;
  var idxMap = getSheetHeaderIndexMap_(spreadsheet, sheet, sheetName);
  var keyIdx = idxMap[fieldName];
  if (keyIdx === undefined) return false;

  var colValues = sheet.getRange(2, keyIdx + 1, sheet.getLastRow() - 1, 1).getValues();
  var target = String(fieldVal);
  for (var r = colValues.length - 1; r >= 0; r--) {
    if (String(colValues[r][0]) === target) {
      sheet.deleteRow(r + 2);
      invalidateSheetMemCache_(spreadsheet, sheetName);
      return true;
    }
  }
  return false;
}

function toAuthUser_(u, spreadsheet) {
  var email = normalizeEmail_(u.email);
  var isPrime = isPrimeAdminEmail_(email);
  return {
    uid: String(u.uid),
    email: email,
    displayName: String(u.displayName || 'Member'),
    photoURL: String(u.avatarUrl || '') || null,
    isAdmin: isPrime || isAdminEmail_(email, spreadsheet),
    isPrimeAdmin: isPrime,
  };
}

function toPublicProfile_(u, derivedWorkAt, adminEmailSet) {
  var email = normalizeEmail_(u.email);
  var isPrime = isPrimeAdminEmail_(email);
  var isAdm = isPrime || Boolean(adminEmailSet && adminEmailSet[email]);
  var storedWork = String(u.lastWorkAt || '');
  var bestWork = storedWork;
  if (derivedWorkAt) {
    var dMs = Date.parse(String(derivedWorkAt));
    var sMs = Date.parse(storedWork);
    if (!isNaN(dMs) && (isNaN(sMs) || dMs > sMs)) {
      bestWork = String(derivedWorkAt);
    }
  }
  return {
    uid: String(u.uid),
    displayName: String(u.displayName || 'Member'),
    publicDisplayName: String(u.publicDisplayName || '') || undefined,
    businessName: String(u.businessName || ''),
    role: isAdm ? 'admin' : 'user',
    networkIdentity: !isAdm && ['worker', 'employee', 'shop_owner', 'contractor', 'freelancer'].indexOf(String(u.networkIdentity || '').trim()) >= 0
      ? String(u.networkIdentity).trim()
      : undefined,
    city: String(u.city || ''),
    skills: isAdm ? [] : safeJson_(u.skillsJson, []),
    bio: String(u.bio || ''),
    avatarUrl: String(u.avatarUrl || ''),
    coverTheme: String(u.coverTheme || 'saffron'),
    websiteUrl: String(u.websiteUrl || '') || undefined,
    instagramHandle: String(u.instagramHandle || '') || undefined,
    instagramUrl: String(u.instagramUrl || '') || undefined,
    socialWhatsApp: String(u.socialWhatsApp || ''),
    socialLinkedIn: String(u.socialLinkedIn || ''),
    socialInstagram: String(u.socialInstagram || ''),
    profilePhotos: safeJson_(u.profilePhotosJson, []),
    qualifications: isAdm ? [] : safeJson_(u.qualificationsJson, []),
    referralCode: isAdm ? undefined : (String(u.referralCode || '') || undefined),
    referredByUid: isAdm ? undefined : (String(u.referredByUid || '') || undefined),
    subscriptionPlanId: isAdm ? undefined : (String(u.subscriptionPlanId || '') || undefined),
    subscriptionPlanName: isAdm ? undefined : (String(u.subscriptionPlanName || '') || undefined),
    subscriptionStatus: isAdm ? 'none' : String(u.subscriptionStatus || 'none'),
    subscriptionStartsAt: isAdm ? undefined : (String(u.subscriptionStartsAt || '') || undefined),
    subscriptionExpiresAt: isAdm ? undefined : (String(u.subscriptionExpiresAt || '') || undefined),
    availableForWork: isAdm ? false : toBool_(u.availableForWork),
    isAdmin: isAdm || undefined,
    isPrimeAdmin: isPrime || undefined,
    verificationStatus: isAdm ? 'verified' : String(u.verificationStatus || 'unverified'),
    accountStatus: String(u.accountStatus || 'active'),
    isPublic: String(u.isPublic || '').trim().toLowerCase() !== 'false',
    ratingAvg: Number(u.ratingAvg) || 0,
    ratingCount: Number(u.ratingCount) || 0,
    completedJobs: Number(u.completedJobs) || 0,
    lastLoginAt: String(u.lastLoginAt || '') || undefined,
    lastWorkAt: bestWork || undefined,
    extra: safeJson_(u.extraJson, undefined),
    createdAt: String(u.createdAt || ''),
    updatedAt: String(u.updatedAt || ''),
  };
}

function toPrivateUser_(u, viewerIsAdmin, adminEmailSet) {
  var email = normalizeEmail_(u.email);
  var isPrime = isPrimeAdminEmail_(email);
  var isAdm = isPrime || Boolean(adminEmailSet && adminEmailSet[email]);
  var allowKycImages = Boolean(viewerIsAdmin);
  var rawKycDocs = safeJson_(u.kycDocumentsJson, []);
  var safeKycDocs = Array.isArray(rawKycDocs)
    ? rawKycDocs.map(function (doc) {
        if (!doc || typeof doc !== 'object') return doc;
        if (allowKycImages) return doc;
        var stripped = Object.assign({}, doc);
        delete stripped.frontUrl;
        delete stripped.backUrl;
        delete stripped.frontFileId;
        delete stripped.backFileId;
        return stripped;
      })
    : [];
  var parsedExtra = safeJson_(u.extraJson, undefined);
  return {
    uid: String(u.uid),
    email: email,
    role: isAdm ? 'admin' : 'user',
    networkIdentity: !isAdm && ['worker', 'employee', 'shop_owner', 'contractor', 'freelancer'].indexOf(String(u.networkIdentity || '').trim()) >= 0
      ? String(u.networkIdentity).trim()
      : undefined,
    isAdmin: isAdm || undefined,
    isPrimeAdmin: isPrime || undefined,
    phone: String(u.phone || ''),
    fullAddress: String(u.fullAddress || ''),
    upiId: String(u.upiId || '') || undefined,
    referredByCode: isAdm ? undefined : (String(u.referredByCode || '') || undefined),
    referredByUid: isAdm ? undefined : (String(u.referredByUid || '') || undefined),
    idType: isAdm ? 'none' : String(u.idType || 'none'),
    idLastFour: isAdm ? '' : String(u.idLastFour || ''),
    aadhaarMasked: isAdm ? undefined : (String(u.aadhaarMasked || '') || undefined),
    aadhaarFrontFileId: allowKycImages ? (String(u.aadhaarFrontFileId || '') || undefined) : undefined,
    aadhaarFrontUrl: allowKycImages ? (String(u.aadhaarFrontUrl || '') || undefined) : undefined,
    aadhaarBackFileId: allowKycImages ? (String(u.aadhaarBackFileId || '') || undefined) : undefined,
    aadhaarBackUrl: allowKycImages ? (String(u.aadhaarBackUrl || '') || undefined) : undefined,
    aadhaarLocked: String(u.verificationStatus || '') === 'verified',
    kycDocuments: safeKycDocs,
    businessRegNote: String(u.businessRegNote || ''),
    verificationNote: String(u.verificationNote || ''),
    verificationStatus: isAdm ? 'verified' : String(u.verificationStatus || 'unverified'),
    accountStatus: String(u.accountStatus || 'active'),
    pinHash: parsedExtra && parsedExtra.pinHash ? String(parsedExtra.pinHash) : undefined,
    pinSalt: parsedExtra && parsedExtra.pinSalt ? String(parsedExtra.pinSalt) : undefined,
    hasPin: parsedExtra && typeof parsedExtra.hasPin === 'boolean' ? parsedExtra.hasPin : undefined,
    pinSetAt: parsedExtra && parsedExtra.pinSetAt ? String(parsedExtra.pinSetAt) : undefined,
    themeMode: u.themeMode ? String(u.themeMode) : undefined,
    accentTheme: u.accentTheme ? String(u.accentTheme) : undefined,
    layoutDensity: u.layoutDensity ? String(u.layoutDensity) : undefined,
    dpiScale: u.dpiScale ? String(u.dpiScale) : undefined,
    textStyle: u.textStyle ? String(u.textStyle) : undefined,
    cardStyle: u.cardStyle ? String(u.cardStyle) : undefined,
    bottomNavStyle: u.bottomNavStyle ? String(u.bottomNavStyle) : undefined,
    headerStyle: u.headerStyle ? String(u.headerStyle) : undefined,
    sidebarStyle: u.sidebarStyle ? String(u.sidebarStyle) : undefined,
    reducedMotion: u.reducedMotion === '' || u.reducedMotion === undefined ? undefined : toBool_(u.reducedMotion),
    tactileFeedback: u.tactileFeedback === '' || u.tactileFeedback === undefined ? undefined : toBool_(u.tactileFeedback),
    defaultStartTab: u.defaultStartTab ? String(u.defaultStartTab) : undefined,
    defaultMapView: u.defaultMapView ? String(u.defaultMapView) : undefined,
    language: String(u.language || 'en'),
    pushEnabled: toBool_(u.pushEnabled),
    lastLoginAt: String(u.lastLoginAt || '') || undefined,
    lastWorkAt: String(u.lastWorkAt || '') || undefined,
    extra: parsedExtra,
    createdAt: String(u.createdAt || ''),
    updatedAt: String(u.updatedAt || ''),
  };
}

function sanitizeWorkPhotos_(rawList) {
  if (!Array.isArray(rawList)) return [];
  var out = [];
  for (var i = 0; i < rawList.length && out.length < 4; i++) {
    var item = rawList[i];
    if (!item || !item.url) continue;
    var url = String(item.url || '').trim();
    if (!url || url.length > 48000) continue;
    var clean = {
      id: clip_(item.id || ('photo_' + (i + 1)), 80),
      url: url,
      caption: item.caption ? clip_(item.caption, 120) : '',
    };
    if (item.driveFileId) clean.driveFileId = clip_(item.driveFileId, 120);
    if (item.sizeBytes) clean.sizeBytes = Math.max(0, Number(item.sizeBytes) || 0);
    out.push(clean);
  }
  return out;
}

function redactJobContactForViewer_(job, viewerUid, isAdmin, acceptedJobMap) {
  var visibility = job.contactVisibility === 'public' ? 'public' : 'after_approval';
  var canSee =
    visibility === 'public' ||
    Boolean(isAdmin) ||
    (viewerUid && job.employerId === viewerUid) ||
    (viewerUid && job.assignedWorkerId === viewerUid) ||
    Boolean(acceptedJobMap && acceptedJobMap[job.id]);
  var copy = Object.assign({}, job);
  copy.contactVisibility = visibility;
  if (!canSee) {
    delete copy.employerContactPhone;
  }
  return copy;
}

function parseJobRow_(r) {
  var wr = safeJson_(r.wageRangeJson, null);
  var photos = safeJson_(r.workPhotosJson, []);
  return {
    id: String(r.id),
    employerId: String(r.employerId),
    employerName: String(r.employerName || ''),
    shopName: String(r.shopName || ''),
    employerVerified: toBool_(r.employerVerified),
    title: String(r.title || ''),
    category: String(r.category || 'shops'),
    description: String(r.description || ''),
    payAmount: Number(r.payAmount) || 0,
    payUnit: String(r.payUnit || 'daily'),
    wage_range: wr || undefined,
    workersNeeded: Number(r.workersNeeded) || 1,
    shiftTime: String(r.shiftTime || ''),
    address: String(r.address || ''),
    landmark: String(r.landmark || ''),
    city: String(r.city || ''),
    lat: Number(r.lat) || getDefaultLat_(),
    lng: Number(r.lng) || getDefaultLng_(),
    skills: safeJson_(r.skillsJson, []),
    requiredQualifications: safeJson_(r.requiredQualificationsJson, []),
    qualificationNote: String(r.qualificationNote || '') || undefined,
    contactVisibility: String(r.contactVisibility || '') === 'public' ? 'public' : 'after_approval',
    employerContactPhone: String(r.employerContactPhone || '') || undefined,
    workPhotos: Array.isArray(photos) ? photos.slice(0, 4) : [],
    status: String(r.status || 'open'),
    escrowStatus: String(r.escrowStatus || 'unfunded'),
    assignedWorkerId: String(r.assignedWorkerId || '') || undefined,
    assignedWorkerName: String(r.assignedWorkerName || '') || undefined,
    checkInPin: String(r.checkInPin || '') || undefined,
    checkInToken: String(r.checkInToken || '') || undefined,
    checkedInAt: String(r.checkedInAt || '') || undefined,
    payoutPin: String(r.payoutPin || '') || undefined,
    payoutToken: String(r.payoutToken || '') || undefined,
    payoutVerifiedAt: String(r.payoutVerifiedAt || '') || undefined,
    completedAt: String(r.completedAt || '') || undefined,
    finalAdjustmentAmount: r.finalAdjustmentAmount !== '' && r.finalAdjustmentAmount !== undefined ? Number(r.finalAdjustmentAmount) : undefined,
    finalAdjustmentNote: String(r.finalAdjustmentNote || '') || undefined,
    finalTotalPaid: r.finalTotalPaid !== '' && r.finalTotalPaid !== undefined ? Number(r.finalTotalPaid) : undefined,
    completedReceiptId: String(r.completedReceiptId || '') || undefined,
    disputeReason: String(r.disputeReason || '') || undefined,
    isPublic: toBool_(r.isPublic),
    extra: safeJson_(r.extraJson, undefined),
    createdAt: String(r.createdAt || ''),
    updatedAt: String(r.updatedAt || ''),
  };
}

function parseAppRow_(r) {
  return {
    id: String(r.id),
    jobId: String(r.jobId),
    jobTitle: String(r.jobTitle || ''),
    employerId: String(r.employerId),
    workerId: String(r.workerId),
    workerName: String(r.workerName || ''),
    workerVerified: toBool_(r.workerVerified),
    workerPhone: String(r.workerPhone || '') || undefined,
    note: String(r.note || ''),
    eta: String(r.eta || ''),
    status: String(r.status || 'pending'),
    extra: safeJson_(r.extraJson, undefined),
    createdAt: String(r.createdAt || ''),
    updatedAt: String(r.updatedAt || ''),
  };
}

function parseTxRow_(r) {
  return {
    id: String(r.id),
    fromUid: String(r.fromUid),
    toUid: String(r.toUid),
    participantIds: safeJson_(r.participantIdsJson, []),
    jobId: String(r.jobId || '') || undefined,
    type: String(r.type || 'deposit'),
    method: String(r.method || 'upi'),
    amount: Number(r.amount) || 0,
    status: String(r.status || 'completed'),
    reference: String(r.reference || ''),
    label: String(r.label || ''),
    createdAt: String(r.createdAt || ''),
    updatedAt: String(r.updatedAt || ''),
  };
}

function parseReviewRow_(r) {
  return {
    id: String(r.id),
    jobId: String(r.jobId),
    jobTitle: String(r.jobTitle || ''),
    reviewerId: String(r.reviewerId),
    reviewerName: String(r.reviewerName || ''),
    targetUid: String(r.targetUid),
    targetName: String(r.targetName || ''),
    rating: Number(r.rating) || 5,
    tags: safeJson_(r.tagsJson, []),
    comment: String(r.comment || ''),
    isPublic: toBool_(r.isPublic),
    extra: safeJson_(r.extraJson, undefined),
    createdAt: String(r.createdAt || ''),
  };
}

function parseNotifRow_(r) {
  return {
    id: String(r.id),
    recipientUid: String(r.recipientUid),
    senderUid: String(r.senderUid),
    type: String(r.type || 'system'),
    title: String(r.title || ''),
    message: String(r.message || ''),
    read: toBool_(r.read),
    pinned: toBool_(r.pinned),
    saved: toBool_(r.saved),
    targetView: String(r.targetView || '') || undefined,
    jobId: String(r.jobId || '') || undefined,
    createdAt: String(r.createdAt || ''),
  };
}

function parseConnRow_(r) {
  return {
    id: String(r.id),
    followerUid: String(r.followerUid),
    targetUid: String(r.targetUid),
    targetName: String(r.targetName || ''),
    targetRole: String(r.targetRole || 'both'),
    isPinned: toBool_(r.isPinned),
    createdAt: String(r.createdAt || ''),
  };
}

function parseDriveRow_(r) {
  var cat = String(r.category || 'work_proof');
  return {
    id: String(r.id),
    ownerUid: String(r.ownerUid || ''),
    category: cat,
    name: String(r.name || ''),
    mimeType: String(r.mimeType || 'application/octet-stream'),
    size: String(r.size || ''),
    webViewLink: String(r.webViewLink || ''),
    thumbnailLink: String(r.thumbnailLink || '') || undefined,
    createdTime: String(r.createdTime || ''),
    folderName: String(r.folderName || DRIVE_CATEGORY_FOLDERS[cat] || 'Work_Proofs'),
    folderId: String(r.folderId || '') || undefined,
  };
}

function sanitizeCell_(val) {
  if (typeof val !== 'string') return val;
  if (/^[=+\-@\t\r]/.test(val)) {
    return "'" + val;
  }
  return val;
}

function sanitizeFolderName_(raw) {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9 _-]+/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 48);
}

function hashPassword_(password, salt) {
  var hash = salt + ':' + password;
  for (var i = 0; i < CONFIG.HASH_ROUNDS; i++) {
    hash = sha256Hex_(hash + ':' + salt);
  }
  return hash;
}

function sha256Hex_(input) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i];
    if (b < 0) b += 256;
    var part = b.toString(16);
    hex += (part.length === 1 ? '0' : '') + part;
  }
  return hex;
}

function timingSafeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function normalizeEmail_(v) {
  return String(v || '').trim().toLowerCase();
}

function clip_(v, max) {
  return String(v || '').trim().slice(0, max);
}

function toBool_(v) {
  return v === true || String(v).toLowerCase() === 'true';
}

function safeJson_(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(String(raw));
  } catch (e) {
    return fallback;
  }
}

function generateId_(prefix) {
  return prefix + '_' + Date.now() + '_' + Utilities.getUuid().slice(0, 8);
}

function nowIso_() {
  return new Date().toISOString();
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function parsePaymentRequestRow_(r) {
  var purpose = String(r.purpose || 'wallet_topup');
  var adminUpi = String(r.adminUpiId || '');
  var userUpi = String(r.userUpiId || '') || (purpose === 'withdrawal_request' ? adminUpi : '');
  return {
    id: String(r.id),
    uid: String(r.uid),
    userName: String(r.userName || ''),
    userEmail: String(r.userEmail || ''),
    purpose: purpose,
    planId: String(r.planId || '') || undefined,
    planName: String(r.planName || '') || undefined,
    durationDays: Number(r.durationDays) || undefined,
    originalAmount: Number(r.originalAmount) || 0,
    discountAmount: Number(r.discountAmount) || 0,
    finalAmount: Number(r.finalAmount) || 0,
    couponCodeUsed: String(r.couponCodeUsed || '') || undefined,
    referralCodeUsed: String(r.referralCodeUsed || '') || undefined,
    adminUpiId: adminUpi,
    userUpiId: userUpi || undefined,
    utrNumber: String(r.utrNumber || ''),
    receiptImageUrl: String(r.receiptImageUrl || ''),
    status: String(r.status || 'pending'),
    adminNote: String(r.adminNote || '') || undefined,
    reviewedBy: String(r.reviewedBy || '') || undefined,
    reviewedAt: String(r.reviewedAt || '') || undefined,
    extra: safeJson_(r.extraJson, undefined),
    createdAt: String(r.createdAt || ''),
  };
}

function parseCommissionRow_(r) {
  var rawLevel = Number(r.referralLevel);
  var isBuyer = String(r.recipientRole || '') === 'referred_buyer' || rawLevel === 0;
  return {
    id: String(r.id),
    referrerUid: String(r.referrerUid),
    referrerName: String(r.referrerName || ''),
    referrerUpiId: String(r.referrerUpiId || '') || undefined,
    referredUid: String(r.referredUid),
    referredName: String(r.referredName || ''),
    paymentRequestId: String(r.paymentRequestId || ''),
    subscriptionPlanName: String(r.subscriptionPlanName || ''),
    subscriptionAmount: Number(r.subscriptionAmount) || 0,
    referralLevel: isBuyer ? 0 : Math.min(3, Math.max(1, rawLevel || 1)),
    recipientRole: isBuyer ? 'referred_buyer' : 'referrer',
    referralCodeUsed: String(r.referralCodeUsed || '') || undefined,
    commissionPercent: Number(r.commissionPercent) || 0,
    commissionAmount: Number(r.commissionAmount) || 0,
    counterpartPercent: r.counterpartPercent !== '' && r.counterpartPercent !== undefined ? Number(r.counterpartPercent) : undefined,
    counterpartAmount: r.counterpartAmount !== '' && r.counterpartAmount !== undefined ? Number(r.counterpartAmount) : undefined,
    payoutStatus: String(r.payoutStatus || 'credited_to_wallet'),
    payoutReference: String(r.payoutReference || '') || undefined,
    createdAt: String(r.createdAt || ''),
    updatedAt: String(r.updatedAt || ''),
  };
}

function handleSaveCommerceConfig_(token, controllerToken, payload) {
  var ws = ensureWorkspace_();
  var sess = verifySession_(ws.spreadsheet, token);
  var isCtrl = verifyControllerToken_(controllerToken);
  if (!isCtrl && !(sess && sess.isAdmin)) {
    return { ok: false, error: 'Admin or App Controller authorization required.' };
  }
  var patch = payload.patch || {};
  var keys = Object.keys(patch);
  var now = nowIso_();
  var actor = (sess && sess.email) ? sess.email : (getPrimeAdminEmail_() || 'controller');
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var val = String(patch[key] || '');
    var existing = findRecordByField_(ws.spreadsheet, 'App_Config', 'key', key);
    if (existing) {
      updateRowByField_(ws.spreadsheet, 'App_Config', 'key', key, {
        value: val,
        scope: 'public_client',
        category: 'payments',
        isActive: true,
        updatedBy: actor,
        updatedAt: now,
      });
    } else {
      appendRecord_(ws.spreadsheet, 'App_Config', {
        key: key,
        label: key,
        value: val,
        category: 'payments',
        scope: 'public_client',
        description: 'Platform Commerce, UPI, Referral & Subscription setting',
        isActive: true,
        updatedBy: actor,
        updatedAt: now,
      });
    }
  }
  return { ok: true, publicConfig: getPublicConfigMap_(ws.spreadsheet) };
}

function handleSubmitPaymentRequest_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  var req = payload.request || {};
  var purpose = req.purpose === 'subscription'
    ? 'subscription'
    : req.purpose === 'withdrawal_request'
      ? 'withdrawal_request'
      : 'wallet_topup';
  var now = nowIso_();

  if (purpose === 'withdrawal_request') {
    var reqAmt = Math.round((Number(req.finalAmount || req.originalAmount) || 0) * 100) / 100;
    var targetUpi = clip_(req.userUpiId || req.adminUpiId || '', 80);
    if (reqAmt < 10) return { ok: false, error: 'Minimum withdrawal request is ₹10.' };
    if (!targetUpi || targetUpi.indexOf('@') < 1) {
      return { ok: false, error: 'Please provide a valid UPI ID for payout.' };
    }
    var availBal = computeWalletAvailableForUid_(ws.spreadsheet, session.uid);
    if (reqAmt > availBal) {
      return {
        ok: false,
        error: 'Requested ₹' + reqAmt.toFixed(2) + ' exceeds your available balance (₹' + availBal.toFixed(2) + ').',
      };
    }
    var wdrRef = 'WDR-' + String(Date.now()).slice(-6);
    var wdrRecord = {
      id: clip_(req.id || generateId_('wdrreq'), 64),
      uid: session.uid,
      userName: clip_(req.userName || 'Member', 80),
      userEmail: session.email,
      purpose: 'withdrawal_request',
      planId: '',
      planName: 'Wallet UPI Withdrawal',
      durationDays: 0,
      originalAmount: reqAmt,
      discountAmount: 0,
      finalAmount: reqAmt,
      couponCodeUsed: '',
      referralCodeUsed: '',
      adminUpiId: targetUpi,
      utrNumber: wdrRef,
      receiptImageUrl: '',
      status: 'pending',
      adminNote: '',
      reviewedBy: '',
      reviewedAt: '',
      createdAt: now,
    };
    appendRecord_(ws.spreadsheet, 'Payment_Requests', wdrRecord);
    createNotification_(ws.spreadsheet, {
      recipientUid: session.uid,
      senderUid: session.uid,
      type: 'system',
      title: 'Withdrawal Request Submitted (₹' + reqAmt + ')',
      message: 'Your payout request of ₹' + reqAmt + ' to ' + targetUpi + ' is queued for Admin UPI transfer.',
      targetView: 'wallet',
    });
    return { ok: true, request: parsePaymentRequestRow_(wdrRecord) };
  }

  var utr = clip_(req.utrNumber || '', 32);
  if (utr.length < 6) return { ok: false, error: 'Valid UTR / Transaction ID is required.' };
  var all = readRecords_(ws.spreadsheet, 'Payment_Requests');
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].utrNumber || '').toLowerCase() === utr.toLowerCase() && String(all[i].status) !== 'rejected') {
      return { ok: false, error: 'This UTR ID has already been submitted.' };
    }
  }
  var rawReceipt = String(req.receiptImageUrl || '').trim();
  var safeReceipt = rawReceipt.length <= 48000 ? rawReceipt : '';
  if (rawReceipt.indexOf('data:image/') === 0) {
    try {
      var rComma = rawReceipt.indexOf(',');
      if (rComma > 0) {
        var rMime = rawReceipt.slice(5, rComma).split(';')[0] || 'image/jpeg';
        var rBytes = Utilities.base64Decode(rawReceipt.slice(rComma + 1));
        if (rBytes && rBytes.length > 0 && rBytes.length <= CONFIG.MAX_UPLOAD_BYTES) {
          var proofFolder = ensureDriveSubfolder_(ws.folder, DRIVE_CATEGORY_FOLDERS.work_proof || 'Work_Proofs');
          var rBlob = Utilities.newBlob(rBytes, rMime, 'receipt_' + utr + '.jpg');
          var rFile = proofFolder.createFile(rBlob);
          try { rFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (eRs) {}
          var rFileId = rFile.getId();
          safeReceipt = 'https://lh3.googleusercontent.com/d/' + rFileId + '=w800';
          appendRecord_(ws.spreadsheet, 'Drive_Files', {
            id: rFileId,
            ownerUid: session.uid,
            category: 'work_proof',
            name: rFile.getName(),
            mimeType: rMime,
            size: String(rBytes.length),
            webViewLink: rFile.getUrl(),
            thumbnailLink: safeReceipt,
            createdTime: now,
            folderName: proofFolder.getName(),
            folderId: proofFolder.getId(),
          });
        }
      }
    } catch (eRec) {
      safeReceipt = '';
    }
  }
  var cleanCheckoutRefCode = clip_(req.referralCodeUsed || '', 32).toUpperCase();
  if (cleanCheckoutRefCode && purpose === 'subscription') {
    var reqUserRow = findRecordByField_(ws.spreadsheet, 'Users', 'uid', session.uid);
    if (
      reqUserRow &&
      !String(reqUserRow.referredByUid || '').trim() &&
      !String(reqUserRow.referredByCode || '').trim()
    ) {
      var allUsersForRef = readRecords_(ws.spreadsheet, 'Users');
      for (var rui = 0; rui < allUsersForRef.length; rui++) {
        var candRef = allUsersForRef[rui];
        if (
          String(candRef.uid) !== session.uid &&
          String(candRef.referralCode || '').trim().toUpperCase() === cleanCheckoutRefCode
        ) {
          updateRowByField_(ws.spreadsheet, 'Users', 'uid', session.uid, {
            referredByCode: cleanCheckoutRefCode,
            referredByUid: String(candRef.uid),
            updatedAt: now,
          });
          break;
        }
      }
    }
  }
  var record = {
    id: clip_(req.id || generateId_('payreq'), 64),
    uid: session.uid,
    userName: clip_(req.userName || 'Member', 80),
    userEmail: session.email,
    purpose: purpose,
    planId: clip_(req.planId || '', 64),
    planName: clip_(req.planName || '', 80),
    durationDays: Number(req.durationDays) || 0,
    originalAmount: Number(req.originalAmount) || 0,
    discountAmount: Number(req.discountAmount) || 0,
    finalAmount: Math.max(1, Number(req.finalAmount) || 0),
    couponCodeUsed: clip_(req.couponCodeUsed || '', 32),
    referralCodeUsed: cleanCheckoutRefCode,
    adminUpiId: clip_(req.adminUpiId || '', 80),
    utrNumber: utr,
    receiptImageUrl: safeReceipt,
    status: 'pending',
    adminNote: '',
    reviewedBy: '',
    reviewedAt: '',
    createdAt: now,
  };
  appendRecord_(ws.spreadsheet, 'Payment_Requests', record);
  return { ok: true, request: parsePaymentRequestRow_(record) };
}

function handleReviewPaymentRequest_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin access required.' };
  var requestId = String(payload.requestId || '');
  var decision = payload.decision === 'approved' ? 'approved' : 'rejected';
  var adminNote = clip_(payload.adminNote || '', 240);
  var payoutUtrOverride = clip_(payload.payoutReference || payload.utrNumber || '', 60);
  var reqRow = findRecordByField_(ws.spreadsheet, 'Payment_Requests', 'id', requestId);
  if (!reqRow && payload.fallbackRequest && payload.fallbackRequest.uid) {
    var fbReq = payload.fallbackRequest;
    var seedNow = String(fbReq.createdAt || nowIso_());
    var insertedReq = {
      id: clip_(requestId || fbReq.id || generateId_('payreq'), 64),
      uid: String(fbReq.uid),
      userName: clip_(fbReq.userName || 'Member', 80),
      userEmail: clip_(fbReq.userEmail || '', 120),
      purpose: String(fbReq.purpose || 'wallet_topup'),
      planId: clip_(fbReq.planId || '', 64),
      planName: clip_(fbReq.planName || '', 80),
      durationDays: Number(fbReq.durationDays) || 0,
      originalAmount: Number(fbReq.originalAmount) || Number(fbReq.finalAmount) || 0,
      discountAmount: Number(fbReq.discountAmount) || 0,
      finalAmount: Math.max(1, Number(fbReq.finalAmount) || 1),
      couponCodeUsed: clip_(fbReq.couponCodeUsed || '', 32),
      referralCodeUsed: clip_(fbReq.referralCodeUsed || '', 32),
      adminUpiId: clip_(fbReq.adminUpiId || fbReq.userUpiId || '', 80),
      utrNumber: clip_(fbReq.utrNumber || '', 60),
      receiptImageUrl: clip_(fbReq.receiptImageUrl || '', 500),
      status: 'pending',
      adminNote: '',
      reviewedBy: '',
      reviewedAt: '',
      createdAt: seedNow,
    };
    appendRecord_(ws.spreadsheet, 'Payment_Requests', insertedReq);
    reqRow = insertedReq;
  }
  if (!reqRow) return { ok: false, error: 'Payment request not found.' };
  if (String(reqRow.status) !== 'pending') return { ok: false, error: 'Payment request already reviewed.' };

  var now = nowIso_();
  var commissionsCreated = [];
  var payer = findRecordByField_(ws.spreadsheet, 'Users', 'uid', String(reqRow.uid));
  var finalAmount = Math.max(1, Math.round((Number(reqRow.finalAmount) || 0) * 100) / 100);
  var reqPurpose = String(reqRow.purpose || 'wallet_topup');

  if (reqPurpose === 'withdrawal_request' && decision === 'approved') {
    var availBeforeThis = computeWalletAvailableForUid_(ws.spreadsheet, String(reqRow.uid), requestId);
    if (finalAmount > availBeforeThis) {
      return {
        ok: false,
        error: 'Member available balance is ₹' + availBeforeThis.toFixed(2) + ', which is less than requested ₹' + finalAmount.toFixed(2) + '.',
      };
    }
  }

  var rowPatch = {
    status: decision,
    adminNote: adminNote,
    reviewedBy: session.email,
    reviewedAt: now,
  };
  if (reqPurpose === 'withdrawal_request' && decision === 'approved' && payoutUtrOverride) {
    rowPatch.utrNumber = payoutUtrOverride;
  }
  updateRowByField_(ws.spreadsheet, 'Payment_Requests', 'id', requestId, rowPatch);

  if (decision === 'approved') {
    if (reqPurpose === 'withdrawal_request') {
      var targetUpi = String(reqRow.adminUpiId || (payer && payer.upiId) || 'UPI');
      var payoutRef = payoutUtrOverride || ('WDR-PAID-' + String(Date.now()).slice(-6));
      appendRecord_(ws.spreadsheet, 'Transactions', {
        id: generateId_('tx'),
        fromUid: String(reqRow.uid),
        toUid: 'upi_payout',
        participantIdsJson: JSON.stringify([String(reqRow.uid)]),
        jobId: '',
        type: 'admin_payout',
        method: 'upi',
        amount: finalAmount,
        status: 'completed',
        reference: payoutRef,
        label: 'Withdrawal Request Paid via UPI to ' + targetUpi + ' (Approved by ' + session.email + ')' + (adminNote ? (' — ' + adminNote) : ''),
        createdAt: now,
        updatedAt: now,
      });
      createNotification_(ws.spreadsheet, {
        recipientUid: String(reqRow.uid),
        senderUid: session.uid,
        type: 'payment_released',
        title: '₹' + finalAmount + ' Withdrawal Paid to UPI',
        message: 'Admin sent ₹' + finalAmount + ' to ' + targetUpi + ' (Ref: ' + payoutRef + ').',
        targetView: 'wallet',
      });
    } else if (reqPurpose === 'wallet_topup') {
      appendRecord_(ws.spreadsheet, 'Transactions', {
        id: generateId_('tx'),
        fromUid: 'upi_topup',
        toUid: String(reqRow.uid),
        participantIdsJson: JSON.stringify([String(reqRow.uid)]),
        jobId: '',
        type: 'deposit',
        method: 'upi',
        amount: finalAmount,
        status: 'completed',
        reference: 'UTR-' + String(reqRow.utrNumber || '').slice(-8).toUpperCase(),
        label: 'Verified UPI wallet top-up (UTR: ' + String(reqRow.utrNumber || '') + ')',
        createdAt: now,
        updatedAt: now,
      });
      createNotification_(ws.spreadsheet, {
        recipientUid: String(reqRow.uid),
        senderUid: session.uid,
        type: 'payment_released',
        title: '₹' + finalAmount + ' added to your Wallet',
        message: 'Admin verified your UPI payment (UTR ' + String(reqRow.utrNumber || '') + '). Balance is now available.',
        targetView: 'wallet',
      });
    } else if (reqPurpose === 'subscription') {
      var days = Math.max(1, Number(reqRow.durationDays) || 30);
      var existingEnd = payer && payer.subscriptionExpiresAt ? Date.parse(String(payer.subscriptionExpiresAt)) : 0;
      var baseMs = existingEnd > Date.now() ? existingEnd : Date.now();
      var expiresIso = new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();
      if (payer) {
        updateRowByField_(ws.spreadsheet, 'Users', 'uid', String(payer.uid), {
          subscriptionPlanId: String(reqRow.planId || 'plan_pro'),
          subscriptionPlanName: String(reqRow.planName || 'Pro Plan'),
          subscriptionStatus: 'active',
          subscriptionStartsAt: now,
          subscriptionExpiresAt: expiresIso,
          updatedAt: now,
        });
      }
      appendRecord_(ws.spreadsheet, 'Transactions', {
        id: generateId_('tx'),
        fromUid: String(reqRow.uid),
        toUid: 'platform_subscription',
        participantIdsJson: JSON.stringify([String(reqRow.uid)]),
        jobId: '',
        type: 'subscription_payment',
        method: 'upi',
        amount: finalAmount,
        status: 'completed',
        reference: 'SUB-' + String(reqRow.utrNumber || '').slice(-8).toUpperCase(),
        label: String(reqRow.planName || 'Pro Subscription') + ' activated via verified UPI',
        createdAt: now,
        updatedAt: now,
      });
      createNotification_(ws.spreadsheet, {
        recipientUid: String(reqRow.uid),
        senderUid: session.uid,
        type: 'payment_released',
        title: String(reqRow.planName || 'Pro Plan') + ' Activated!',
        message: 'Your UPI payment of ₹' + finalAmount + ' (UTR ' + String(reqRow.utrNumber || '') + ') is verified.',
        targetView: 'subscriptions',
      });

      if (payer) {
        var awarded = creditReferralCommissionsForPlan_(ws.spreadsheet, {
          payer: payer,
          planName: String(reqRow.planName || 'Pro Plan'),
          planAmount: finalAmount,
          sourceRefId: requestId,
          overrideRefCode: String(reqRow.referralCodeUsed || '').trim().toUpperCase(),
          senderUid: session.uid,
          payload: payload,
          now: now,
        });
        for (var aw = 0; aw < awarded.length; aw++) {
          commissionsCreated.push(awarded[aw]);
        }
      }
    }
  } else {
    createNotification_(ws.spreadsheet, {
      recipientUid: String(reqRow.uid),
      senderUid: session.uid,
      type: 'verification_update',
      title: reqPurpose === 'withdrawal_request' ? 'Withdrawal Request Rejected' : 'UPI Payment Verification Rejected',
      message: reqPurpose === 'withdrawal_request'
        ? ('Your withdrawal request of ₹' + finalAmount + ' was rejected and funds remain in your Available Balance.' + (adminNote ? (' Reason: ' + adminNote) : ''))
        : ('Your payment request (UTR ' + String(reqRow.utrNumber || '') + ') could not be verified.' + (adminNote ? (' Reason: ' + adminNote) : '')),
      targetView: reqPurpose === 'subscription' ? 'subscriptions' : 'wallet',
    });
  }
  var updatedRow = findRecordByField_(ws.spreadsheet, 'Payment_Requests', 'id', requestId);
  return {
    ok: true,
    request: parsePaymentRequestRow_(updatedRow || reqRow),
    commissionCreated: commissionsCreated.length > 0 ? commissionsCreated[0] : null,
    commissionsCreated: commissionsCreated,
  };
}

function handleMarkCommissionPaid_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin access required.' };
  var commId = String(payload.commissionId || '');
  var ref = clip_(payload.payoutReference || 'UPI-PAID', 60);
  var row = findRecordByField_(ws.spreadsheet, 'Referral_Commissions', 'id', commId);
  if (!row) return { ok: false, error: 'Commission record not found.' };
  var now = nowIso_();
  updateRowByField_(ws.spreadsheet, 'Referral_Commissions', 'id', commId, {
    payoutStatus: 'upi_transferred',
    payoutReference: ref,
    updatedAt: now,
  });
  var updated = findRecordByField_(ws.spreadsheet, 'Referral_Commissions', 'id', commId);
  return { ok: true, commission: parseCommissionRow_(updated || row) };
}

function handleDeletePaymentRequest_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin access required.' };
  var requestId = String(payload.requestId || '');
  if (!requestId) return { ok: false, error: 'Payment request ID is required.' };
  var row = findRecordByField_(ws.spreadsheet, 'Payment_Requests', 'id', requestId);
  if (!row) return { ok: false, error: 'Payment request not found.' };

  var fileId = extractDriveFileIdFromUrl_(row.receiptImageUrl || '');
  var driveDeleted = false;
  if (fileId) {
    try {
      DriveApp.getFileById(fileId).setTrashed(true);
      driveDeleted = true;
    } catch (e) {
      // Ignore if file already removed
    }
    try {
      deleteRowByField_(ws.spreadsheet, 'Drive_Files', 'id', fileId);
    } catch (e2) {}
  }

  deleteRowByField_(ws.spreadsheet, 'Payment_Requests', 'id', requestId);
  return { ok: true, deletedId: requestId, driveDeleted: driveDeleted };
}

function handleDeleteReferralCommission_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin access required.' };
  var commId = String(payload.commissionId || '');
  if (!commId) return { ok: false, error: 'Commission ID is required.' };
  var row = findRecordByField_(ws.spreadsheet, 'Referral_Commissions', 'id', commId);
  if (!row) return { ok: false, error: 'Referral commission record not found.' };
  deleteRowByField_(ws.spreadsheet, 'Referral_Commissions', 'id', commId);
  return { ok: true, deletedId: commId };
}

function handleAdminDeleteKyc_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin access required.' };
  var targetUid = String(payload.targetUid || '');
  if (!targetUid) return { ok: false, error: 'Target member UID is required.' };
  var existing = findRecordByField_(ws.spreadsheet, 'Users', 'uid', targetUid);
  if (!existing) return { ok: false, error: 'Member not found.' };

  var toTrash = [];
  if (existing.aadhaarFrontFileId) toTrash.push(String(existing.aadhaarFrontFileId));
  else if (existing.aadhaarFrontUrl) {
    var fId = extractDriveFileIdFromUrl_(existing.aadhaarFrontUrl);
    if (fId) toTrash.push(fId);
  }
  if (existing.aadhaarBackFileId) toTrash.push(String(existing.aadhaarBackFileId));
  else if (existing.aadhaarBackUrl) {
    var bId = extractDriveFileIdFromUrl_(existing.aadhaarBackUrl);
    if (bId) toTrash.push(bId);
  }

  var driveDeletedCount = 0;
  for (var i = 0; i < toTrash.length; i++) {
    try {
      DriveApp.getFileById(toTrash[i]).setTrashed(true);
      driveDeletedCount++;
    } catch (e) {}
    try {
      deleteRowByField_(ws.spreadsheet, 'Drive_Files', 'id', toTrash[i]);
    } catch (e2) {}
  }

  updateRowByField_(ws.spreadsheet, 'Users', 'uid', targetUid, {
    idType: 'none',
    idLastFour: '',
    aadhaarMasked: '',
    aadhaarFrontFileId: '',
    aadhaarFrontUrl: '',
    aadhaarBackFileId: '',
    aadhaarBackUrl: '',
    verificationStatus: 'unverified',
    verificationNote: 'KYC details & images cleared by Admin.',
    aadhaarLocked: false,
    updatedAt: nowIso_(),
  });

  createNotification_(ws.spreadsheet, {
    recipientUid: targetUid,
    senderUid: session.uid,
    type: 'verification_update',
    title: 'KYC Records Cleared by Admin',
    message: 'Your previous KYC details and ID images were removed. Please submit fresh KYC before applying or posting jobs.',
    targetView: 'settings',
  });

  return { ok: true, targetUid: targetUid, driveDeletedCount: driveDeletedCount };
}

function handleAdminReviewQualification_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin authorization required.' };
  var targetUid = String(payload.targetUid || '');
  var qualId = String(payload.qualificationId || '');
  var decision = payload.decision === 'approved' ? 'approved' : 'rejected';
  var reason = clip_(payload.rejectionReason || '', 240);
  var userRow = findRecordByField_(ws.spreadsheet, 'Users', 'uid', targetUid);
  if (!userRow) return { ok: false, error: 'Member not found.' };

  var quals = safeJson_(userRow.qualificationsJson, []);
  if (!Array.isArray(quals)) quals = [];
  var now = nowIso_();
  var matchedTitle = 'Qualification';
  var nextQuals = quals.map(function (q) {
    if (!q || String(q.id) !== qualId) return q;
    matchedTitle = String(q.title || q.level || 'Qualification');
    var updated = Object.assign({}, q, {
      status: decision,
      reviewedAt: now,
      reviewedBy: session.email,
    });
    if (decision === 'rejected') {
      updated.rejectionReason = reason || 'Document unclear or mismatched';
    } else {
      delete updated.rejectionReason;
    }
    return updated;
  });

  updateRowByField_(ws.spreadsheet, 'Users', 'uid', targetUid, {
    qualificationsJson: JSON.stringify(nextQuals),
    updatedAt: now,
  });
  createNotification_(ws.spreadsheet, {
    recipientUid: targetUid,
    senderUid: session.uid,
    type: 'verification_update',
    title: decision === 'approved' ? ('Qualification Approved: ' + matchedTitle) : ('Qualification Rejected: ' + matchedTitle),
    message: decision === 'approved'
      ? ('Admin verified your "' + matchedTitle + '" qualification. Employers can now see it on your profile and Resume.')
      : ('Your "' + matchedTitle + '" submission was rejected.' + (reason ? (' Reason: ' + reason) : ' Please update it in Settings.')),
    targetView: 'settings',
  });
  return { ok: true, qualifications: nextQuals };
}

function handleAdminWalletAdjust_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin authorization required.' };
  var targetUid = String(payload.targetUid || '');
  var actionType = String(payload.actionType || 'credit');
  var amount = Math.round((Number(payload.amount) || 0) * 100) / 100;
  if (amount <= 0) return { ok: false, error: 'Amount must be greater than ₹0.' };
  var userRow = findRecordByField_(ws.spreadsheet, 'Users', 'uid', targetUid);
  if (!userRow) return { ok: false, error: 'Member not found.' };

  var deductFromWallet = actionType === 'payout' ? (payload.deductFromWallet !== false) : false;
  var avail = computeWalletAvailableForUid_(ws.spreadsheet, targetUid);
  if ((actionType === 'debit' || (actionType === 'payout' && deductFromWallet)) && avail < amount) {
    return { ok: false, error: 'User available balance is ₹' + avail.toFixed(2) + ', which is less than ₹' + amount.toFixed(2) + '.' };
  }

  var now = nowIso_();
  var note = clip_(payload.note || '', 180);
  var utrRef = clip_(payload.utrReference || '', 60);
  var tx;
  if (actionType === 'credit') {
    tx = {
      id: generateId_('tx'),
      fromUid: 'platform_admin',
      toUid: targetUid,
      participantIdsJson: JSON.stringify([targetUid]),
      jobId: '',
      type: 'admin_credit',
      method: 'wallet',
      amount: amount,
      status: 'completed',
      reference: 'ADM-CR-' + String(Date.now()).slice(-6),
      label: note || 'Admin manual wallet credit',
      createdAt: now,
      updatedAt: now,
    };
  } else if (actionType === 'debit') {
    tx = {
      id: generateId_('tx'),
      fromUid: targetUid,
      toUid: 'platform_admin',
      participantIdsJson: JSON.stringify([targetUid]),
      jobId: '',
      type: 'admin_debit',
      method: 'wallet',
      amount: amount,
      status: 'completed',
      reference: 'ADM-DB-' + String(Date.now()).slice(-6),
      label: note || 'Admin wallet adjustment debit',
      createdAt: now,
      updatedAt: now,
    };
  } else {
    var ref = utrRef || ('PAYOUT-' + String(Date.now()).slice(-6));
    tx = {
      id: generateId_('tx'),
      fromUid: deductFromWallet ? targetUid : 'platform_treasury',
      toUid: deductFromWallet ? 'upi_payout' : targetUid,
      participantIdsJson: JSON.stringify([targetUid]),
      jobId: '',
      type: 'admin_payout',
      method: 'upi',
      amount: amount,
      status: 'completed',
      reference: ref,
      label: note || (deductFromWallet ? ('Admin UPI payout from Wallet (Ref: ' + ref + ')') : ('Admin direct UPI payout (Ref: ' + ref + ')')),
      createdAt: now,
      updatedAt: now,
    };
  }
  appendRecord_(ws.spreadsheet, 'Transactions', tx);
  createNotification_(ws.spreadsheet, {
    recipientUid: targetUid,
    senderUid: session.uid,
    type: 'payment_released',
    title: actionType === 'credit'
      ? ('₹' + amount + ' Credited by Admin')
      : actionType === 'debit'
        ? ('₹' + amount + ' Debited from Wallet')
        : ('₹' + amount + ' UPI Payout Issued'),
    message: tx.label + ' (Ref: ' + tx.reference + ').',
    targetView: 'wallet',
  });
  return { ok: true, transaction: parseTxRow_(tx) };
}

function creditReferralCommissionsForPlan_(spreadsheet, opts) {
  var payer = opts.payer;
  var planAmount = Math.max(0, Math.round((Number(opts.planAmount) || 0) * 100) / 100);
  if (!payer || planAmount <= 0) return [];
  var sourceRefId = String(opts.sourceRefId || generateId_('ref'));
  var planName = String(opts.planName || 'Pro Plan');
  var payload = opts.payload || {};
  var now = opts.now || nowIso_();

  var pubCfg = getPublicConfigMap_(spreadsheet);
  var l1Pct = Math.max(0, Math.min(50, Number(pubCfg.COMMERCE_REFERRAL_PCT !== undefined && pubCfg.COMMERCE_REFERRAL_PCT !== '' ? pubCfg.COMMERCE_REFERRAL_PCT : (payload.referralCommissionPercent !== undefined ? payload.referralCommissionPercent : 5))));
  var l2Pct = Math.max(0, Math.min(50, Number(pubCfg.COMMERCE_REFERRAL_L2_PCT !== undefined && pubCfg.COMMERCE_REFERRAL_L2_PCT !== '' ? pubCfg.COMMERCE_REFERRAL_L2_PCT : (payload.referralL2Percent !== undefined ? payload.referralL2Percent : 2))));
  var l3Pct = Math.max(0, Math.min(50, Number(pubCfg.COMMERCE_REFERRAL_L3_PCT !== undefined && pubCfg.COMMERCE_REFERRAL_L3_PCT !== '' ? pubCfg.COMMERCE_REFERRAL_L3_PCT : (payload.referralL3Percent !== undefined ? payload.referralL3Percent : 1))));
  var buyerBonusPct = Math.max(0, Math.min(50, Number(pubCfg.COMMERCE_REFERRED_BONUS_PCT !== undefined && pubCfg.COMMERCE_REFERRED_BONUS_PCT !== '' ? pubCfg.COMMERCE_REFERRED_BONUS_PCT : (payload.referredUserBonusPercent !== undefined ? payload.referredUserBonusPercent : 5))));
  var buyerBonusAmt = buyerBonusPct > 0 ? Math.round(((planAmount * buyerBonusPct) / 100) * 100) / 100 : 0;
  var levels = [
    { level: 1, pct: l1Pct },
    { level: 2, pct: l2Pct },
    { level: 3, pct: l3Pct },
  ];

  var allUsers = readRecords_(spreadsheet, 'Users');
  var existingComms = readRecords_(spreadsheet, 'Referral_Commissions');
  var visited = {};
  visited[String(payer.uid)] = true;

  // Apply checkout referral code fallback if payer did not link one at sign-up
  var overrideRefCode = String(opts.overrideRefCode || '').trim().toUpperCase();
  if (overrideRefCode && !String(payer.referredByUid || '').trim() && !String(payer.referredByCode || '').trim()) {
    for (var oi = 0; oi < allUsers.length; oi++) {
      if (
        String(allUsers[oi].uid) !== String(payer.uid) &&
        String(allUsers[oi].referralCode || '').trim().toUpperCase() === overrideRefCode
      ) {
        payer.referredByCode = overrideRefCode;
        payer.referredByUid = String(allUsers[oi].uid);
        updateRowByField_(spreadsheet, 'Users', 'uid', String(payer.uid), {
          referredByCode: overrideRefCode,
          referredByUid: String(allUsers[oi].uid),
          updatedAt: now,
        });
        break;
      }
    }
  }

  var currentMember = payer;
  var buyerName = String(payer.publicDisplayName || payer.displayName || 'Member');
  var created = [];
  var directReferrer = null;
  var directReferrerPct = l1Pct;
  var directReferrerAmt = Math.round(((planAmount * l1Pct) / 100) * 100) / 100;
  var appliedRefCode = String(payer.referredByCode || overrideRefCode || '').trim().toUpperCase();

  for (var li = 0; li < levels.length; li++) {
    var step = levels[li];
    var refUid = String(currentMember.referredByUid || '');
    var refCode = String(currentMember.referredByCode || '').trim().toUpperCase();
    var upline = null;
    for (var ui = 0; ui < allUsers.length; ui++) {
      var cand = allUsers[ui];
      if (String(cand.uid) === String(currentMember.uid)) continue;
      if ((refUid && String(cand.uid) === refUid) || (refCode && String(cand.referralCode || '').trim().toUpperCase() === refCode)) {
        upline = cand;
        break;
      }
    }
    if (!upline || visited[String(upline.uid)]) break;
    visited[String(upline.uid)] = true;
    if (step.level === 1) {
      directReferrer = upline;
      if (!appliedRefCode) appliedRefCode = String(upline.referralCode || '').trim().toUpperCase();
    }

    var alreadyDone = false;
    for (var ei = 0; ei < existingComms.length; ei++) {
      var ec = existingComms[ei];
      if (
        String(ec.paymentRequestId || '') === sourceRefId &&
        String(ec.referrerUid || '') === String(upline.uid) &&
        String(ec.recipientRole || 'referrer') !== 'referred_buyer' &&
        (Number(ec.referralLevel) || 1) === step.level
      ) {
        alreadyDone = true;
        break;
      }
    }
    if (alreadyDone) {
      currentMember = upline;
      continue;
    }

    if (step.pct > 0) {
      var commAmt = Math.round(((planAmount * step.pct) / 100) * 100) / 100;
      if (commAmt > 0) {
        if (step.level === 1) {
          directReferrerPct = step.pct;
          directReferrerAmt = commAmt;
        }
        var commRec = {
          id: generateId_('comm'),
          referrerUid: String(upline.uid),
          referrerName: String(upline.publicDisplayName || upline.displayName || 'Member'),
          referrerUpiId: String(upline.upiId || ''),
          referredUid: String(payer.uid),
          referredName: buyerName,
          paymentRequestId: sourceRefId,
          subscriptionPlanName: planName,
          subscriptionAmount: planAmount,
          referralLevel: step.level,
          recipientRole: 'referrer',
          referralCodeUsed: appliedRefCode,
          commissionPercent: step.pct,
          commissionAmount: commAmt,
          counterpartPercent: step.level === 1 ? buyerBonusPct : 0,
          counterpartAmount: step.level === 1 ? buyerBonusAmt : 0,
          payoutStatus: 'credited_to_wallet',
          payoutReference: '',
          createdAt: now,
          updatedAt: now,
        };
        appendRecord_(spreadsheet, 'Referral_Commissions', commRec);
        created.push(parseCommissionRow_(commRec));
        appendRecord_(spreadsheet, 'Transactions', {
          id: generateId_('tx'),
          fromUid: 'platform_referral',
          toUid: String(upline.uid),
          participantIdsJson: JSON.stringify([String(upline.uid)]),
          jobId: '',
          type: 'referral_commission',
          method: 'wallet',
          amount: commAmt,
          status: 'completed',
          reference: 'REF-L' + step.level + '-' + sourceRefId.slice(-6).toUpperCase(),
          label: 'Level ' + step.level + ' (' + step.pct + '%) referral reward from ' + buyerName + ' (' + planName + ' · ₹' + planAmount + ')',
          createdAt: now,
          updatedAt: now,
        });
        createNotification_(spreadsheet, {
          recipientUid: String(upline.uid),
          senderUid: opts.senderUid || 'platform_referral',
          type: 'payment_released',
          title: '₹' + commAmt + ' (' + step.pct + '%) Referral Reward Credited!',
          message: buyerName + ' activated ' + planName + ' (₹' + planAmount + '). You received ₹' + commAmt + ' (' + step.pct + '% L' + step.level + ') in Wallet' + (step.level === 1 && buyerBonusAmt > 0 ? (' · ' + buyerName + ' also received ₹' + buyerBonusAmt + ' (' + buyerBonusPct + '%).') : '.'),
          targetView: 'referrals',
        });
      }
    }
    currentMember = upline;
  }

  // Credit Welcome Bonus to Referred Buyer (Two-Party Reward)
  if (directReferrer && buyerBonusAmt > 0) {
    var buyerAlreadyDone = false;
    for (var bi = 0; bi < existingComms.length; bi++) {
      var bc = existingComms[bi];
      if (
        String(bc.paymentRequestId || '') === sourceRefId &&
        String(bc.referredUid || '') === String(payer.uid) &&
        (String(bc.recipientRole || '') === 'referred_buyer' || Number(bc.referralLevel) === 0)
      ) {
        buyerAlreadyDone = true;
        break;
      }
    }
    if (!buyerAlreadyDone) {
      var refDisplayName = String(directReferrer.publicDisplayName || directReferrer.displayName || 'Referrer');
      var buyerCommRec = {
        id: generateId_('comm'),
        referrerUid: String(directReferrer.uid),
        referrerName: refDisplayName,
        referrerUpiId: String(payer.upiId || ''),
        referredUid: String(payer.uid),
        referredName: buyerName,
        paymentRequestId: sourceRefId,
        subscriptionPlanName: planName,
        subscriptionAmount: planAmount,
        referralLevel: 0,
        recipientRole: 'referred_buyer',
        referralCodeUsed: appliedRefCode,
        commissionPercent: buyerBonusPct,
        commissionAmount: buyerBonusAmt,
        counterpartPercent: directReferrerPct,
        counterpartAmount: directReferrerAmt,
        payoutStatus: 'credited_to_wallet',
        payoutReference: '',
        createdAt: now,
        updatedAt: now,
      };
      appendRecord_(spreadsheet, 'Referral_Commissions', buyerCommRec);
      created.push(parseCommissionRow_(buyerCommRec));
      appendRecord_(spreadsheet, 'Transactions', {
        id: generateId_('tx'),
        fromUid: 'platform_referral',
        toUid: String(payer.uid),
        participantIdsJson: JSON.stringify([String(payer.uid)]),
        jobId: '',
        type: 'referral_commission',
        method: 'wallet',
        amount: buyerBonusAmt,
        status: 'completed',
        reference: 'REF-BUYER-' + sourceRefId.slice(-6).toUpperCase(),
        label: 'Referral Welcome Bonus (' + buyerBonusPct + '%) on ' + planName + ' via ' + refDisplayName + ' (Code: ' + appliedRefCode + ')',
        createdAt: now,
        updatedAt: now,
      });
      createNotification_(spreadsheet, {
        recipientUid: String(payer.uid),
        senderUid: opts.senderUid || 'platform_referral',
        type: 'payment_released',
        title: '₹' + buyerBonusAmt + ' (' + buyerBonusPct + '%) Referral Bonus Credited!',
        message: 'Your referral code (' + appliedRefCode + ' · ' + refDisplayName + ') credited ₹' + buyerBonusAmt + ' (' + buyerBonusPct + '%) to your Wallet and ₹' + directReferrerAmt + ' (' + directReferrerPct + '%) to ' + refDisplayName + '.',
        targetView: 'referrals',
      });
    }
  }

  return created;
}

function handleAdminUpdateMembership_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) return { ok: false, error: 'Admin authorization required.' };
  var targetUid = String(payload.targetUid || '');
  var userRow = findRecordByField_(ws.spreadsheet, 'Users', 'uid', targetUid);
  if (!userRow) return { ok: false, error: 'Member not found.' };
  if (isPrimeAdminEmail_(userRow.email) && !isPrimeAdminEmail_(session.email)) {
    return { ok: false, error: 'Only Prime Super Admin can modify Prime Super Admin account settings.' };
  }
  var prevStatus = String(userRow.subscriptionStatus || 'none');
  var prevPlanId = String(userRow.subscriptionPlanId || '');
  var subStatus = ['none', 'active', 'expired'].indexOf(payload.subscriptionStatus) >= 0 ? payload.subscriptionStatus : 'none';
  var now = nowIso_();
  var updates = {
    subscriptionStatus: subStatus,
    updatedAt: now,
  };
  if (payload.subscriptionPlanId !== undefined) updates.subscriptionPlanId = clip_(payload.subscriptionPlanId || '', 64);
  if (payload.subscriptionPlanName !== undefined) updates.subscriptionPlanName = clip_(payload.subscriptionPlanName || '', 80);
  if (subStatus === 'active') {
    updates.subscriptionStartsAt = String(userRow.subscriptionStartsAt || now);
    updates.subscriptionExpiresAt = payload.subscriptionExpiresAt
      ? clip_(payload.subscriptionExpiresAt, 40)
      : (userRow.subscriptionExpiresAt ? String(userRow.subscriptionExpiresAt) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString());
  } else if (payload.subscriptionExpiresAt !== undefined) {
    updates.subscriptionExpiresAt = clip_(payload.subscriptionExpiresAt || '', 40);
  }
  if (payload.role && ['user', 'admin'].indexOf(payload.role) >= 0) {
    if (isPrimeAdminEmail_(userRow.email)) {
      updates.role = 'admin';
    } else if (isPrimeAdminEmail_(session.email)) {
      updates.role = payload.role;
      var targetAdmEmail = normalizeEmail_(userRow.email);
      var admRows = readRecords_(ws.spreadsheet, 'Admins');
      var matchedAdm = null;
      for (var ai = 0; ai < admRows.length; ai++) {
        if (normalizeEmail_(admRows[ai].email) === targetAdmEmail) {
          matchedAdm = admRows[ai];
          break;
        }
      }
      if (payload.role === 'admin') {
        if (matchedAdm) {
          updateRowByField_(ws.spreadsheet, 'Admins', 'id', String(matchedAdm.id), {
            uid: targetUid,
            status: 'active',
            updatedAt: now,
          });
        } else {
          appendRecord_(ws.spreadsheet, 'Admins', {
            id: generateId_('adm'),
            uid: targetUid,
            displayName: clip_(userRow.displayName || 'Admin', 80),
            email: targetAdmEmail,
            phone: clip_(userRow.phone || '', 24),
            designation: 'Platform Admin',
            city: clip_(userRow.city || getDefaultCity_(), 80),
            address: clip_(userRow.fullAddress || '', 240),
            notes: 'Promoted via Admin Inspector',
            status: 'active',
            addedBy: session.email,
            createdAt: now,
            updatedAt: now,
          });
        }
      } else if (matchedAdm) {
        updateRowByField_(ws.spreadsheet, 'Admins', 'id', String(matchedAdm.id), {
          status: 'revoked',
          updatedAt: now,
        });
      }
      try { CacheService.getScriptCache().remove('RM_ADMIN_EMAILS'); } catch (eAdm) {}
    }
  }
  updateRowByField_(ws.spreadsheet, 'Users', 'uid', targetUid, updates);
  var updatedRow = findRecordByField_(ws.spreadsheet, 'Users', 'uid', targetUid);
  var updAdmSet = getActiveAdminEmailSet_(ws.spreadsheet);

  // Auto-credit Shared Admin Treasury + 3-level referral commissions when Admin activates or upgrades a paid plan
  var isActivationOrUpgrade =
    subStatus === 'active' &&
    (prevStatus !== 'active' ||
      (updates.subscriptionPlanId && updates.subscriptionPlanId !== prevPlanId));
  var resolvedAmount = Number(payload.planAmount) || 0;
  if (resolvedAmount <= 0 && isActivationOrUpgrade) {
    var pubCfgMap = getPublicConfigMap_(ws.spreadsheet);
    var plans = safeJson_(pubCfgMap.COMMERCE_PLANS_JSON, []);
    if (Array.isArray(plans)) {
      for (var pi = 0; pi < plans.length; pi++) {
        var pl = plans[pi];
        if (
          (updates.subscriptionPlanId && String(pl.id) === String(updates.subscriptionPlanId)) ||
          (updates.subscriptionPlanName && String(pl.name || '').toLowerCase() === String(updates.subscriptionPlanName).toLowerCase())
        ) {
          resolvedAmount = Number(pl.priceInr || pl.price) || 0;
          break;
        }
      }
    }
  }
  if (isActivationOrUpgrade && resolvedAmount > 0) {
    var activationRef = 'ADM-SUB-' + targetUid.slice(-4).toUpperCase() + '-' + String(Date.now()).slice(-4);
    appendRecord_(ws.spreadsheet, 'Transactions', {
      id: generateId_('tx'),
      fromUid: targetUid,
      toUid: 'platform_subscription',
      participantIdsJson: JSON.stringify([targetUid]),
      jobId: '',
      type: 'subscription_payment',
      method: 'upi',
      amount: resolvedAmount,
      status: 'completed',
      reference: activationRef,
      label: (updates.subscriptionPlanName || String(userRow.subscriptionPlanName || 'Pro Plan')) + ' activated by Admin (' + session.email + ')',
      createdAt: now,
      updatedAt: now,
    });
    creditReferralCommissionsForPlan_(ws.spreadsheet, {
      payer: updatedRow || userRow,
      planName: updates.subscriptionPlanName || String(userRow.subscriptionPlanName || 'Pro Plan'),
      planAmount: resolvedAmount,
      sourceRefId: activationRef,
      senderUid: session.uid,
      payload: payload,
      now: now,
    });
  }

  var note = clip_(payload.note || '', 180);
  createNotification_(ws.spreadsheet, {
    recipientUid: targetUid,
    senderUid: session.uid,
    type: 'verification_update',
    title: 'Membership Updated: ' + subStatus.toUpperCase(),
    message: subStatus === 'active'
      ? ('Admin activated ' + (updates.subscriptionPlanName || 'Pro Membership') + (note ? (' — ' + note) : ''))
      : ('Admin updated your membership status to ' + subStatus + (note ? (' — ' + note) : '')),
    targetView: 'subscriptions',
  });
  return { ok: true, publicProfile: toPublicProfile_(updatedRow || userRow, '', updAdmSet) };
}

function extractDriveFileIdFromUrl_(url) {
  var s = String(url || '').trim();
  if (!s) return '';
  var m =
    s.match(/\/d\/([a-zA-Z0-9_-]{12,})/) ||
    s.match(/[?&]id=([a-zA-Z0-9_-]{12,})/) ||
    s.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]{12,})/);
  return m && m[1] ? m[1] : '';
}

/**
 * Deletes matching rows in descending contiguous ranges via deleteRows(start, count)
 * for 10x-30x faster bulk cleanup and Hyper Reset on large sheets.
 */
function deleteRowsMatching_(spreadsheet, sheetName, predicateFn) {
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1 || sheet.getLastColumn() <= 0) return 0;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var matchRows = [];

  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      if (headers[c]) obj[headers[c]] = row[c];
    }
    if (predicateFn(obj)) {
      matchRows.push(r + 1); // 1-indexed sheet row
    }
  }
  if (matchRows.length === 0) return 0;

  // Group contiguous row indices into ranges and delete from bottom to top
  var ranges = [];
  var start = matchRows[0];
  var count = 1;
  for (var i = 1; i < matchRows.length; i++) {
    if (matchRows[i] === start + count) {
      count++;
    } else {
      ranges.push({ start: start, count: count });
      start = matchRows[i];
      count = 1;
    }
  }
  ranges.push({ start: start, count: count });

  for (var j = ranges.length - 1; j >= 0; j--) {
    sheet.deleteRows(ranges[j].start, ranges[j].count);
  }
  invalidateSheetMemCache_(spreadsheet, sheetName);
  return matchRows.length;
}

function handleAdminDeleteUser_(token, payload) {
  var ws = ensureWorkspace_();
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) {
    return { ok: false, error: 'Admin authorization required to delete members.' };
  }

  var targetUid = String((payload && payload.targetUid) || '').trim();
  if (!targetUid) {
    return { ok: false, error: 'Target member UID is required.' };
  }
  if (targetUid === String(session.uid)) {
    return { ok: false, error: 'You cannot permanently delete your own signed-in Admin account.' };
  }

  var userRow = findRecordByField_(ws.spreadsheet, 'Users', 'uid', targetUid);
  if (!userRow) {
    return { ok: false, error: 'Member record not found in Users sheet.' };
  }

  var targetEmail = normalizeEmail_(userRow.email);
  var targetName = String(userRow.publicDisplayName || userRow.displayName || targetEmail || targetUid);
  var targetRefCode = String(userRow.referralCode || '').trim().toUpperCase();

  if (isPrimeAdminEmail_(targetEmail)) {
    return { ok: false, error: 'Prime Super Admin account is permanently protected and cannot be deleted.' };
  }

  var activeAdminsMap = getActiveAdminEmailSet_(ws.spreadsheet);
  if (activeAdminsMap[targetEmail] && !isPrimeAdminEmail_(session.email)) {
    return { ok: false, error: 'Only Prime Super Admin can delete another Admin account.' };
  }

  // 1. Collect every Google Drive file ID linked to this member across Users, Drive_Files, Jobs, and Payment_Requests
  var driveFileIdsMap = {};
  var registerFileId = function (rawId) {
    var clean = String(rawId || '').trim();
    if (clean && clean.length >= 12 && /^[a-zA-Z0-9_-]+$/.test(clean)) {
      driveFileIdsMap[clean] = true;
    }
  };
  var registerUrl = function (rawUrl) {
    var extracted = extractDriveFileIdFromUrl_(rawUrl);
    if (extracted) registerFileId(extracted);
  };

  registerFileId(userRow.aadhaarFrontFileId);
  registerFileId(userRow.aadhaarBackFileId);
  registerUrl(userRow.avatarUrl);
  registerUrl(userRow.aadhaarFrontUrl);
  registerUrl(userRow.aadhaarBackUrl);

  var gallery = safeJson_(userRow.profilePhotosJson, []);
  if (Array.isArray(gallery)) {
    for (var gi = 0; gi < gallery.length; gi++) {
      if (!gallery[gi]) continue;
      registerFileId(gallery[gi].fileId);
      registerUrl(gallery[gi].url);
    }
  }

  var kycDocs = safeJson_(userRow.kycDocumentsJson, []);
  if (Array.isArray(kycDocs)) {
    for (var ki = 0; ki < kycDocs.length; ki++) {
      if (!kycDocs[ki]) continue;
      registerFileId(kycDocs[ki].fileId);
      registerUrl(kycDocs[ki].url);
    }
  }

  var quals = safeJson_(userRow.qualificationsJson, []);
  if (Array.isArray(quals)) {
    for (var qi = 0; qi < quals.length; qi++) {
      if (!quals[qi]) continue;
      registerFileId(quals[qi].fileId);
      registerUrl(quals[qi].documentUrl);
    }
  }

  var allDriveRows = readRecords_(ws.spreadsheet, 'Drive_Files');
  for (var dfi = 0; dfi < allDriveRows.length; dfi++) {
    if (String(allDriveRows[dfi].ownerUid || '') === targetUid) {
      registerFileId(allDriveRows[dfi].id);
    }
  }

  var allJobs = readRecords_(ws.spreadsheet, 'Jobs');
  for (var ji = 0; ji < allJobs.length; ji++) {
    if (String(allJobs[ji].employerId || '') === targetUid) {
      var wPhotos = safeJson_(allJobs[ji].workPhotosJson, []);
      if (Array.isArray(wPhotos)) {
        for (var wpi = 0; wpi < wPhotos.length; wpi++) {
          if (!wPhotos[wpi]) continue;
          registerFileId(wPhotos[wpi].fileId);
          registerUrl(wPhotos[wpi].url);
        }
      }
    }
  }

  var allPayReqs = readRecords_(ws.spreadsheet, 'Payment_Requests');
  for (var pri = 0; pri < allPayReqs.length; pri++) {
    if (String(allPayReqs[pri].uid || '') === targetUid) {
      registerUrl(allPayReqs[pri].receiptImageUrl);
    }
  }

  // Trash every collected Drive file permanently (including profile photos, gallery, receipts, work proofs, and KYC docs)
  var fileIdsToTrash = Object.keys(driveFileIdsMap);
  var trashedDriveFiles = 0;
  for (var ti = 0; ti < fileIdsToTrash.length; ti++) {
    try {
      DriveApp.getFileById(fileIdsToTrash[ti]).setTrashed(true);
      trashedDriveFiles++;
    } catch (eTrash) {
      // File may already be trashed or deleted
    }
  }

  // 2. Delete all rows referencing this member across core & referral sheets
  var counts = {
    driveFilesTrashed: trashedDriveFiles,
    driveRowsDeleted: deleteRowsMatching_(ws.spreadsheet, 'Drive_Files', function (r) {
      return String(r.ownerUid || '') === targetUid || Boolean(driveFileIdsMap[String(r.id || '')]);
    }),
    sessionsDeleted: deleteRowsMatching_(ws.spreadsheet, 'Sessions', function (r) {
      if (String(r.uid || '') === targetUid) {
        if (r.tokenHash) {
          try { CacheService.getScriptCache().remove('RM_SESS_' + String(r.tokenHash)); } catch (eC) {}
        }
        return true;
      }
      return false;
    }),
    jobsDeleted: deleteRowsMatching_(ws.spreadsheet, 'Jobs', function (r) {
      return String(r.employerId || '') === targetUid;
    }),
    applicationsDeleted: deleteRowsMatching_(ws.spreadsheet, 'Applications', function (r) {
      return String(r.workerId || '') === targetUid || String(r.employerId || '') === targetUid;
    }),
    transactionsDeleted: deleteRowsMatching_(ws.spreadsheet, 'Transactions', function (r) {
      return (
        String(r.fromUid || '') === targetUid ||
        String(r.toUid || '') === targetUid ||
        String(r.participantIdsJson || '').indexOf(targetUid) >= 0
      );
    }),
    reviewsDeleted: deleteRowsMatching_(ws.spreadsheet, 'Reviews', function (r) {
      return String(r.reviewerId || '') === targetUid || String(r.targetUid || '') === targetUid;
    }),
    notificationsDeleted: deleteRowsMatching_(ws.spreadsheet, 'Notifications', function (r) {
      return String(r.recipientUid || '') === targetUid || String(r.senderUid || '') === targetUid;
    }),
    connectionsDeleted: deleteRowsMatching_(ws.spreadsheet, 'Connections', function (r) {
      return String(r.followerUid || '') === targetUid || String(r.targetUid || '') === targetUid;
    }),
    paymentRequestsDeleted: deleteRowsMatching_(ws.spreadsheet, 'Payment_Requests', function (r) {
      return String(r.uid || '') === targetUid;
    }),
    referralCommissionsDeleted: deleteRowsMatching_(ws.spreadsheet, 'Referral_Commissions', function (r) {
      return String(r.referrerUid || '') === targetUid || String(r.referredUid || '') === targetUid;
    }),
    instantReferralsDeleted: deleteRowsMatching_(ws.spreadsheet, 'Instant_Referral_Ledger', function (r) {
      return (
        String(r.referredUid || '') === targetUid ||
        String(r.recipientUid || '') === targetUid ||
        String(r.ownerUid || '') === targetUid
      );
    }),
    adminsDeleted: targetEmail
      ? deleteRowsMatching_(ws.spreadsheet, 'Admins', function (r) {
          return normalizeEmail_(r.email) === targetEmail && !isPrimeAdminEmail_(r.email);
        })
      : 0,
    dynamicRowsDeleted: 0,
    unlinkedDownlines: 0,
    usersDeleted: 0,
  };

  // Unassign member from any remaining jobs owned by other employers
  var remainingJobs = readRecords_(ws.spreadsheet, 'Jobs');
  var now = nowIso_();
  for (var rji = 0; rji < remainingJobs.length; rji++) {
    if (String(remainingJobs[rji].assignedWorkerId || '') === targetUid) {
      updateRowByField_(ws.spreadsheet, 'Jobs', 'id', String(remainingJobs[rji].id), {
        assignedWorkerId: '',
        assignedWorkerName: '',
        updatedAt: now,
      });
    }
  }

  // Clear downline referral pointers referencing the deleted user on remaining Users rows
  var allUsersAfter = readRecords_(ws.spreadsheet, 'Users');
  for (var udi = 0; udi < allUsersAfter.length; udi++) {
    var uRow = allUsersAfter[udi];
    if (String(uRow.uid || '') === targetUid) continue;
    var matchesRefUid = String(uRow.referredByUid || '') === targetUid;
    var matchesRefCode = targetRefCode && String(uRow.referredByCode || '').trim().toUpperCase() === targetRefCode;
    if (matchesRefUid || matchesRefCode) {
      updateRowByField_(ws.spreadsheet, 'Users', 'uid', String(uRow.uid), {
        referredByUid: '',
        referredByCode: '',
        updatedAt: now,
      });
      counts.unlinkedDownlines++;
    }
  }

  // Delete member rows from any custom dynamic sheets managed by Universal Engine
  var allSheets = ws.spreadsheet.getSheets();
  for (var si = 0; si < allSheets.length; si++) {
    var shName = allSheets[si].getName();
    if (
      SHEET_SCHEMAS[shName] ||
      RESERVED_SYSTEM_SHEETS.indexOf(shName) >= 0 ||
      shName === 'Instant_Referral_Ledger' ||
      shName.charAt(0) === '_'
    ) {
      continue;
    }
    counts.dynamicRowsDeleted += deleteRowsMatching_(ws.spreadsheet, shName, function (r) {
      return (
        String(r.ownerUid || '') === targetUid ||
        String(r.uid || '') === targetUid ||
        String(r.referredUid || '') === targetUid ||
        String(r.recipientUid || '') === targetUid
      );
    });
  }

  // Finally remove the member row itself from Users
  counts.usersDeleted = deleteRowsMatching_(ws.spreadsheet, 'Users', function (r) {
    return String(r.uid || '') === targetUid;
  });

  clearCollectionsMetaCache_();

  return {
    ok: true,
    deletedUid: targetUid,
    deletedName: targetName,
    deletedEmail: targetEmail,
    counts: counts,
  };
}

// ==================== STORAGE BREAKDOWN, 1-YEAR CLEANUP & HYPER RESET ====================

function collectDriveFilesRecursiveStats_(folder, maxDepth, depth, outStats) {
  if (!folder || depth > maxDepth) return;
  try {
    var files = folder.getFiles();
    while (files.hasNext()) {
      var file = files.next();
      if (file.isTrashed()) continue;
      var sz = 0;
      try { sz = Number(file.getSize()) || 0; } catch (eSz) { sz = 0; }
      var mime = '';
      try { mime = String(file.getMimeType() || ''); } catch (eM) {}
      outStats.filesCount++;
      outStats.totalBytes += sz;
      if (mime.indexOf('image/') === 0) {
        outStats.photosCount++;
        outStats.photosBytes += sz;
      } else {
        outStats.docsCount++;
        outStats.docsBytes += sz;
      }
    }
    var subFolders = folder.getFolders();
    while (subFolders.hasNext()) {
      var sub = subFolders.next();
      if (!sub.isTrashed()) {
        collectDriveFilesRecursiveStats_(sub, maxDepth, depth + 1, outStats);
      }
    }
  } catch (eRec) {}
}

function handleAdminStorageBreakdown_(token) {
  var ws = ensureWorkspace_(true);
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) {
    return { ok: false, error: 'Admin authorization required.' };
  }

  var sheets = ws.spreadsheet.getSheets();
  var sheetCounts = {};
  var totalRows = 0;
  var estimatedBytes = 0;

  for (var i = 0; i < sheets.length; i++) {
    var sh = sheets[i];
    var shName = sh.getName();
    var lastRow = sh.getLastRow();
    var lastCol = sh.getLastColumn();
    var dataRows = Math.max(0, lastRow - 1);
    sheetCounts[shName] = dataRows;
    totalRows += dataRows;
    if (lastRow > 1 && lastCol > 0) {
      var maxSampleRows = Math.min(lastRow - 1, 250);
      var vals = sh.getRange(2, 1, maxSampleRows, lastCol).getValues();
      var sampleBytes = 0;
      for (var r = 0; r < vals.length; r++) {
        for (var c = 0; c < vals[r].length; c++) {
          sampleBytes += String(vals[r][c] || '').length;
        }
      }
      if (maxSampleRows < dataRows && maxSampleRows > 0) {
        sampleBytes = Math.round((sampleBytes / maxSampleRows) * dataRows);
      }
      estimatedBytes += sampleBytes;
    }
  }

  var driveStats = {
    filesCount: 0,
    photosCount: 0,
    docsCount: 0,
    totalBytes: 0,
    photosBytes: 0,
    docsBytes: 0,
  };
  collectDriveFilesRecursiveStats_(ws.folder, 3, 0, driveStats);

  return {
    ok: true,
    skipFlush: true,
    sheets: {
      totalRows: totalRows,
      estimatedBytes: estimatedBytes,
      sheetCounts: sheetCounts,
    },
    drive: driveStats,
  };
}

function handleAdminCleanupInactiveUsers_(token, payload) {
  var ws = ensureWorkspace_(true);
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) {
    return { ok: false, error: 'Admin authorization required.' };
  }

  var cutoffDays = Math.max(30, Number((payload && payload.cutoffDays) || 365));
  var cutoffMs = Date.now() - cutoffDays * 24 * 60 * 60 * 1000;
  var requestedUidsMap = {};
  if (payload && Array.isArray(payload.inactiveUids)) {
    for (var qi = 0; qi < payload.inactiveUids.length; qi++) {
      var u = String(payload.inactiveUids[qi] || '').trim();
      if (u) requestedUidsMap[u] = true;
    }
  }

  var allUsers = readRecords_(ws.spreadsheet, 'Users');
  var adminSet = getActiveAdminEmailSet_(ws.spreadsheet);
  var targetUids = {};
  var skippedAdmins = 0;

  for (var i = 0; i < allUsers.length; i++) {
    var row = allUsers[i];
    var uid = String(row.uid || '').trim();
    if (!uid) continue;
    var email = normalizeEmail_(row.email);
    if (isPrimeAdminEmail_(email) || adminSet[email] || String(row.role || '') === 'admin') {
      skippedAdmins++;
      continue;
    }
    if (requestedUidsMap[uid]) {
      targetUids[uid] = true;
      continue;
    }
    var timestamps = [row.lastLoginAt, row.lastWorkAt, row.updatedAt, row.createdAt];
    var latestMs = 0;
    for (var t = 0; t < timestamps.length; t++) {
      if (!timestamps[t]) continue;
      var parsed = Date.parse(String(timestamps[t]));
      if (!isNaN(parsed) && parsed > latestMs) latestMs = parsed;
    }
    if (latestMs > 0 && latestMs <= cutoffMs) {
      targetUids[uid] = true;
    }
  }

  var deletedUids = Object.keys(targetUids);
  if (deletedUids.length === 0) {
    return {
      ok: true,
      skipFlush: true,
      deletedUsersCount: 0,
      deletedUserUids: [],
      deletedDriveFilesCount: 0,
      skippedAdminsCount: skippedAdmins,
    };
  }

  // Trash Drive files owned by those inactive users
  var deletedDriveFiles = 0;
  var driveRows = readRecords_(ws.spreadsheet, 'Drive_Files');
  for (var di = 0; di < driveRows.length; di++) {
    if (targetUids[String(driveRows[di].ownerUid || '')] && driveRows[di].id) {
      try {
        DriveApp.getFileById(String(driveRows[di].id)).setTrashed(true);
        deletedDriveFiles++;
      } catch (eTr) {}
    }
  }

  deleteRowsMatching_(ws.spreadsheet, 'Drive_Files', function (r) {
    return Boolean(targetUids[String(r.ownerUid || '')]);
  });
  deleteRowsMatching_(ws.spreadsheet, 'Notifications', function (r) {
    return Boolean(targetUids[String(r.recipientUid || '')] || targetUids[String(r.senderUid || '')]);
  });
  deleteRowsMatching_(ws.spreadsheet, 'Sessions', function (r) {
    return Boolean(targetUids[String(r.uid || '')]);
  });
  deleteRowsMatching_(ws.spreadsheet, 'Users', function (r) {
    return Boolean(targetUids[String(r.uid || '')]);
  });

  clearCollectionsMetaCache_();
  return {
    ok: true,
    deletedUsersCount: deletedUids.length,
    deletedUserUids: deletedUids,
    deletedDriveFilesCount: deletedDriveFiles,
    skippedAdminsCount: skippedAdmins,
  };
}

function trashNonAdminDriveFilesRecursive_(folder, protectedFileIds, maxDepth, depth) {
  if (!folder || depth > maxDepth) return 0;
  var trashed = 0;
  try {
    var files = folder.getFiles();
    while (files.hasNext()) {
      var f = files.next();
      if (f.isTrashed()) continue;
      if (protectedFileIds[f.getId()]) continue;
      try {
        f.setTrashed(true);
        trashed++;
      } catch (eF) {}
    }
    var subs = folder.getFolders();
    while (subs.hasNext()) {
      var s = subs.next();
      if (!s.isTrashed()) {
        trashed += trashNonAdminDriveFilesRecursive_(s, protectedFileIds, maxDepth, depth + 1);
      }
    }
  } catch (eDir) {}
  return trashed;
}

function handleAdminHyperReset_(token, payload) {
  var ws = ensureWorkspace_(true);
  var session = requireAuth_(ws.spreadsheet, token);
  if (!session.isAdmin) {
    return { ok: false, error: 'Admin authorization required for Hyper Reset.' };
  }

  var adminEmailsMap = getActiveAdminEmailSet_(ws.spreadsheet);
  adminEmailsMap[getPrimeAdminEmail_()] = true;
  if (session.email) adminEmailsMap[normalizeEmail_(session.email)] = true;
  if (payload && Array.isArray(payload.adminEmails)) {
    for (var ae = 0; ae < payload.adminEmails.length; ae++) {
      var cleanAe = normalizeEmail_(payload.adminEmails[ae]);
      if (cleanAe) adminEmailsMap[cleanAe] = true;
    }
  }

  var protectedAdminUids = {};
  if (session.uid) protectedAdminUids[String(session.uid)] = true;

  // Keep Admin personal files (if any) safe when wiping Drive
  var protectedFileIds = {};
  var allUsers = readRecords_(ws.spreadsheet, 'Users');
  for (var ui = 0; ui < allUsers.length; ui++) {
    var uRow = allUsers[ui];
    var uEmail = normalizeEmail_(uRow.email);
    if (isPrimeAdminEmail_(uEmail) || adminEmailsMap[uEmail] || String(uRow.role || '') === 'admin') {
      protectedAdminUids[String(uRow.uid || '')] = true;
      var avId = extractDriveFileIdFromUrl_(uRow.avatarUrl);
      if (avId) protectedFileIds[avId] = true;
    }
  }

  var sheetRowsDeleted = 0;
  var protectedSheets = {
    App_Config: true,
    Admins: true,
    Developer_Apps: true,
  };

  var allSheets = ws.spreadsheet.getSheets();
  for (var si = 0; si < allSheets.length; si++) {
    var sheet = allSheets[si];
    var shName = sheet.getName();
    if (protectedSheets[shName]) continue;
    if (shName === 'Users') {
      sheetRowsDeleted += deleteRowsMatching_(ws.spreadsheet, 'Users', function (r) {
        var rEmail = normalizeEmail_(r.email);
        return !(isPrimeAdminEmail_(rEmail) || adminEmailsMap[rEmail] || String(r.role || '') === 'admin');
      });
    } else if (shName === 'Sessions') {
      sheetRowsDeleted += deleteRowsMatching_(ws.spreadsheet, 'Sessions', function (r) {
        return !protectedAdminUids[String(r.uid || '')];
      });
    } else if (sheet.getLastRow() > 1) {
      var rowsCount = sheet.getLastRow() - 1;
      sheet.deleteRows(2, rowsCount);
      sheetRowsDeleted += rowsCount;
      invalidateSheetMemCache_(ws.spreadsheet, shName);
    }
  }

  // Trash test/user Drive files inside app folder while keeping Admin avatars & folder hierarchy
  var driveFilesTrashed = trashNonAdminDriveFilesRecursive_(ws.folder, protectedFileIds, 4, 0);

  clearCollectionsMetaCache_();
  return {
    ok: true,
    deletedSheetRows: sheetRowsDeleted,
    deletedDriveFiles: driveFilesTrashed,
    preservedAdmins: Object.keys(adminEmailsMap),
  };
}



