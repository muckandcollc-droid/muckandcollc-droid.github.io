/* BayDesk — sample.js: fictional sample plant ("Riverbend Assembly Plant") */
(function () {
  'use strict';
  const BD = (window.BayDesk = window.BayDesk || {});

  function hoursFromNow(h) {
    return new Date(Date.now() + h * 3600000).toISOString();
  }
  function minsAgo(m) {
    return new Date(Date.now() - m * 60000).toISOString();
  }
  function daysFromNow(d) {
    return BD.todayIso(d);
  }

  function makeSampleSig(name) {
    try {
      const c = document.createElement('canvas');
      c.width = 360;
      c.height = 100;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, 360, 100);
      ctx.strokeStyle = '#14213D';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(24, 62);
      ctx.bezierCurveTo(60, 22, 95, 84, 140, 48);
      ctx.bezierCurveTo(180, 20, 220, 78, 290, 52);
      ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.font = '12px sans-serif';
      ctx.fillText(name + ' (sample)', 24, 88);
      return c.toDataURL('image/png');
    } catch (_) { return ''; }
  }

  BD.loadSamplePlant = async function () {
    BD.snapshot();
    const s1 = 'sig_sample_1';
    const s2 = 'sig_sample_2';
    const s3 = 'sig_sample_3';
    await BD.mediaPut(s1, makeSampleSig('C. Navarro'));
    await BD.mediaPut(s2, makeSampleSig('M. Kowalski'));
    await BD.mediaPut(s3, makeSampleSig('T. Jenkins'));

    const roster = [
      { id: 'p_1', name: 'Marcus Kowalski', company: 'Northstar Mechanical', badge: 'NS-4012', trade: 'Millwright', phone: '555-0142',
        certs: [
          { type: 'Site Orientation', date: daysFromNow(-300), expiry: daysFromNow(65) },
          { type: 'LOTO', date: daysFromNow(-345), expiry: daysFromNow(20) },
          { type: 'Forklift / PIT', date: daysFromNow(-200), expiry: daysFromNow(165) }
        ]
      },
      { id: 'p_2', name: 'Diana Reyes', company: 'Northstar Mechanical', badge: 'NS-4018', trade: 'Pipefitter / Welder', phone: '555-0148',
        certs: [
          { type: 'Site Orientation', date: daysFromNow(-210), expiry: daysFromNow(155) },
          { type: 'Confined Space Entry', date: daysFromNow(-380), expiry: daysFromNow(-15) },
          { type: 'Fall Protection', date: daysFromNow(-350), expiry: daysFromNow(15) }
        ]
      },
      { id: 'p_3', name: 'Trevor Jenkins', company: 'Great Lakes Controls', badge: 'GL-2204', trade: 'Controls Electrician', phone: '555-0191',
        certs: [
          { type: 'Site Orientation', date: daysFromNow(-180), expiry: daysFromNow(185) },
          { type: 'NFPA 70E', date: daysFromNow(-340), expiry: daysFromNow(25) },
          { type: 'LOTO', date: daysFromNow(-120), expiry: daysFromNow(245) }
        ]
      },
      { id: 'p_4', name: 'Ananya Patel', company: 'Great Lakes Controls', badge: 'GL-2219', trade: 'Robotics Tech', phone: '555-0195',
        certs: [
          { type: 'Site Orientation', date: daysFromNow(-90), expiry: daysFromNow(275) },
          { type: 'LOTO', date: daysFromNow(-390), expiry: daysFromNow(-25) },
          { type: 'Aerial Lift', date: daysFromNow(-150), expiry: daysFromNow(215) }
        ]
      },
      { id: 'p_5', name: 'Ray Brooks', company: 'Redline Rigging & Iron', badge: 'RR-1103', trade: 'Ironworker / Rigger', phone: '555-0163',
        certs: [
          { type: 'Site Orientation', date: daysFromNow(-100), expiry: daysFromNow(265) },
          { type: 'Crane / Rigging', date: daysFromNow(-140), expiry: daysFromNow(225) },
          { type: 'Fall Protection', date: daysFromNow(-140), expiry: daysFromNow(225) }
        ]
      },
      { id: 'p_6', name: 'Hannah Lindholm', company: 'Redline Rigging & Iron', badge: 'RR-1117', trade: 'Safety Coordinator', phone: '555-0169',
        certs: [
          { type: 'Site Orientation', date: daysFromNow(-60), expiry: daysFromNow(305) },
          { type: 'Confined Space Entry', date: daysFromNow(-355), expiry: daysFromNow(10) }
        ]
      },
      { id: 'p_7', name: 'Carlos Navarro', company: 'Riverbend Plant Ops', badge: 'RB-0104', trade: 'Area Superintendent', phone: '555-0104',
        certs: [
          { type: 'Site Orientation', date: daysFromNow(-30), expiry: daysFromNow(335) },
          { type: 'LOTO', date: daysFromNow(-30), expiry: daysFromNow(335) }
        ]
      },
      { id: 'p_8', name: 'Devon Brooks-Miller', company: 'Midwest Conveyor Co', badge: 'MC-3310', trade: 'Conveyor Tech', phone: '555-0177',
        certs: [
          { type: 'Site Orientation', date: daysFromNow(-200), expiry: daysFromNow(165) },
          { type: 'Aerial Lift', date: daysFromNow(-372), expiry: daysFromNow(-7) }
        ]
      }
    ];

    const equipment = [
      {
        id: 'eq_1', name: 'Final Line Overhead Conveyor #3', type: 'Conveyor', area: 'General Assembly', colLine: 'K-14', serial: 'CV-3092',
        pmDue: daysFromNow(5),
        pmChecklist: [
          { text: 'Inspect drive chain tension & lubrication', done: true },
          { text: 'Check gearbox oil level and seals', done: true },
          { text: 'Verify e-stop pull-cord switches', done: false }
        ],
        downtime: [
          { id: 'dt_1', start: minsAgo(480), stop: minsAgo(435), cause: 'Worn drive roller bearing seized', fix: 'Replaced 6205-2RS bearing and realigned belt', who: 'Marcus Kowalski' },
          { id: 'dt_2', start: minsAgo(2200), stop: minsAgo(2155), cause: 'Photoeye sensor misalignment', fix: 'Replaced bracket and re-aimed reflector', who: 'Trevor Jenkins' }
        ]
      },
      {
        id: 'eq_2', name: 'ASRS High-Bay Crane Aisle 2', type: 'ASRS', area: 'Body Shop', colLine: 'D-08', serial: 'AS-204',
        pmDue: daysFromNow(-2),
        pmChecklist: [
          { text: 'Inspect hoist wire rope for fraying', done: false },
          { text: 'Clean optical positioning laser lens', done: true },
          { text: 'Test shuttle fork limit switches', done: false }
        ],
        downtime: [
          { id: 'dt_3', start: minsAgo(900), stop: minsAgo(840), cause: 'Encoder fault on Z-axis lift', fix: 'Swapped proximity sensor & homed mast', who: 'Ananya Patel' }
        ]
      },
      {
        id: 'eq_3', name: 'Spot Weld Robot Cell R-12', type: 'Robot', area: 'Body Shop', colLine: 'B-11', serial: 'RB-1208',
        pmDue: daysFromNow(14),
        pmChecklist: [
          { text: 'Check dress pack hose wear', done: true },
          { text: 'Inspect weld tip dresser blades', done: true },
          { text: 'Verify safety light curtain muting', done: true }
        ],
        downtime: [
          { id: 'dt_4', start: minsAgo(3100), stop: minsAgo(3070), cause: 'Weld cable coolant leak at J4', fix: 'Replaced 1/2" coolant hose & clamps', who: 'Diana Reyes' }
        ]
      },
      {
        id: 'eq_4', name: '20-Ton Bridge Crane Bay 4', type: 'Crane / Hoist', area: 'Stamping', colLine: 'F-03', serial: 'CR-420',
        pmDue: daysFromNow(21),
        pmChecklist: [
          { text: 'Verify hook latch and throat opening', done: true },
          { text: 'Test upper limit switch & pendant', done: false }
        ],
        downtime: []
      },
      {
        id: 'eq_5', name: '800-Ton Transfer Press #2', type: 'Press', area: 'Stamping', colLine: 'F-06', serial: 'PR-802',
        pmDue: daysFromNow(3),
        pmChecklist: [
          { text: 'Inspect hydraulic manifold pressure', done: true },
          { text: 'Verify die cushion air pressure', done: false },
          { text: 'Check pit sump float switch', done: false }
        ],
        downtime: [
          { id: 'dt_5', start: minsAgo(1600), stop: minsAgo(1555), cause: 'Hydraulic proportional valve stuck', fix: 'Flushed line and replaced solenoid coil', who: 'Marcus Kowalski' }
        ]
      },
      {
        id: 'eq_6', name: 'Paint Booth Exhaust Fan #1', type: 'Other', area: 'Paint Shop', colLine: 'M-04', serial: 'FN-101',
        pmDue: daysFromNow(9),
        pmChecklist: [
          { text: 'Inspect V-belts for cracking', done: true },
          { text: 'Grease pillow-block bearings', done: false }
        ],
        downtime: []
      }
    ];

    const permits = [
      {
        id: 'pm_1', number: 'PTW-2026-101', type: 'Hot Work', area: 'General Assembly', colLine: 'K-14',
        scope: 'MIG weld conveyor hanger reinforcement bracket', crew: 'M. Kowalski, D. Reyes',
        startTime: hoursFromNow(-2), expiresAt: hoursFromNow(2.5), status: 'Open',
        issuerName: 'Carlos Navarro', issuerSigId: s1,
        receiverName: 'Marcus Kowalski', receiverSigId: s2,
        checklist: [
          { text: 'Combustibles cleared or shielded within 35 ft', done: true },
          { text: 'Fire extinguisher staged at work point', done: true },
          { text: 'Fire watch assigned for work and post-work period', done: true },
          { text: 'Sprinkler / fire alarm status verified with plant', done: true }
        ]
      },
      {
        id: 'pm_2', number: 'PTW-2026-102', type: 'LOTO', area: 'General Assembly', colLine: 'K-14',
        scope: 'Isolate 480V main disconnect & air supply on Conveyor #3', crew: 'T. Jenkins, M. Kowalski',
        startTime: hoursFromNow(-1.5), expiresAt: hoursFromNow(1.75), status: 'Open',
        issuerName: 'Carlos Navarro', issuerSigId: s1,
        receiverName: 'Trevor Jenkins', receiverSigId: s3,
        checklist: [
          { text: 'All energy sources identified (electrical, pneumatic, hydraulic, gravity)', done: true },
          { text: 'Personal locks and tags applied by each worker', done: true },
          { text: 'Stored energy bled / blocked', done: true },
          { text: 'Zero-energy try-out verified', done: true }
        ]
      },
      {
        id: 'pm_3', number: 'PTW-2026-103', type: 'Confined Space', area: 'Stamping', colLine: 'F-06',
        scope: 'Inspect sump pump and hydraulic return lines in Press Pit #2', crew: 'A. Patel, H. Lindholm',
        startTime: hoursFromNow(-6), expiresAt: hoursFromNow(-0.5), status: 'Open',
        issuerName: 'Carlos Navarro', issuerSigId: s1,
        receiverName: 'Ananya Patel', receiverSigId: s2,
        checklist: [
          { text: 'Atmospheric test completed (O2, LEL, CO, H2S)', done: true },
          { text: 'Dedicated attendant stationed outside entry', done: true },
          { text: 'Ventilation blower running', done: true },
          { text: 'Rescue plan and communication check confirmed', done: true }
        ]
      },
      {
        id: 'pm_4', number: 'PTW-2026-099', type: 'Work at Heights', area: 'Body Shop', colLine: 'D-08',
        scope: 'Replace optical laser reflector on ASRS Aisle 2 upper rail', crew: 'R. Brooks',
        startTime: hoursFromNow(-10), expiresAt: hoursFromNow(-4), status: 'Closed', closedAt: hoursFromNow(-4.2),
        issuerName: 'Carlos Navarro', issuerSigId: s1,
        receiverName: 'Ray Brooks', receiverSigId: s2,
        checklist: [
          { text: 'Full-body harness and lanyard inspected', done: true },
          { text: 'Rated anchor point verified', done: true },
          { text: 'Drop zone barricaded below work area', done: true }
        ]
      }
    ];

    const requests = [
      { id: 'rq_1', area: 'General Assembly', colLine: 'K-14', scope: 'Replace seized roller bearing on Final Line Conveyor #3', priority: 'Urgent', status: 'In progress', equipmentId: 'eq_1', notes: 'LOTO permit PTW-2026-102 active. Parts issued from Crib A.', photos: [], signOffName: '', signOffSigId: '', createdAt: hoursFromNow(-3) },
      { id: 'rq_2', area: 'Body Shop', colLine: 'D-08', scope: 'Calibrate ASRS Aisle 2 Z-axis encoder and test limit switch', priority: 'High', status: 'Approved', equipmentId: 'eq_2', notes: 'Needs aerial lift access during shift changeover.', photos: [], signOffName: '', signOffSigId: '', createdAt: hoursFromNow(-5) },
      { id: 'rq_3', area: 'Stamping', colLine: 'F-06', scope: 'Inspect Press Pit #2 sump pump float and replace solenoid coil', priority: 'High', status: 'Requested', equipmentId: 'eq_5', notes: 'Confined space permit renewal required.', photos: [], signOffName: '', signOffSigId: '', createdAt: hoursFromNow(-7) },
      { id: 'rq_4', area: 'Paint Shop', colLine: 'M-04', scope: 'Swap cracked V-belts on Exhaust Fan #1', priority: 'Medium', status: 'Approved', equipmentId: 'eq_6', notes: 'Schedule during weekend PM window.', photos: [], signOffName: '', signOffSigId: '', createdAt: hoursFromNow(-24) },
      { id: 'rq_5', area: 'Body Shop', colLine: 'B-11', scope: 'Replace leaking J4 coolant hose on Robot Cell R-12', priority: 'High', status: 'Complete', equipmentId: 'eq_3', notes: 'Pressure tested at 80 PSI — no leaks.', photos: [], signOffName: '', signOffSigId: '', createdAt: hoursFromNow(-30) },
      { id: 'rq_6', area: 'Stamping', colLine: 'F-03', scope: 'Annual hook latch & pendant check on 20-Ton Bridge Crane', priority: 'Low', status: 'Signed off', equipmentId: 'eq_4', notes: 'Verified clean operation.', photos: [], signOffName: 'Carlos Navarro', signOffSigId: s1, signedOffAt: hoursFromNow(-12), createdAt: hoursFromNow(-48) }
    ];

    const parts = [
      { id: 'pt_1', partNo: 'BRG-6205-2RS', desc: 'Deep Groove Ball Bearing 25x52x15mm', mfr: 'SKF-Equiv', mfrPartNo: '6205-2RS1', unit: 'ea', unitCost: 18.50, supplier: 'Lakeshore Industrial Supply', stockroom: 'Main Crib', bin: 'A-04-2', cage: 'Cage 1', qty: 2, min: 6, max: 18, criticalEquipmentId: 'eq_1' },
      { id: 'pt_2', partNo: 'SNS-PRX-M18', desc: 'Inductive Proximity Sensor M18 PNP NO', mfr: 'Turck-Equiv', mfrPartNo: 'BI5-M18-AP6X', unit: 'ea', unitCost: 64.00, supplier: 'Great Lakes Automation', stockroom: 'Main Crib', bin: 'B-02-1', cage: 'Controls Cage', qty: 1, min: 4, max: 10, criticalEquipmentId: 'eq_2' },
      { id: 'pt_3', partNo: 'SNS-PHO-24V', desc: 'Retroreflective Photoeye 24VDC w/ Reflector', mfr: 'Banner-Equiv', mfrPartNo: 'QS18VN6LP', unit: 'ea', unitCost: 78.50, supplier: 'Great Lakes Automation', stockroom: 'Main Crib', bin: 'B-02-4', cage: 'Controls Cage', qty: 5, min: 3, max: 8, criticalEquipmentId: 'eq_1' },
      { id: 'pt_4', partNo: 'VLV-SOL-24D', desc: 'Hydraulic Solenoid Valve Coil 24VDC', mfr: 'Vickers-Equiv', mfrPartNo: '02-101726', unit: 'ea', unitCost: 112.00, supplier: 'Lakeshore Industrial Supply', stockroom: 'Main Crib', bin: 'C-01-3', cage: 'Hydraulics', qty: 0, min: 2, max: 6, criticalEquipmentId: 'eq_5' },
      { id: 'pt_5', partNo: 'HSE-CLNT-12', desc: '1/2" EPDM Weld Coolant Hose (ft)', mfr: 'Parker-Equiv', mfrPartNo: '7219-501', unit: 'ft', unitCost: 4.25, supplier: 'Midwest Fluid Power', stockroom: 'Main Crib', bin: 'C-03-1', cage: 'Hydraulics', qty: 45, min: 25, max: 100, criticalEquipmentId: 'eq_3' },
      { id: 'pt_6', partNo: 'BLT-V-B68', desc: 'Heavy-Duty V-Belt B68 Matched Pair', mfr: 'Gates-Equiv', mfrPartNo: 'B68-HI', unit: 'set', unitCost: 34.00, supplier: 'Lakeshore Industrial Supply', stockroom: 'East Annex', bin: 'E-01-2', cage: 'Open Rack', qty: 1, min: 3, max: 8, criticalEquipmentId: 'eq_6' },
      { id: 'pt_7', partNo: 'CHN-80-10FT', desc: 'ANSI #80 Roller Chain 10ft Box', mfr: 'Tsubaki-Equiv', mfrPartNo: 'RS80-1-10', unit: 'box', unitCost: 145.00, supplier: 'Lakeshore Industrial Supply', stockroom: 'East Annex', bin: 'E-02-1', cage: 'Heavy Rack', qty: 3, min: 2, max: 5, criticalEquipmentId: 'eq_1' },
      { id: 'pt_8', partNo: 'FUS-CC-15A', desc: 'Class CC Time-Delay Fuse 15A 600V', mfr: 'Bussmann-Equiv', mfrPartNo: 'LP-CC-15', unit: 'ea', unitCost: 9.75, supplier: 'Great Lakes Automation', stockroom: 'Main Crib', bin: 'B-05-2', cage: 'Controls Cage', qty: 18, min: 10, max: 30, criticalEquipmentId: '' },
      { id: 'pt_9', partNo: 'FUS-J-60A', desc: 'Class J Dual-Element Fuse 60A 600V', mfr: 'Bussmann-Equiv', mfrPartNo: 'LPJ-60SP', unit: 'ea', unitCost: 26.50, supplier: 'Great Lakes Automation', stockroom: 'Main Crib', bin: 'B-05-5', cage: 'Controls Cage', qty: 4, min: 6, max: 12, criticalEquipmentId: '' },
      { id: 'pt_10', partNo: 'LUB-MOB-220', desc: 'Synthetic Gear Oil ISO VG 220 (5 Gal)', mfr: 'Industrial Lube', mfrPartNo: 'SHC-220-5G', unit: 'pail', unitCost: 189.00, supplier: 'Lakeshore Industrial Supply', stockroom: 'East Annex', bin: 'L-01-1', cage: 'Flammables', qty: 4, min: 2, max: 6, criticalEquipmentId: '' },
      { id: 'pt_11', partNo: 'LUB-GRS-EP2', desc: 'Lithium Complex EP2 Grease Cartridge', mfr: 'Industrial Lube', mfrPartNo: 'EP2-14OZ', unit: 'tube', unitCost: 6.50, supplier: 'Lakeshore Industrial Supply', stockroom: 'Main Crib', bin: 'A-09-1', cage: 'Open Rack', qty: 24, min: 12, max: 36, criticalEquipmentId: '' },
      { id: 'pt_12', partNo: 'PPE-LOTO-PAD', desc: 'Red Safety Padlock Keyed-Different', mfr: 'Master-Equiv', mfrPartNo: '410RED', unit: 'ea', unitCost: 14.25, supplier: 'Harbor Safety Supply', stockroom: 'Main Crib', bin: 'S-01-1', cage: 'Safety Crib', qty: 15, min: 10, max: 25, criticalEquipmentId: '' },
      { id: 'pt_13', partNo: 'PPE-GLV-CUT4', desc: 'ANSI A4 Cut-Resistant Nitrile Gloves (L)', mfr: 'Harbor Safety', mfrPartNo: 'HS-A4-LG', unit: 'pair', unitCost: 7.80, supplier: 'Harbor Safety Supply', stockroom: 'Main Crib', bin: 'S-02-3', cage: 'Safety Crib', qty: 32, min: 20, max: 60, criticalEquipmentId: '' },
      { id: 'pt_14', partNo: 'WLD-TIP-045', desc: 'MIG Contact Tip .045" Heavy Duty', mfr: 'Tregaskiss-Equiv', mfrPartNo: '403-14-45', unit: 'ea', unitCost: 2.15, supplier: 'Midwest Fluid Power', stockroom: 'Main Crib', bin: 'W-01-2', cage: 'Weld Crib', qty: 40, min: 25, max: 100, criticalEquipmentId: 'eq_3' },
      { id: 'pt_15', partNo: 'WLD-WIR-045', desc: 'ER70S-6 MIG Wire .045" 33lb Spool', mfr: 'Lincoln-Equiv', mfrPartNo: 'L56-045-33', unit: 'spool', unitCost: 92.00, supplier: 'Midwest Fluid Power', stockroom: 'Main Crib', bin: 'W-02-1', cage: 'Weld Crib', qty: 2, min: 3, max: 6, criticalEquipmentId: '' },
      { id: 'pt_16', partNo: 'FLT-HYD-10U', desc: 'High-Pressure Hydraulic Return Filter 10u', mfr: 'Donaldson-Equiv', mfrPartNo: 'P164378', unit: 'ea', unitCost: 54.00, supplier: 'Midwest Fluid Power', stockroom: 'Main Crib', bin: 'C-02-2', cage: 'Hydraulics', qty: 3, min: 2, max: 6, criticalEquipmentId: 'eq_5' },
      { id: 'pt_17', partNo: 'SW-LMT-ARM', desc: 'Heavy-Duty Rotary Arm Limit Switch', mfr: 'Allen-Equiv', mfrPartNo: '802T-ATP', unit: 'ea', unitCost: 138.00, supplier: 'Great Lakes Automation', stockroom: 'Main Crib', bin: 'B-03-2', cage: 'Controls Cage', qty: 2, min: 2, max: 5, criticalEquipmentId: 'eq_2' },
      { id: 'pt_18', partNo: 'FST-M12-109', desc: 'M12x40 Class 10.9 Hex Flange Bolt (Box 50)', mfr: 'Fastener Direct', mfrPartNo: 'FD-M1240-109', unit: 'box', unitCost: 28.00, supplier: 'Lakeshore Industrial Supply', stockroom: 'Main Crib', bin: 'A-01-5', cage: 'Open Rack', qty: 6, min: 3, max: 10, criticalEquipmentId: '' },
      { id: 'pt_19', partNo: 'CLM-HSE-12', desc: 'Stainless T-Bolt Hose Clamp 1/2"-3/4"', mfr: 'Midwest Fluid', mfrPartNo: 'TBC-075-SS', unit: 'ea', unitCost: 3.10, supplier: 'Midwest Fluid Power', stockroom: 'Main Crib', bin: 'C-03-2', cage: 'Hydraulics', qty: 28, min: 15, max: 50, criticalEquipmentId: '' },
      { id: 'pt_20', partNo: 'CBL-E-STOP', desc: 'Pull-Cord E-Stop Resettable Switch', mfr: 'Banner-Equiv', mfrPartNo: 'RP-LS42-2', unit: 'ea', unitCost: 165.00, supplier: 'Great Lakes Automation', stockroom: 'Main Crib', bin: 'B-04-1', cage: 'Controls Cage', qty: 0, min: 1, max: 3, criticalEquipmentId: 'eq_1' }
    ];

    const pos = [
      {
        id: 'po_1', number: 'PO-2026-410', supplier: 'Lakeshore Industrial Supply', date: daysFromNow(-4), status: 'Partial', notes: 'Rush bearings & solenoid coils for GA/Stamping',
        lines: [
          { partId: 'pt_1', partNo: 'BRG-6205-2RS', desc: 'Deep Groove Ball Bearing 25x52x15mm', qtyOrdered: 16, qtyReceived: 10, unitCost: 18.50 },
          { partId: 'pt_4', partNo: 'VLV-SOL-24D', desc: 'Hydraulic Solenoid Valve Coil 24VDC', qtyOrdered: 6, qtyReceived: 0, unitCost: 112.00 }
        ]
      },
      {
        id: 'po_2', number: 'PO-2026-411', supplier: 'Great Lakes Automation', date: daysFromNow(-1), status: 'Open', notes: 'Critical sensors & e-stop switch',
        lines: [
          { partId: 'pt_2', partNo: 'SNS-PRX-M18', desc: 'Inductive Proximity Sensor M18 PNP NO', qtyOrdered: 8, qtyReceived: 0, unitCost: 64.00 },
          { partId: 'pt_20', partNo: 'CBL-E-STOP', desc: 'Pull-Cord E-Stop Resettable Switch', qtyOrdered: 2, qtyReceived: 0, unitCost: 165.00 }
        ]
      }
    ];

    const usages = [
      { id: 'us_1', date: minsAgo(440), partId: 'pt_1', partNo: 'BRG-6205-2RS', desc: 'Deep Groove Ball Bearing 25x52x15mm', qty: 2, unitCost: 18.50, totalCost: 37.00, equipmentId: 'eq_1', requestId: 'rq_1', downtimeId: 'dt_1', issuedTo: 'Marcus Kowalski' },
      { id: 'us_2', date: minsAgo(850), partId: 'pt_2', partNo: 'SNS-PRX-M18', desc: 'Inductive Proximity Sensor M18 PNP NO', qty: 1, unitCost: 64.00, totalCost: 64.00, equipmentId: 'eq_2', requestId: 'rq_2', downtimeId: 'dt_3', issuedTo: 'Ananya Patel' },
      { id: 'us_3', date: minsAgo(1560), partId: 'pt_4', partNo: 'VLV-SOL-24D', desc: 'Hydraulic Solenoid Valve Coil 24VDC', qty: 1, unitCost: 112.00, totalCost: 112.00, equipmentId: 'eq_5', requestId: 'rq_3', downtimeId: 'dt_5', issuedTo: 'Marcus Kowalski' },
      { id: 'us_4', date: minsAgo(3075), partId: 'pt_5', partNo: 'HSE-CLNT-12', desc: '1/2" EPDM Weld Coolant Hose (ft)', qty: 12, unitCost: 4.25, totalCost: 51.00, equipmentId: 'eq_3', requestId: 'rq_5', downtimeId: 'dt_4', issuedTo: 'Diana Reyes' }
    ];

    const cycleCounts = [
      { id: 'cc_1', date: daysFromNow(-2), partId: 'pt_8', partNo: 'FUS-CC-15A', desc: 'Class CC Time-Delay Fuse 15A 600V', expectedQty: 20, countedQty: 18, varianceQty: -2, varianceCost: -19.50, countedBy: 'Carlos Navarro' }
    ];

    const toolCrib = [
      { id: 'tc_1', toolName: 'Fluke-Class Thermal Imager #2', serial: 'TH-204', personId: 'p_3', personName: 'Trevor Jenkins', checkedOutAt: hoursFromNow(-30), dueAt: hoursFromNow(-6), returnedAt: '', status: 'Out' },
      { id: 'tc_2', toolName: '3/4" Torque Wrench (50–250 ft-lb)', serial: 'TW-088', personId: 'p_1', personName: 'Marcus Kowalski', checkedOutAt: hoursFromNow(-3), dueAt: hoursFromNow(5), returnedAt: '', status: 'Out' },
      { id: 'tc_3', toolName: '4-Gas Confined Space Monitor #1', serial: 'GAS-401', personId: 'p_6', personName: 'Hannah Lindholm', checkedOutAt: hoursFromNow(-8), dueAt: hoursFromNow(-2), returnedAt: hoursFromNow(-2.5), status: 'Returned' }
    ];

    BD.state = {
      plant: {
        name: 'Riverbend Assembly Plant',
        shiftEnd: '18:00',
        areas: ['Body Shop', 'Paint Shop', 'General Assembly', 'Stamping', 'Tool Crib']
      },
      onboarded: true,
      permits: permits,
      requests: requests,
      roster: roster,
      equipment: equipment,
      parts: parts,
      pos: pos,
      usages: usages,
      cycleCounts: cycleCounts,
      toolCrib: toolCrib
    };

    BD.saveState('Loaded sample plant (Riverbend Assembly Plant).');
    if (BD.showApp) BD.showApp();
    if (BD.renderAll) BD.renderAll();
  };
})();
