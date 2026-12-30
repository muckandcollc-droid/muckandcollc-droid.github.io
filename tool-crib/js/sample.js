/* ============================================================
   CribDesk — Realistic Small-Plant Sample Dataset
   ("Great Lakes Precision Machining — Plant 1")
   Manufacturers and vendors are made-up names. No real company names.
   ============================================================ */
window.CRIBDESK_SAMPLE = (function () {
  function daysAgo(n) {
    var d = new Date(Date.now() - n * 86400000);
    return d.toISOString();
  }
  function daysFromNow(n) {
    var d = new Date(Date.now() + n * 86400000);
    return d.toISOString().slice(0, 10);
  }

  return function buildSampleState() {
    var parts = [
      { id: 'P-1001', sku: 'EM-500-4F-CRB', desc: '1/2" 4-Flute Solid Carbide End Mill, AlTiN', category: 'Cutting Tools', type: 'consumable', mfg: 'Northline Cutting Tools', mpn: 'NC-4F-500-ALT', bin: 'Z1-A01-S2-B01', qty: 4, min: 10, max: 30, unitCost: 42.50, criticality: 'A', vendor: 'Northbridge Tooling Co.', leadDays: 2, lastMoved: daysAgo(1), notes: 'Primary rougher for CNC-01 and CNC-02' },
      { id: 'P-1002', sku: 'INS-CNMG-432', desc: 'CNMG 432 Carbide Turning Inserts (10-pk)', category: 'Cutting Tools', type: 'consumable', mfg: 'Ironwood Carbide', mpn: 'CNMG432KC9110', bin: 'Z1-A01-S2-B04', qty: 3, min: 6, max: 18, unitCost: 118.00, criticality: 'A', vendor: 'Northbridge Tooling Co.', leadDays: 2, lastMoved: daysAgo(2), notes: 'Steel turning roughing insert pack' },
      { id: 'P-1003', sku: 'BRG-6205-2RS', desc: '6205-2RS Deep Groove Sealed Ball Bearing', category: 'Bearings & Belts', type: 'consumable', mfg: 'Ridgeway Bearings', mpn: '6205-2RSH', bin: 'Z1-A02-S1-B02', qty: 2, min: 6, max: 16, unitCost: 18.75, criticality: 'A', vendor: 'Lakeshore Industrial Supply', leadDays: 3, lastMoved: daysAgo(3), notes: 'Conveyor idler & press motor drive end' },
      { id: 'P-1004', sku: 'BLT-B68-VBLT', desc: 'B68 Classical Wrapped V-Belt (71" OC)', category: 'Bearings & Belts', type: 'consumable', mfg: 'Beltwright Drive Co.', mpn: '9003-2068', bin: 'Z1-A02-S3-B01', qty: 0, min: 4, max: 10, unitCost: 24.40, criticality: 'A', vendor: 'Lakeshore Industrial Supply', leadDays: 2, lastMoved: daysAgo(4), notes: 'CRITICAL STOCKOUT — PRS-02 flywheel drive' },
      { id: 'P-1005', sku: 'SNS-PRX-M12N', desc: 'M12 Inductive Proximity Sensor, 4mm NPN NO', category: 'Sensors & Electrical', type: 'consumable', mfg: 'Clearpath Sensors', mpn: 'E2E-X4MD1-M1G', bin: 'Z2-A01-S1-B03', qty: 2, min: 5, max: 12, unitCost: 64.00, criticality: 'A', vendor: 'Cedar Ridge Automation', leadDays: 2, lastMoved: daysAgo(2), notes: 'Die-protection & clamp home sensor' },
      { id: 'P-1006', sku: 'FUS-30A-600V', desc: '30A 600V Time-Delay Class CC Fuse (10-pk)', category: 'Sensors & Electrical', type: 'consumable', mfg: 'Copperhill Electric', mpn: 'LP-CC-30', bin: 'Z2-A01-S2-B01', qty: 9, min: 4, max: 12, unitCost: 48.00, criticality: 'B', vendor: 'Harbor Point Supply', leadDays: 1, lastMoved: daysAgo(12), notes: 'Control panel branch protection' },
      { id: 'P-1007', sku: 'VLV-52-24VDC', desc: '5/2-Way Pneumatic Solenoid Valve 24VDC 1/4" NPT', category: 'Pneumatics & Hydraulics', type: 'consumable', mfg: 'Airlane Pneumatics', mpn: 'SY5120-5DZ-02', bin: 'Z2-A02-S1-B05', qty: 1, min: 3, max: 8, unitCost: 89.50, criticality: 'A', vendor: 'Harbor Point Supply', leadDays: 3, lastMoved: daysAgo(5), notes: 'Weld fixture clamp actuator manifold' },
      { id: 'P-1008', sku: 'HYD-FLT-10M', desc: '10-Micron Hydraulic Return Spin-On Filter', category: 'Pneumatics & Hydraulics', type: 'consumable', mfg: 'Lakeshore Hydraulics', mpn: '926169', bin: 'Z2-A02-S3-B02', qty: 6, min: 4, max: 10, unitCost: 34.25, criticality: 'B', vendor: 'Lakeshore Industrial Supply', leadDays: 3, lastMoved: daysAgo(18), notes: 'PRS-02 hydraulic cushion & lube pack' },
      { id: 'P-1009', sku: 'FST-SHCS-M10', desc: 'M10-1.5 x 35mm Socket Head Cap Screw Cl 12.9 (50-pk)', category: 'Fasteners', type: 'consumable', mfg: 'Summit Fasteners', mpn: 'HK-M1035-50', bin: 'Z3-A01-S1-B01', qty: 14, min: 6, max: 20, unitCost: 19.60, criticality: 'C', vendor: 'Red Oak Fastener Supply', leadDays: 2, lastMoved: daysAgo(9), notes: 'Die shoe and fixture mounting' },
      { id: 'P-1010', sku: 'COOL-SYN-5G', desc: 'Semi-Synthetic CNC Coolant Concentrate (5-Gal Pail)', category: 'Consumables', type: 'consumable', mfg: 'Clearflow Lubricants', mpn: 'BC-35-5G', bin: 'Z3-A03-S1-B01', qty: 2, min: 4, max: 10, unitCost: 185.00, criticality: 'B', vendor: 'Northbridge Tooling Co.', leadDays: 3, lastMoved: daysAgo(6), notes: 'Maintain 7–8% refractometer reading' },
      { id: 'P-1011', sku: 'WLD-TIP-045', desc: '.045" Heavy-Duty MIG Contact Tips (25-pk)', category: 'Consumables', type: 'consumable', mfg: 'Arcwell Welding', mpn: '403-20-45', bin: 'Z3-A02-S2-B03', qty: 8, min: 5, max: 15, unitCost: 31.00, criticality: 'B', vendor: 'Pinecrest Gas & Welding', leadDays: 2, lastMoved: daysAgo(4), notes: 'WLD-01 robotic weld torch consumables' },
      { id: 'P-1012', sku: 'PPE-GLV-CUT4', desc: 'ANSI A4 Cut-Resistant Nitrile Gloves, Large (12-pr)', category: 'Safety / PPE', type: 'consumable', mfg: 'Safeguard Glove Co.', mpn: '11-735-9', bin: 'Z3-A03-S2-B04', qty: 11, min: 6, max: 18, unitCost: 72.00, criticality: 'C', vendor: 'Harbor Point Supply', leadDays: 1, lastMoved: daysAgo(7), notes: 'Stamping & sheet handling floor PPE' },
      { id: 'P-1013', sku: 'TL-TRQ-250', desc: '1/2" Drive Click Torque Wrench (50–250 ft-lb)', category: 'Hand & Power Tools', type: 'tool', mfg: 'Trueclick Tools', mpn: '2503MFRMH', bin: 'Z1-A03-S1-B01', qty: 2, min: 1, max: 3, unitCost: 245.00, criticality: 'A', vendor: 'Northbridge Tooling Co.', leadDays: 5, lastMoved: daysAgo(1), notes: 'Annual calibration required', requiresCal: true, calLastDate: daysFromNow(-350), calIntervalDays: 365, calCertNote: 'Sample cert TQ-2214', calOut: false },
      { id: 'P-1014', sku: 'TL-MIC-0102', desc: '1"–2" Digital Outside Micrometer (.00005" res)', category: 'Gages & Metrology', type: 'tool', mfg: 'Precision Bench Instruments', mpn: '293-341-30', bin: 'Z1-A03-S1-B03', qty: 2, min: 1, max: 3, unitCost: 268.00, criticality: 'A', vendor: 'Northbridge Tooling Co.', leadDays: 4, lastMoved: daysAgo(2), notes: 'Calibration sticker #G-114', requiresCal: true, calLastDate: daysFromNow(-380), calIntervalDays: 365, calCertNote: 'Sample sticker #G-114', calOut: false },
      { id: 'P-1015', sku: 'TL-CAL-08D', desc: '8" Coolant-Proof Digital Caliper IP67', category: 'Gages & Metrology', type: 'tool', mfg: 'Precision Bench Instruments', mpn: '500-753-20', bin: 'Z1-A03-S1-B04', qty: 3, min: 2, max: 5, unitCost: 215.00, criticality: 'A', vendor: 'Northbridge Tooling Co.', leadDays: 4, lastMoved: daysAgo(1), notes: 'Return to crib at end of shift', requiresCal: true, calLastDate: daysFromNow(-345), calIntervalDays: 365, calCertNote: 'Sample cert CAL-0871', calOut: false },
      { id: 'P-1016', sku: 'TL-DMM-87V', desc: 'Industrial True-RMS Digital Multimeter', category: 'Hand & Power Tools', type: 'tool', mfg: 'Voltmark Instruments', mpn: 'DMM-87', bin: 'Z1-A03-S2-B01', qty: 1, min: 1, max: 2, unitCost: 485.00, criticality: 'A', vendor: 'Harbor Point Supply', leadDays: 3, lastMoved: daysAgo(5), notes: 'Electrical troubleshooting — signed checkout required' },
      { id: 'P-1017', sku: 'TL-IMP-18V', desc: '18V Brushless 1/2" High-Torque Impact Wrench Kit', category: 'Hand & Power Tools', type: 'tool', mfg: 'Ironhand Tools', mpn: '2967-22', bin: 'Z1-A03-S2-B03', qty: 2, min: 1, max: 3, unitCost: 399.00, criticality: 'B', vendor: 'Harbor Point Supply', leadDays: 2, lastMoved: daysAgo(3), notes: 'Includes 2x 5.0Ah batteries & charger' },
      { id: 'P-1018', sku: 'TL-THM-CAM', desc: 'Compact Thermal Imaging Camera (-20 to 400°C)', category: 'Gages & Metrology', type: 'tool', mfg: 'Heatview Imaging', mpn: 'E5-PRO', bin: 'Z1-A03-S1-B06', qty: 1, min: 1, max: 1, unitCost: 1495.00, criticality: 'A', vendor: 'Harbor Point Supply', leadDays: 7, lastMoved: daysAgo(11), notes: 'Panel & motor bearing PM inspections', requiresCal: true, calLastDate: daysFromNow(-200), calIntervalDays: 365, calCertNote: 'Sample cert TH-0330', calOut: true },
      { id: 'P-1019', sku: 'BRG-UCF-208', desc: 'UCF208-24 1-1/2" 4-Bolt Flange Mounted Bearing', category: 'Bearings & Belts', type: 'consumable', mfg: 'Northfield Bearing Co.', mpn: 'SF-24', bin: 'Z1-A02-S2-B04', qty: 5, min: 2, max: 6, unitCost: 68.00, criticality: 'B', vendor: 'Lakeshore Industrial Supply', leadDays: 3, lastMoved: daysAgo(142), notes: 'Legacy line #2 spare — review for dead stock' },
      { id: 'P-1020', sku: 'SEL-VTON-42', desc: 'Viton Shaft Seal 42x62x8mm Double Lip', category: 'Pneumatics & Hydraulics', type: 'consumable', mfg: 'Ridgeway Bearings', mpn: 'CR-16535', bin: 'Z2-A02-S2-B06', qty: 12, min: 4, max: 12, unitCost: 22.50, criticality: 'C', vendor: 'Lakeshore Industrial Supply', leadDays: 5, lastMoved: daysAgo(195), notes: 'No draws in 6+ months — verify active machine fit' },
      { id: 'P-1021', sku: 'ENC-1024-PPR', desc: 'Incremental Rotary Encoder 1024 PPR, 10mm Hollow Shaft', category: 'Sensors & Electrical', type: 'consumable', mfg: 'Spinmark Encoders', mpn: 'HS35R10248347', bin: 'Z2-A01-S3-B02', qty: 2, min: 1, max: 2, unitCost: 340.00, criticality: 'A', vendor: 'Lakeshore Industrial Supply', leadDays: 10, lastMoved: daysAgo(130), notes: 'Insurance spare for PRS-02 feed roll' },
      { id: 'P-1022', sku: 'TAP-M8-125', desc: 'M8 x 1.25 Spiral Flute HSS-E Machine Tap TiN', category: 'Cutting Tools', type: 'consumable', mfg: 'Tapwright Tools', mpn: '2953001', bin: 'Z1-A01-S1-B06', qty: 7, min: 8, max: 24, unitCost: 16.80, criticality: 'B', vendor: 'Northbridge Tooling Co.', leadDays: 2, lastMoved: daysAgo(3), notes: 'Blind-hole stainless tapping on CNC-01' }
    ];

    var machines = [
      {
        id: 'M-101', code: 'CNC-01', name: 'Vertical Machining Center #1 (3-Axis Mill)', dept: 'Machining Cell A', criticality: 'A',
        notes: 'High-volume aluminum & 4140 bracket cell. 2-shift operation.',
        bom: [
          { partId: 'P-1001', qtyPerMachine: 4, note: 'Primary roughing end mill — keep 10+ in crib' },
          { partId: 'P-1022', qtyPerMachine: 2, note: 'M8 blind-hole tap for bracket mount holes' },
          { partId: 'P-1010', qtyPerMachine: 1, note: 'Coolant sump top-off & quarterly change' },
          { partId: 'P-1005', qtyPerMachine: 2, note: 'Pallet clamp confirmation proximity sensors' }
        ]
      },
      {
        id: 'M-102', code: 'PRS-02', name: '200-Ton Straight-Side Stamping Press #2', dept: 'Stamping Bay', criticality: 'A',
        notes: 'Progressive die press. Unplanned downtime costs $1,800/hr.',
        bom: [
          { partId: 'P-1004', qtyPerMachine: 2, note: 'Matched flywheel drive V-belts (replace in pairs)' },
          { partId: 'P-1003', qtyPerMachine: 4, note: 'Drive motor & feeder shaft bearings' },
          { partId: 'P-1008', qtyPerMachine: 2, note: 'Hydraulic overload & lube return filter' },
          { partId: 'P-1021', qtyPerMachine: 1, note: 'Servo roll-feed encoder (10-day lead time)' }
        ]
      },
      {
        id: 'M-103', code: 'WLD-01', name: 'Robotic MIG Weld Cell #1', dept: 'Fabrication', criticality: 'A',
        notes: 'Dual-table fixture cell with pneumatic clamps.',
        bom: [
          { partId: 'P-1011', qtyPerMachine: 1, note: '.045" heavy-duty contact tips' },
          { partId: 'P-1007', qtyPerMachine: 4, note: 'Pneumatic fixture clamp solenoid valves' },
          { partId: 'P-1005', qtyPerMachine: 4, note: 'Part-present & clamp-closed sensors' }
        ]
      },
      {
        id: 'M-104', code: 'CNV-04', name: 'Final Inspection & Pack Outfeed Conveyor', dept: 'Shipping / Pack', criticality: 'B',
        notes: '24ft belt conveyor feeding pack-out station.',
        bom: [
          { partId: 'P-1003', qtyPerMachine: 2, note: 'Head & tail pulley bearings' },
          { partId: 'P-1006', qtyPerMachine: 1, note: 'VFD branch protection fuses' }
        ]
      }
    ];

    var checkouts = [
      { id: 'CO-501', partId: 'P-1016', sku: 'TL-DMM-87V', desc: 'Industrial True-RMS Digital Multimeter', qty: 1, employee: 'D. Kowalski (#118)', target: 'PRS-02 / WO-4812', outAt: daysAgo(4), dueBack: daysFromNow(-2), returnedAt: null, condition: '', notes: 'Checking press clutch solenoid coil' },
      { id: 'CO-502', partId: 'P-1013', sku: 'TL-TRQ-250', desc: '1/2" Drive Click Torque Wrench (50–250 ft-lb)', qty: 1, employee: 'M. Alvarez (#104)', target: 'PRS-02 / Die Change', outAt: daysAgo(2), dueBack: daysFromNow(-1), returnedAt: null, condition: '', notes: 'Die clamp bolts — return after setup' },
      { id: 'CO-503', partId: 'P-1014', sku: 'TL-MIC-0102', desc: '1"–2" Digital Outside Micrometer (.00005" res)', qty: 1, employee: 'R. Patel (#129)', target: 'CNC-01 / First Piece', outAt: daysAgo(1), dueBack: daysFromNow(1), returnedAt: null, condition: '', notes: 'Job #88412 first-article check' },
      { id: 'CO-504', partId: 'P-1015', sku: 'TL-CAL-08D', desc: '8" Coolant-Proof Digital Caliper IP67', qty: 1, employee: 'J. Miller (#112)', target: 'CNC-01 / Shift 1', outAt: daysAgo(1), dueBack: daysFromNow(0), returnedAt: daysAgo(0), condition: 'Good', notes: 'Returned clean at shift end' }
    ];

    var transactions = [
      { id: 'TX-901', at: daysAgo(1), type: 'ISSUE', partId: 'P-1001', sku: 'EM-500-4F-CRB', qtyDelta: -4, actor: 'R. Patel (#129)', target: 'CNC-01 / Job 88412', unitCost: 42.50, note: 'Tool change — roughing pocket' },
      { id: 'TX-902', at: daysAgo(2), type: 'ISSUE', partId: 'P-1002', sku: 'INS-CNMG-432', qtyDelta: -2, actor: 'T. Brooks (#107)', target: 'CNC-01 / Job 88390', unitCost: 118.00, note: '4140 bar stock run' },
      { id: 'TX-903', at: daysAgo(2), type: 'ISSUE', partId: 'P-1005', sku: 'SNS-PRX-M12N', qtyDelta: -2, actor: 'D. Kowalski (#118)', target: 'WLD-01 / WO-4809', unitCost: 64.00, note: 'Replaced damaged clamp sensor' },
      { id: 'TX-904', at: daysAgo(3), type: 'ISSUE', partId: 'P-1003', sku: 'BRG-6205-2RS', qtyDelta: -2, actor: 'D. Kowalski (#118)', target: 'CNV-04 / WO-4805', unitCost: 18.75, note: 'Noisy tail pulley bearing' },
      { id: 'TX-905', at: daysAgo(4), type: 'ISSUE', partId: 'P-1004', sku: 'BLT-B68-VBLT', qtyDelta: -2, actor: 'M. Alvarez (#104)', target: 'PRS-02 / WO-4801', unitCost: 24.40, note: 'Used last 2 belts — reorder urgently' },
      { id: 'TX-906', at: daysAgo(4), type: 'CHECK_OUT', partId: 'P-1016', sku: 'TL-DMM-87V', qtyDelta: -1, actor: 'D. Kowalski (#118)', target: 'PRS-02 / WO-4812', unitCost: 485.00, note: 'Press electrical troubleshooting' },
      { id: 'TX-907', at: daysAgo(5), type: 'ISSUE', partId: 'P-1007', sku: 'VLV-52-24VDC', qtyDelta: -1, actor: 'S. Novak (#121)', target: 'WLD-01 / WO-4798', unitCost: 89.50, note: 'Sticking clamp solenoid' },
      { id: 'TX-908', at: daysAgo(6), type: 'RECEIVE', partId: 'P-1011', sku: 'WLD-TIP-045', qtyDelta: 10, actor: 'Crib Attendant', target: 'PO-2026-412', unitCost: 31.00, note: 'Pinecrest Gas & Welding weekly delivery' },
      { id: 'TX-909', at: daysAgo(7), type: 'ISSUE', partId: 'P-1001', sku: 'EM-500-4F-CRB', qtyDelta: -3, actor: 'R. Patel (#129)', target: 'CNC-01 / Job 88344', unitCost: 42.50, note: 'Batch setup' },
      { id: 'TX-910', at: daysAgo(8), type: 'RECEIVE', partId: 'P-1009', sku: 'FST-SHCS-M10', qtyDelta: 10, actor: 'Crib Attendant', target: 'PO-2026-408', unitCost: 19.60, note: 'Red Oak Fastener Supply bin restock' },
      { id: 'TX-911', at: daysAgo(9), type: 'CYCLE_ADJUST', partId: 'P-1022', sku: 'TAP-M8-125', qtyDelta: -1, actor: 'Crib Lead', target: 'Cycle Count Z1', unitCost: 16.80, note: 'Physical count 7 vs system 8' },
      { id: 'TX-912', at: daysAgo(1), type: 'CHECK_IN', partId: 'P-1015', sku: 'TL-CAL-08D', qtyDelta: 1, actor: 'J. Miller (#112)', target: 'CNC-01 / Shift 1', unitCost: 215.00, note: 'Returned in good condition' }
    ];

    return {
      settings: {
        shopName: 'Great Lakes Precision Machining — Plant 1',
        deadStockDays: 90,
        lastBackupAt: null,
        onboardingDismissed: false
      },
      parts: parts,
      machines: machines,
      checkouts: checkouts,
      transactions: transactions
    };
  };
})();
