/**
 * The fields, as data.
 *
 * Every label, option set and ordering here is copied from the app's own
 * screens so a certificate written on a laptop is indistinguishable from one
 * written on a phone — the brief was "exact same formatting as the app", and
 * the PDF templates are already verbatim copies, so the inputs feeding them
 * have to match too.
 *
 * Declared as data rather than JSX for one reason: a test can walk it against
 * the app's own type defaults and fail when a field exists in the payload but
 * has no input on this screen. A missing input is otherwise invisible — the
 * form saves happily and the certificate simply has a blank where a reading
 * should be.
 *
 * Two things from the app are deliberately absent, both hardware: scanning a
 * serial number with the camera, and pulling readings off a TPI analyser over
 * Bluetooth. A browser has neither.
 */

export const YES_NO_NA = ['Yes', 'No', 'N/A'];
/**
 * Tightness gets a fourth answer.
 *
 * "N/A" is a judgement — the engineer decided the test did not apply. "Not
 * tested" is the absence of one, and a reader cannot tell that from an
 * unticked box. The certificate prints it in words.
 */
export const TIGHTNESS_OPTIONS = ['Yes', 'No', 'N/A', 'Not tested'];
export const PASS_FAIL_NA = ['Pass', 'Fail', 'N/A'];
export const SAFE_UNSAFE = ['Safe', 'Unsafe'];

export const FLUE_TYPES = [
  'Balanced Flue', 'Room Sealed', 'Open Flue',
  'Flu-less', 'Conventional Flue', 'Fanned Flue',
];
export const APPLIANCE_CATEGORIES = ['Boiler', 'Fire', 'Cooker', 'Hob', 'Other'];
export const BOILER_TYPES = ['Combi', 'System', 'Regular (Heat Only)', 'Back Boiler'];
export const FUEL_TYPES = [
  'Natural Gas', 'LPG', 'Butane', 'Light Oil', 'Heavy Oil',
  'Bituminous Coal', 'Anthracite Coal', 'Coke', 'Wood', 'Bagasse', 'Wood Pellet',
];
export const HEAT_INPUT_UNITS = ['kW/h', 'Btu/h'];

const text = (key, label, placeholder) => ({ key, label, type: 'text', placeholder });
const choice = (key, label, options) => ({ key, label, type: 'choice', options });
const select = (key, label, options) => ({ key, label, type: 'select', options });
const fga = (key, label) => ({ key, label, type: 'fga' });
const notes = (key, label, placeholder) => ({ key, label, type: 'notes', placeholder });

// ─── CP12 appliance ─────────────────────────────────────────────

export const CP12_APPLIANCE_SECTIONS = [
  {
    title: 'Appliance Details',
    fields: [
      text('location', 'Location', 'e.g. Kitchen'),
      text('make', 'Make', 'e.g. Worcester'),
      text('model', 'Model', 'e.g. Greenstar 30i'),
      text('type', 'Type', 'e.g. Boiler'),
      text('serialNumber', 'Serial Number', 'Serial number'),
      text('gcNumber', 'GC Number', 'GC number'),
      select('flueType', 'Flue Type', FLUE_TYPES),
      text('operatingPressure', 'Operating Pressure (mBar)', 'e.g. 20'),
      { key: 'heatInput', label: 'Heat Input', type: 'measure', unitKey: 'heatInputUnit', units: HEAT_INPUT_UNITS },
    ],
  },
  {
    title: 'Safety Tests',
    fields: [
      choice('safetyDevices', 'Safety Devices', YES_NO_NA),
      choice('spillageTest', 'Spillage Test', PASS_FAIL_NA),
      choice('smokePelletFlueTest', 'Smoke Pellet Flue Test', PASS_FAIL_NA),
    ],
  },
  {
    title: 'FGA Readings',
    fields: [fga('fgaLow', 'FGA Low'), fga('fgaHigh', 'FGA High')],
  },
  {
    title: 'Appliance Checks',
    fields: [
      choice('satisfactoryTermination', 'Satisfactory Termination', YES_NO_NA),
      choice('flueVisualCondition', 'Flue Visual Condition', YES_NO_NA),
      choice('adequateVentilation', 'Adequate Ventilation', YES_NO_NA),
      choice('landlordsAppliance', "Landlord's Appliance", YES_NO_NA),
      choice('inspected', 'Inspected', YES_NO_NA),
      choice('applianceVisualCheck', 'Appliance Visual Check', YES_NO_NA),
      choice('applianceServiced', 'Appliance Serviced', YES_NO_NA),
      choice('applianceSafeToUse', 'Appliance Safe to Use', YES_NO_NA),
    ],
  },
];

