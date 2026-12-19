import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAiDescriptionDraft,
  applyAiSuggestedTitle,
  createInitialJobFormTextAssistState,
  markUserEditedDescription,
  markUserEditedTitle,
  mergePinnedLocationFields,
  parseReverseGeocodeGoogle,
  parseReverseGeocodeNominatim,
  shouldAutoFillDescription,
} from './jobFormAssist';

test('parseReverseGeocodeGoogle extracts street address, city/state, and Near landmark', () => {
  const parsed = parseReverseGeocodeGoogle([
    {
      types: ['street_address'],
      formatted_address: 'Shop 4, Main Market Rd, Ganj, Betul, Madhya Pradesh 460001, India',
      address_components: [
        { long_name: 'Shop 4', types: ['subpremise'] },
        { long_name: 'Main Market Rd', types: ['route'] },
        { long_name: 'Ganj', types: ['sublocality_level_1', 'sublocality'] },
        { long_name: 'Betul', types: ['locality'] },
        { long_name: 'Madhya Pradesh', types: ['administrative_area_level_1'] },
      ],
    },
    {
      types: ['point_of_interest', 'establishment'],
      name: 'Kothi Bazar Bus Stand',
      formatted_address: 'Kothi Bazar Bus Stand, Betul',
    },
  ]);

  assert.equal(parsed.address, '#Shop 4, Main Market Rd, Ganj');
  assert.equal(parsed.city, 'Betul, Madhya Pradesh');
  assert.equal(parsed.landmark, 'Near Kothi Bazar Bus Stand');
});

test('parseReverseGeocodeNominatim extracts address, city, and landmark cleanly', () => {
  const parsed = parseReverseGeocodeNominatim({
    display_name: 'Station Road, Ganj, Betul, Madhya Pradesh, 460001, India',
    address: {
      shop: 'Sharma Hardware',
      road: 'Station Road',
      suburb: 'Ganj',
      town: 'Betul',
      state: 'Madhya Pradesh',
    },
  });

  assert.equal(parsed.address, 'Sharma Hardware, Station Road, Ganj');
  assert.equal(parsed.city, 'Betul, Madhya Pradesh');
  assert.equal(parsed.landmark, 'Near Sharma Hardware');
});

test('mergePinnedLocationFields auto-fills empty/default fields and strictly preserves customized fields', () => {
  // Case 1: Fresh pin updates all non-customized fields (including placeholder + default city)
  const fresh = mergePinnedLocationFields({
    current: {
      address: 'Pinned Location (21.9012, 77.9012)',
      city: 'Betul, Madhya Pradesh',
      landmark: '',
    },
    customized: { address: false, city: false, landmark: false },
    incoming: {
      address: 'MG Road, Sadar Bazar',
      city: 'Nagpur, Maharashtra',
      landmark: 'Near Variety Square',
    },
  });

  assert.deepEqual(fresh.next, {
    address: 'MG Road, Sadar Bazar',
    city: 'Nagpur, Maharashtra',
    landmark: 'Near Variety Square',
  });
  assert.deepEqual(fresh.skippedCustomKeys, []);

  // Case 2: Re-pinning preserves fields the user customized, skips only those
  const customKept = mergePinnedLocationFields({
    current: {
      address: 'Custom Counter #9, Behind Clock Tower',
      city: 'Betul, Madhya Pradesh',
      landmark: 'Opp. Apna Sweet House',
    },
    customized: { address: true, city: false, landmark: true },
    incoming: {
      address: 'College Road, Civil Lines',
      city: 'Itarsi, Madhya Pradesh',
      landmark: 'Near Civil Lines Crossing',
    },
  });

  assert.deepEqual(customKept.next, {
    address: 'Custom Counter #9, Behind Clock Tower',
    city: 'Itarsi, Madhya Pradesh',
    landmark: 'Opp. Apna Sweet House',
  });
  assert.deepEqual(customKept.updatedKeys, ['city']);
  assert.deepEqual(customKept.skippedCustomKeys, ['address', 'landmark']);
});

test('AI form assist respects user custom typing and existing job edits without interference', () => {
  // Fresh job creation starts open for auto-description
  let state = createInitialJobFormTextAssistState({ isEditing: false });
  assert.equal(shouldAutoFillDescription(state), true);

  // Clicking an AI role chip updates title and still allows auto-filled description
  const chipPick = applyAiSuggestedTitle(state, 'Counter Sales & Billing Helper', '');
  assert.equal(chipPick.applied, true);
  assert.equal(chipPick.nextTitle, 'Counter Sales & Billing Helper');
  state = chipPick.nextState;

  const autoDesc = applyAiDescriptionDraft(
    state,
    'Assist walk-in shop customers, manage billing counter, and restock shelves.',
    ''
  );
  assert.equal(autoDesc.applied, true);

  // User manually edits description -> subsequent auto-fill must NOT overwrite custom text
  state = markUserEditedDescription(autoDesc.nextState, 'My custom shop work instructions here.');
  assert.equal(shouldAutoFillDescription(state), false);
  const blockedAuto = applyAiDescriptionDraft(
    state,
    'Different AI description',
    'My custom shop work instructions here.'
  );
  assert.equal(blockedAuto.applied, false);
  assert.equal(blockedAuto.nextDescription, 'My custom shop work instructions here.');

  // Explicit force trigger ("AI Draft" button) still works on demand
  const forced = applyAiDescriptionDraft(
    state,
    'Updated AI draft on explicit user request.',
    'My custom shop work instructions here.',
    { force: true }
  );
  assert.equal(forced.applied, true);
  assert.equal(forced.nextDescription, 'Updated AI draft on explicit user request.');

  // User custom title works freely and preserves state
  state = markUserEditedTitle(state, 'Night Shift Inventory Supervisor');
  assert.equal(state.titleCustomized, true);

  // Editing an existing saved job never auto-overwrites description
  const editState = createInitialJobFormTextAssistState({
    isEditing: true,
    initialTitle: 'Existing Role',
    initialDescription: 'Existing saved description',
  });
  assert.equal(shouldAutoFillDescription(editState), false);
});
