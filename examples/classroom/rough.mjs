// The things no model gave us: Japanese classroom furniture and fittings.
// Coordinates inside each thing: x right, z towards you, y = height of a part's LOWER edge. Directions are the room's.
const WOOD = '#b9874f';
const WOOD_DARK = '#8a6a45';
const STEEL = { metalness: 0.7, roughness: 0.35 };
const STEEL_C = '#a3a7a9';
const CHAIR = '#c19a67';

const chair = (k, backSign) => {
  // Japanese classroom chair (gakkyu chair): plywood seat and back on splayed grey tube legs; backSign +1: backrest at +z, -1: mirrored
  const bz = 0.145 * backSign, wood = { roughness: 0.55 };
  k.soft(0.36, 0.026, 0.32, CHAIR, 0, 0.4, 0, { round: 0.014, puff: 0.16 });            // plywood seat
  k.box(0.34, 0.17, 0.016, CHAIR, 0, 0.52, bz, wood);                                   // back slat
  for (const sx of [-1, 1]) {
    k.bar([sx * 0.165, 0, -0.155], [sx * 0.145, 0.4, -0.125], 0.011, STEEL_C, STEEL);   // front legs, splayed
    k.bar([sx * 0.165, 0, 0.155], [sx * 0.145, 0.4, 0.135], 0.011, STEEL_C, STEEL);     // back legs
    k.bar([sx * 0.145, 0.38, 0.135 * backSign], [sx * 0.145, 0.68, bz], 0.011, STEEL_C, STEEL); // uprights holding the back
  }
  for (const sx of [-1, 1]) k.bar([sx * 0.155, 0.13, -0.14], [sx * 0.155, 0.13, 0.14], 0.009, STEEL_C, STEEL); // side rails
  k.bar([-0.15, 0.115, -0.135], [0.15, 0.115, -0.135], 0.009, STEEL_C, STEEL);          // front lower rail
  k.bar([-0.15, 0.3, 0.135 * backSign], [0.15, 0.3, 0.135 * backSign], 0.009, STEEL_C, STEEL); // back rail
};

