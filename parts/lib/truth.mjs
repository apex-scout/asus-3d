// From the joined scan (scanner size) to the true car, in metres.
// Tape measure: wheel centres 2491 and 2493 mm apart. The joined scan says 2517 on average. Heights and widths of the scan
// already agree with the tape (arch lips within 3 mm), so only the length is corrected.
// Round things (wheels, arch openings, lamps) must stay round: move their centre with toTrue, keep their own shape.
export const WHEELBASE = 2.492, SCAN_WHEELBASE = 2.517;
export const LENGTH = WHEELBASE / SCAN_WHEELBASE;
export const toTrue = ([x, y, z]) => [x, y, z * LENGTH];
export const toScan = ([x, y, z]) => [x, y, z / LENGTH];
// Wheel centres. Heights: arch lip above ground by tape (ARCH_LIP) minus arch lip above wheel centre in the scan: front 614.5 - 314 (left 314.0,
// right 314.6), rear 625 - 322 (left 326.1, right 318.5). Good to about 5 mm: in the photos of 24 December,
// after the car was on the jack, the front lip is 320 to 323 above the centre. The rough tape on the wheel centre itself said 305 and 315.
// Half track from the scan (wheel mid plane).
export const HUBS = { fl: [0.748, 0.3005, 1.246], fr: [-0.748, 0.3005, 1.246], rl: [0.742, 0.303, -1.246], rr: [-0.742, 0.303, -1.246] };
export const CAMBER = { front: -3.1, rear: -2.2 }; // degrees, from the setup sheet, toe 0
// Ground to arch lip through the wheel centre, by tape, left and right averaged. The rear sits higher on purpose.
export const ARCH_LIP = { front: 0.6145, rear: 0.625 };
export const ROOF_TOP = 1.384, WING_WIDTH = 0.94, PLATE = [0.52, 0.11], RIM_OUTSIDE = 0.472;
