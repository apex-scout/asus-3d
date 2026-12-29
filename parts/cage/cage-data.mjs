// Where the cage tubes run, millimetres, Y up, nose +Z, left side (x >= 0). The right side is the mirror image.
//
// Not drawn by eye: fitted from 12 photos at once . Every camera was solved
// against known marks on the scanned body, and every joint was picked in several photos. The solved lenses came out at
// 26.2, 26.4, 26.5, 28.0 and 23.9 mm where the files say 26, 26, 26, 28 and 24. Joints agree between photos to 3 to 15 mm.
export const NODES = {
  hoopTop: [455, 1310, -635], // where the top bar and the leg would meet without the bend
  hoopKink: [583, 943, -610], // the leg turns here, and the harness bar meets it
  hoopLow: [606, 523, -589], // lower end of the front cross
  hoopFoot: [612, 470, -586],
  frontCross: [0, 956, -612], // middle of the front cross, on the harness bar
  bend: [433, 1284, -635], // middle of the hoop bend: back stay and both crosses all start here
  rearBar: [483, 875, -874],
  rearCross: [0, 988, -804],
  rearBarCross: [158, 875, -874], // the rear cross runs through the rear bar
  rearLow: [515, 622, -1015], // lower end of the rear cross, on the back stay
  stayFoot: [527, 560, -1060],
};
/** Tube radii from the photos: bars 37.3 to 39.9 mm across, sleeves 44.4, so 40 and 45. The hoop is 1.1 times a bar: 45. */
export const R = { hoop: 22.5, bar: 20, sleeve: 22.5 };
export const BEND = { top: 165, kink: 160 };
/** Bolted sleeves, distances along the tube from the hoop bend. face: bolts seen from the front and rear, side: across them. */
export const SLEEVES = { cross: { end: 295, face: [155, 268], side: [201, 238] }, stay: { end: 198, face: [65, 174], side: [121, 158] } };
/** Folded gussets in the front cross. y: outer edge, hole: centre height, thick: over both faces, roll: radius of the folded edge,
 *  relief: round cut-out at the joint. Read from 3367, 3368 and 3376: cut-out 60 mm across, faces nearly level with the tubes. */
export const GUSSET = { up: { y: 1058, hole: 1024 }, down: { y: 878, hole: 910 }, holeRadius: 12, dish: 17.5, thick: 32, roll: 14, relief: 30 };