export default {
  'student chair': (k) => chair(k, 1),

  'teacher chair': (k) => chair(k, -1),

  'blackboard': (k, [w, h]) => {
    const frame = '#c7cbcd';
    k.box(w - 0.07, h - 0.07, 0.02, '#2f5d46', 0, 0.035, 0, { roughness: 0.4 });     // green face
    k.box(w, 0.035, 0.045, frame, 0, h - 0.035, 0, STEEL);                            // aluminium frame
    k.box(w, 0.035, 0.045, frame, 0, 0, 0, STEEL);
    for (const s of [-1, 1]) k.box(0.035, h, 0.045, frame, s * (w / 2 - 0.018), 0, 0, STEEL);
    k.box(w * 0.92, 0.025, 0.09, frame, 0, 0.04, 0.055, STEEL);                       // chalk rail
    for (const [x, c] of [[-0.45, '#f4f2ea'], [-0.32, '#f2e2c8'], [-0.2, '#d8ecec']])
      k.box(0.065, 0.016, 0.016, c, x, 0.065, 0.055, { roughness: 0.8 });             // chalk
    k.box(0.12, 0.012, 0.05, '#d9d2b8', 0.25, 0.065, 0.055, { roughness: 0.95 });     // eraser, felt below
    k.box(0.13, 0.022, 0.055, '#39434b', 0.25, 0.077, 0.055, { roughness: 0.6 });
  },

  'bulletin board': (k, [w, h]) => {
    k.box(w, h, 0.02, '#8f6f45', 0, 0, 0, { roughness: 0.7 });                        // frame
    k.box(w - 0.07, h - 0.07, 0.012, '#5d8a5a', 0, 0.035, 0.016, { roughness: 0.95 }); // green felt
    const papers = [
      [-0.62, 0.24, 0.21, 0.3, '#f4f2e9'], [-0.34, 0.62, 0.16, 0.22, '#eef0ec'],
      [-0.05, 0.28, 0.24, 0.32, '#f7f5ee'], [0.3, 0.7, 0.14, 0.19, '#e8ebef'],
      [0.55, 0.3, 0.2, 0.27, '#f2ead6'], [-0.66, 0.72, 0.12, 0.16, '#e5d9c8'],
      [0.6, 0.68, 0.18, 0.22, '#f0e4e6'],
    ];
    for (const [x, y, pw, ph, c] of papers) k.box(pw * Math.min(1, w / 2), ph, 0.004, c, x * (w / 2), y, 0.025, { roughness: 0.9 }); // pinned notices
  },

  'desk hook': (k) => {
    // slim metal hook bracket that reaches a desk side at x = -0.17: bag hangs from the cross bar
    k.box(0.03, 0.36, 0.05, '#8b8f92', 0, 0, 0, { metalness: 0.5, roughness: 0.4 });   // post
    k.box(0.36, 0.028, 0.03, '#8b8f92', -0.02, 0.345, 0, { metalness: 0.5, roughness: 0.4 }); // cross bar
    for (const s of [-1, 1]) k.box(0.02, 0.05, 0.03, '#6f7376', -0.02 + s * 0.18, 0.325, 0, { metalness: 0.5, roughness: 0.4 }); // end knobs
    k.box(0.14, 0.012, 0.12, '#767a7d', 0, 0.006, 0, { metalness: 0.4, roughness: 0.5 });    // foot plate
  },

  'transom band': (k, [, , len]) => {
    // frosted clerestory band high on the window wall: light wood frame, five frosted panes
    k.box(0.05, 0.05, len, '#a9885d', 0, 0, 0, { roughness: 0.6 });                   // bottom rail
    k.box(0.05, 0.05, len, '#a9885d', 0, 0.3, 0, { roughness: 0.6 });                 // top rail
    for (const z of [-3.3, -1.65, 0, 1.65, 3.3]) {
      k.box(0.03, 0.24, 0.045, '#a9885d', 0, 0.05, z - 0.675, { roughness: 0.6 });    // mullions
      k.box(0.03, 0.24, 0.045, '#a9885d', 0, 0.05, z + 0.675, { roughness: 0.6 });
      k.box(0.016, 0.24, 1.3, '#dfe8e6', 0, 0.05, z, { roughness: 0.25, opacity: 0.4, transparent: true });
    }
  },

  'fluorescent light': (k, [, , len]) => {
    // twin-tube fitting hung below the ceiling; local y = 0 is its lowest point
    k.box(0.18, 0.05, len - 0.04, '#dfe1e2', 0, 0.09, 0, { metalness: 0.35, roughness: 0.45 }); // housing
    const glow = { emissive: '#e9f5ff', emissiveIntensity: 1.6, roughness: 0.3 };
    for (const sx of [-1, 1]) k.bar([sx * 0.05, 0.055, -(len / 2 - 0.06)], [sx * 0.05, 0.055, len / 2 - 0.06], 0.023, '#eef6f7', glow);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      k.tube([[sx * 0.07, 0.14, sz * (len / 2 - 0.2)], [sx * 0.07, 0.49, sz * (len / 2 - 0.2)]], 0.0035, '#8f9395', { metalness: 0.6, roughness: 0.4 });
  },

  'teacher desk': (k, [w, h, d]) => {
    k.box(w, 0.04, d, WOOD, 0, h - 0.04, 0, { roughness: 0.35 });                     // top
    k.box(w - 0.1, 0.52, 0.025, WOOD_DARK, 0, 0.14, d / 2 - 0.05, { roughness: 0.6 }); // modesty panel
    k.box(0.04, 0.66, d - 0.06, WOOD_DARK, -w / 2 + 0.06, 0.04, 0, { roughness: 0.6 }); // left side
    k.box(0.44, 0.68, d - 0.08, WOOD_DARK, w / 2 - 0.26, 0.02, 0, { roughness: 0.6 });  // drawer stack
    for (const y of [0.09, 0.3, 0.51]) {
      k.box(0.4, 0.19, 0.018, '#9c7b4e', w / 2 - 0.26, y, d / 2 - 0.045, { roughness: 0.5 });
      k.bar([w / 2 - 0.36, y + 0.13, d / 2 - 0.062], [w / 2 - 0.16, y + 0.13, d / 2 - 0.062], 0.006, STEEL_C, STEEL);
    }
  },

  'waste bin': (k, [w, h, d]) => {
    const c = '#7d8286', o = { roughness: 0.55 };
    k.box(w, 0.015, d, c, 0, 0, 0, o);
    for (const s of [-1, 1]) { k.box(0.015, h, d - 0.03, c, s * (w / 2 - 0.008), 0, 0, o); k.box(w, h, 0.015, c, 0, 0, s * (d / 2 - 0.008), o); }
    k.box(w + 0.02, 0.025, d + 0.02, '#6b7074', 0, h - 0.025, 0, o);                  // rim
    k.box(0.1, 0.05, 0.08, '#f1efe8', -0.04, 0.015, 0.02, { roughness: 0.9 });        // paper inside
    k.box(0.07, 0.04, 0.06, '#e8e6de', 0.07, 0.015, -0.05, { roughness: 0.9 });
  },

  'notice board': (k, [, h, d]) => {
    // small corridor notice board facing -x (its front looks into the room from the right wall)
    k.box(0.05, h, d, '#8f6f45', 0, 0, 0, { roughness: 0.7 });
    k.box(0.012, h - 0.07, d - 0.07, '#5d8a5a', -0.03, 0.035, 0, { roughness: 0.95 });
    const papers = [
      [0.2, -0.26, 0.26, 0.2, '#f4f2e9'], [0.55, 0.02, 0.2, 0.3, '#eef0ec'],
      [0.3, 0.26, 0.3, 0.22, '#f7f5ee'], [-0.15, -0.2, 0.18, 0.26, '#e8ebef'],
      [-0.28, 0.16, 0.24, 0.18, '#f2ead6'], [0.05, 0.24, 0.14, 0.2, '#f0e4e6'],
    ];
    for (const [z, xoff, ph, pw, c] of papers) k.box(0.004, ph, pw, c, -0.0375, z, xoff, { roughness: 0.9 });
  },

  'slippers': (k) => {
    // one pair of school slippers, toes towards -x
    for (const s of [-1, 1]) {
      k.soft(0.1, 0.028, 0.26, '#efece4', 0, 0, s * 0.075, { round: 0.014, puff: 0.12 });
      k.soft(0.035, 0.03, 0.2, '#33475c', 0.028, 0.024, s * 0.075, { round: 0.012, puff: 0.2 });
    }
  },

  'globe': (k) => {
    k.cyl(0.13, 0.04, WOOD_DARK, 0, 0, 0, { roughness: 0.5 }, 0.11);                  // wooden base
    k.tube([[0, 0.04, 0], [0, 0.1, 0], [0, 0.16, 0]], 0.012, '#9c8a5f', { metalness: 0.4, roughness: 0.45 });
    k.ball(0.145, '#4e7f96', 0, 0.31, 0, { roughness: 0.4 });                         // earth
    k.tube([[0, 0.17, 0.02], [0.03, 0.31, 0.16], [0, 0.45, 0.02]], 0.008, '#9c8a5f', { metalness: 0.4, roughness: 0.45 }); // cradle
  },
};
