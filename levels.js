(function (global) {
  "use strict";

  const LEVELS = {
    1: {
      id: 1,
      name: "Level 1: Guided Beat",
      subtitle: "Learn to shoot targets in time with the beat",
      bpm: 100,
      timeLimit: 48,
      arrowCap: null, // Infinite arrows on guided starter stage
      perfectMs: 95,
      goodMs: 175,
      guided: true,
      waves: [
        {
          title: "Phase 1 • Feel the Pulse",
          tip: "Click or press SPACE right when the pulse ring hits the crosshair!",
          gates: [],
          switches: [],
          targets: [
            { id: "l1w1-1", x: 640, y: 210, r: 28, move: null, shieldedBy: null },
            { id: "l1w1-2", x: 790, y: 315, r: 28, move: null, shieldedBy: null },
            { id: "l1w1-3", x: 650, y: 425, r: 28, move: null, shieldedBy: null }
          ]
        },
        {
          title: "Phase 2 • Rapid Beat Chain",
          tip: "Shoot consecutive targets on every beat to build your Combo Multiplier!",
          gates: [],
          switches: [],
          targets: [
            { id: "l1w2-1", x: 600, y: 165, r: 26, move: { axis: "y", amp: 22, speed: 2.1, phase: 0 }, shieldedBy: null },
            { id: "l1w2-2", x: 760, y: 245, r: 26, move: { axis: "y", amp: 24, speed: 2.1, phase: 1.5 }, shieldedBy: null },
            { id: "l1w2-3", x: 890, y: 335, r: 26, move: { axis: "y", amp: 24, speed: 2.1, phase: 3.1 }, shieldedBy: null },
            { id: "l1w2-4", x: 720, y: 435, r: 26, move: { axis: "y", amp: 22, speed: 2.1, phase: 4.5 }, shieldedBy: null }
          ]
        },
        {
          title: "Phase 3 • Moving Targets",
          tip: "Targets glide along tracks — keep your rhythm locked as you aim!",
          gates: [],
          switches: [],
          targets: [
            { id: "l1w3-1", x: 560, y: 220, r: 25, move: { axis: "y", amp: 75, speed: 1.9, phase: 0 }, shieldedBy: null },
            { id: "l1w3-2", x: 710, y: 320, r: 25, move: { axis: "y", amp: 95, speed: 2.2, phase: 1.2 }, shieldedBy: null },
            { id: "l1w3-3", x: 855, y: 205, r: 25, move: { axis: "x", amp: 65, speed: 2.0, phase: 0.4 }, shieldedBy: null },
            { id: "l1w3-4", x: 865, y: 425, r: 25, move: { axis: "x", amp: 70, speed: 2.3, phase: 2.4 }, shieldedBy: null },
            { id: "l1w3-5", x: 955, y: 310, r: 24, move: { axis: "y", amp: 105, speed: 2.4, phase: 3.5 }, shieldedBy: null }
          ]
        }
      ]
    },

    2: {
      id: 2,
      name: "Level 2: Switches & Quiver Cap",
      subtitle: "Trigger environmental switches on-beat with a strict 20-arrow cap",
      bpm: 116,
      timeLimit: 55,
      arrowCap: 20,
      perfectMs: 85,
      goodMs: 160,
      guided: false,
      waves: [
        {
          title: "Wave 1 • Gate Switch (Strict Quiver: 20 Arrows)",
          tip: "Shoot the RUBY SWITCH on-beat to slide open the Ruby Gate!",
          gates: [
            { id: "gate-ruby-1", x: 665, y: 105, w: 24, h: 270, color: "#ff4d7d", label: "RUBY GATE", open: false }
          ],
          switches: [
            { id: "sw-ruby-1", x: 485, y: 465, r: 24, color: "#ff4d7d", kind: "gate", targetId: "gate-ruby-1", label: "GATE SWITCH", active: false }
          ],
          targets: [
            { id: "l2w1-1", x: 805, y: 165, r: 25, move: { axis: "y", amp: 20, speed: 2.0, phase: 0 }, shieldedBy: null },
            { id: "l2w1-2", x: 925, y: 245, r: 25, move: { axis: "y", amp: 24, speed: 2.0, phase: 1.6 }, shieldedBy: null },
            { id: "l2w1-3", x: 815, y: 330, r: 25, move: { axis: "y", amp: 20, speed: 2.0, phase: 3.1 }, shieldedBy: null }
          ]
        },
        {
          title: "Wave 2 • Shield Matrix",
          tip: "Shoot the CYAN SWITCH on-beat to shatter the targets' hex shields!",
          gates: [],
          switches: [
            { id: "sw-cyan-2", x: 465, y: 155, r: 24, color: "#38e8ff", kind: "shield", targetId: "shield-grp-2", label: "SHIELD SWITCH", active: false }
          ],
          targets: [
            { id: "l2w2-1", x: 735, y: 235, r: 25, move: { axis: "y", amp: 45, speed: 2.2, phase: 0.3 }, shieldedBy: "shield-grp-2" },
            { id: "l2w2-2", x: 890, y: 170, r: 25, move: { axis: "x", amp: 45, speed: 2.1, phase: 1.8 }, shieldedBy: "shield-grp-2" },
            { id: "l2w2-3", x: 885, y: 400, r: 25, move: { axis: "y", amp: 60, speed: 2.3, phase: 3.4 }, shieldedBy: "shield-grp-2" }
          ]
        },
        {
          title: "Wave 3 • Vault Gauntlet",
          tip: "Use both switches wisely — watch your remaining arrows!",
          gates: [
            { id: "gate-ruby-3", x: 640, y: 95, w: 24, h: 235, color: "#ff4d7d", label: "VAULT GATE", open: false }
          ],
          switches: [
            { id: "sw-ruby-3", x: 460, y: 480, r: 23, color: "#ff4d7d", kind: "gate", targetId: "gate-ruby-3", label: "GATE SWITCH", active: false },
            { id: "sw-cyan-3", x: 460, y: 145, r: 23, color: "#38e8ff", kind: "shield", targetId: "shield-grp-3", label: "SHIELD SWITCH", active: false }
          ],
          targets: [
            { id: "l2w3-1", x: 800, y: 165, r: 24, move: { axis: "x", amp: 42, speed: 2.1, phase: 0 }, shieldedBy: "shield-grp-3" },
            { id: "l2w3-2", x: 935, y: 245, r: 24, move: { axis: "y", amp: 45, speed: 2.3, phase: 1.4 }, shieldedBy: null },
            { id: "l2w3-3", x: 790, y: 420, r: 24, move: { axis: "x", amp: 55, speed: 2.4, phase: 2.5 }, shieldedBy: "shield-grp-3" },
            { id: "l2w3-4", x: 945, y: 435, r: 24, move: { axis: "y", amp: 55, speed: 2.5, phase: 0.8 }, shieldedBy: null }
          ]
        }
      ]
    },

    3: {
      id: 3,
      name: "Level 3: Tempo Finale",
      subtitle: "Master dual-gate switches, strict 25-arrow cap, and the 3-HP Rhythm Core",
      bpm: 128,
      timeLimit: 58,
      arrowCap: 25,
      perfectMs: 75,
      goodMs: 145,
      guided: false,
      waves: [
        {
          title: "Wave 1 • Crossfire Locks",
          tip: "128 BPM! Unlock the Ruby Gate and shatter shields on-beat!",
          gates: [
            { id: "gate-ruby-l3w1", x: 625, y: 95, w: 24, h: 230, color: "#ff4d7d", label: "RUBY GATE", open: false }
          ],
          switches: [
            { id: "sw-ruby-l3w1", x: 430, y: 470, r: 23, color: "#ff4d7d", kind: "gate", targetId: "gate-ruby-l3w1", label: "GATE SWITCH", active: false },
            { id: "sw-cyan-l3w1", x: 430, y: 145, r: 23, color: "#38e8ff", kind: "shield", targetId: "shield-grp-l3w1", label: "SHIELD SWITCH", active: false }
          ],
          targets: [
            { id: "l3w1-1", x: 795, y: 165, r: 23, move: { axis: "x", amp: 38, speed: 2.3, phase: 0 }, shieldedBy: "shield-grp-l3w1" },
            { id: "l3w1-2", x: 935, y: 255, r: 23, move: { axis: "y", amp: 38, speed: 2.4, phase: 1.5 }, shieldedBy: null },
            { id: "l3w1-3", x: 795, y: 425, r: 23, move: { axis: "x", amp: 45, speed: 2.4, phase: 2.2 }, shieldedBy: "shield-grp-l3w1" },
            { id: "l3w1-4", x: 945, y: 445, r: 23, move: { axis: "y", amp: 48, speed: 2.5, phase: 0.7 }, shieldedBy: null }
          ]
        },
        {
          title: "Wave 2 • Double Gate Vault",
          tip: "Two sealed chambers! Open both Ruby & Emerald gates on-beat!",
          gates: [
            { id: "gate-ruby-l3w2", x: 610, y: 95, w: 24, h: 195, color: "#ff4d7d", label: "RUBY GATE", open: false },
            { id: "gate-emerald-l3w2", x: 685, y: 315, w: 24, h: 205, color: "#69f0ae", label: "EMERALD GATE", open: false }
          ],
          switches: [
            { id: "sw-ruby-l3w2", x: 435, y: 430, r: 23, color: "#ff4d7d", kind: "gate", targetId: "gate-ruby-l3w2", label: "RUBY SWITCH", active: false },
            { id: "sw-emerald-l3w2", x: 435, y: 185, r: 23, color: "#69f0ae", kind: "gate", targetId: "gate-emerald-l3w2", label: "EMERALD SWITCH", active: false }
          ],
          targets: [
            { id: "l3w2-1", x: 770, y: 155, r: 22, move: { axis: "x", amp: 35, speed: 2.4, phase: 0.2 }, shieldedBy: null },
            { id: "l3w2-2", x: 910, y: 220, r: 22, move: { axis: "y", amp: 30, speed: 2.5, phase: 1.7 }, shieldedBy: null },
            { id: "l3w2-3", x: 830, y: 380, r: 22, move: { axis: "y", amp: 35, speed: 2.5, phase: 0.9 }, shieldedBy: null },
            { id: "l3w2-4", x: 955, y: 460, r: 22, move: { axis: "x", amp: 35, speed: 2.6, phase: 2.8 }, shieldedBy: null }
          ]
        },
        {
          title: "Wave 3 • Rhythm Core Finale",
          tip: "Drop the Core's Cyan Shield, then strike the 3-HP Rhythm Core 3 times on-beat!",
          gates: [],
          switches: [
            { id: "sw-cyan-l3w3", x: 455, y: 315, r: 24, color: "#38e8ff", kind: "shield", targetId: "shield-grp-l3w3", label: "CORE SHIELD", active: false }
          ],
          targets: [
            { id: "l3w3-1", x: 745, y: 175, r: 22, move: { axis: "x", amp: 45, speed: 2.3, phase: 0.4 }, shieldedBy: null },
            { id: "l3w3-2", x: 745, y: 455, r: 22, move: { axis: "x", amp: 45, speed: 2.3, phase: 2.6 }, shieldedBy: null },
            { id: "l3w3-boss", x: 895, y: 315, r: 38, hp: 3, maxHp: 3, isBoss: true, move: { axis: "y", amp: 95, speed: 2.35, phase: 0 }, shieldedBy: "shield-grp-l3w3" }
          ]
        }
      ]
    }
  };

  global.RHYTHM_LEVELS = LEVELS;
})(window);

