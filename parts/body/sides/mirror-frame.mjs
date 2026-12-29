// The ball the mirror shell is measured from: middle of the housing, looking forward and a little out.
export const SHELL = { centre: [858, 938, 335], out: [0.2, 0, 1], scale: [1.2, 0.9, 1.35], radius: 80 };
/**
 * Where the finished heads really stand. The close-up scan of the left mirror slid along the door by about 28 mm. The other scans of both sides
 * agree on the move within 4 mm, and on a head about 4 percent larger. The right head is turned 9.5 degrees further out than the left one: two
 * scans say 9.3 and 9.7, their distance to the shell halves with it, and a photo shows the rim edge-on. So the two sides are not mirror images.
 */
const SIZE = 1.04, NECK = [800, 900, 440], POSE = { left: { move: [2, -13, 28], turn: 0 }, right: { move: [12.5, -11.8, 31.6], turn: 0.166 } };
export function standing(side) {
  const { move, turn } = POSE[side], c = Math.cos(turn), s = Math.sin(turn), dir = ([x, y, z]) => [x * c + z * s, y, z * c - x * s];
  return { dir, place: (p) => dir(p.map((v, i) => SHELL.centre[i] + (v - SHELL.centre[i]) * SIZE - NECK[i])).map((v, i) => v + NECK[i] + move[i]) };
}