/** Who took the certificate, left blank unless somebody says otherwise. */
export const CP12_RECEIPT_FIELDS = [
  text('receivedByName', 'Received By (name)', 'Left blank for signing on the day'),
  { key: 'receivedByDate', label: 'Received On', type: 'date' },
];

export const CP12_FINAL_SECTIONS = [
  {
    title: 'Installation Checks',
    fields: [
      choice('visualInspection', 'Satisfactory Visual Inspection', YES_NO_NA),
      choice('ecvAccessible', 'ECV Accessible', YES_NO_NA),
      choice('tightnessTest', 'Tightness Test Satisfactory', TIGHTNESS_OPTIONS),
      choice('equipotentialBonding', 'Equipotential Bonding Satisfactory', YES_NO_NA),
    ],
  },
  {
    title: 'Alarms',
    fields: [
      choice('coAlarmFitted', 'CO Alarm Fitted', YES_NO_NA),
      choice('coAlarmTestSatisfactory', 'Testing of CO Alarm Satisfactory', YES_NO_NA),
      { key: 'coAlarmTestDate', label: 'CO Alarm Test Date', type: 'date' },
      { key: 'coAlarmExpiryDate', label: 'CO Alarm Expiry Date', type: 'date' },
      choice('coAlarmInDate', 'CO Alarm Within Date', YES_NO_NA),
      choice('smokeAlarmFitted', 'Smoke Alarm Fitted', YES_NO_NA),
      choice('smokeAlarmTested', 'Smoke Alarm Tested', YES_NO_NA),
    ],
  },
  {
    title: 'Findings',
    fields: [
      notes('faults', 'Faults', 'Any defects found'),
      notes('rectificationWork', 'Rectification Work', 'Work needed to put it right'),
      notes('workCarriedOut', 'Work Carried Out', 'What was done on the day'),
    ],
  },
];

// ─── Service record appliance ───────────────────────────────────

export const SERVICE_APPLIANCE_IDENTIFICATION = [
  select('category', 'Category', APPLIANCE_CATEGORIES),
  text('location', 'Location', 'e.g. Kitchen'),
  text('make', 'Make', 'e.g. Worcester'),
  text('model', 'Model', 'e.g. Greenstar 30i'),
  text('serialNumber', 'Serial Number', 'Serial number'),
  text('gcNumber', 'GC Number', 'GC number'),
  select('boilerType', 'Boiler Type', BOILER_TYPES),
  select('fuelType', 'Fuel Type', FUEL_TYPES),
  select('flueType', 'Flue Type', FLUE_TYPES),
];

export const SERVICE_APPLIANCE_READINGS = [
  text('operatingPressure', 'Operating Pressure (mBar)', 'e.g. 20'),
  text('burnerPressure', 'Burner Pressure (mBar)', 'e.g. 10'),
  text('standingPressure', 'Standing Pressure (mBar)', 'e.g. 21'),
  text('heatInput', 'Heat Input (kW)', 'e.g. 24'),
];

/**
 * The component checks, which depend on what the appliance is.
 *
 * Copied from getComponentChecks in the app's service screen — a cooker has
 * no heat exchanger and asking about one invites a meaningless answer.
 */
export function componentChecksFor(category) {
  const common = [
    ['burnerChecked', 'Burner Inspected/Cleaned'],
    ['gasValveChecked', 'Gas Valve Checked'],
    ['controlsChecked', 'Controls Checked'],
    ['flueChecked', 'Flue Inspected'],
    ['sealsGasketsChecked', 'Seals/Gaskets Checked'],
    ['ventilationAdequate', 'Ventilation Adequate'],
    ['expansionVesselChecked', 'Expansion Vessel Checked'],
    ['expansionVesselRecharged', 'Expansion Vessel Recharged'],
  ];

  if (category === 'Boiler') {
    return [...common,
      ['electrodesChecked', 'Electrodes Inspected/Cleaned'],
      ['heatExchangerChecked', 'Heat Exchanger Inspected'],
      ['condenseTrapCleaned', 'Condense Trap Cleaned'],
      ['fanChecked', 'Fan Operation Checked'],
      ['sparkGeneratorChecked', 'Spark Generator Checked'],
      ['pcbChecked', 'PCB/Controls Checked'],
      ['thermistorChecked', 'Thermistor(s) Checked'],
      ['pumpChecked', 'Pump Operation Checked'],
    ].map(([key, label]) => choice(key, label, YES_NO_NA));
  }

  if (category === 'Fire') {
    return [...common,
      ['electrodesChecked', 'Pilot/Electrodes Checked'],
      ['heatExchangerChecked', 'Heat Exchanger / Radiants'],
      ['sparkGeneratorChecked', 'Spark Generator / Piezo'],
    ].map(([key, label]) => choice(key, label, YES_NO_NA));
  }

  // Cooker / Hob / Other
  return [...common, ['sparkGeneratorChecked', 'Ignition System Checked']]
    .map(([key, label]) => choice(key, label, YES_NO_NA));
}

/** Safety tests, likewise conditional: a hob has no flue to spill from. */
export function safetyTestsFor(category) {
  const tests = [
    choice('safetyDeviceOperation', 'Safety Device Operation', PASS_FAIL_NA),
    choice('gasSoundness', 'Gas Soundness', PASS_FAIL_NA),
  ];
  if (category !== 'Cooker' && category !== 'Hob') {
    tests.push(
      choice('spillageTest', 'Spillage Test', PASS_FAIL_NA),
      choice('flueFlowTest', 'Flue Flow Test', PASS_FAIL_NA),
    );
  }
  return tests;
}

export const SERVICE_APPLIANCE_OUTCOME = [
  choice('applianceCondition', 'Appliance Condition', SAFE_UNSAFE),
  notes('partsReplaced', 'Parts Replaced', 'Anything fitted on the day'),
  notes('defectsFound', 'Defects Found', 'What was wrong'),
  notes('remedialActionTaken', 'Remedial Action Taken', 'What was done about it'),
  notes('recommendedWork', 'Recommended Work', 'What still needs doing'),
  notes('engineerNotes', 'Engineer Notes', 'Anything else worth recording'),
];

export const SERVICE_FINAL_SECTIONS = [
  {
    title: 'Installation Checks',
    fields: [
      choice('tightnessTestPerformed', 'Tightness Test Performed', YES_NO_NA),
      choice('gasMeterCondition', 'Gas Meter in Good Condition', YES_NO_NA),
      choice('emergencyControlAccessible', 'Emergency Control Accessible', YES_NO_NA),
      choice('ventilationSatisfactory', 'Ventilation Satisfactory', YES_NO_NA),
      choice('pipeworkCondition', 'Pipework Condition Satisfactory', YES_NO_NA),
    ],
  },
  {
    title: 'Alarms',
    fields: [
      choice('coAlarmFitted', 'CO Alarm Fitted', YES_NO_NA),
      choice('coAlarmTested', 'CO Alarm Tested', YES_NO_NA),
      choice('coAlarmInDate', 'CO Alarm Within Date', YES_NO_NA),
    ],
  },
  {
    title: 'Findings',
    fields: [
      notes('overallFaults', 'Overall Faults', 'Anything found across the installation'),
      notes('additionalWork', 'Additional Work', 'Work carried out or still needed'),
    ],
  },
];

/** Fields the browser cannot offer, and why. Asserted by the schema test. */
export const HARDWARE_ONLY_FIELDS = {
  serialNumberScan: 'needs the phone camera',
  tpiBluetooth: 'needs a Bluetooth flue gas analyser',
};
