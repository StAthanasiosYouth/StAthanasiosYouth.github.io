/**
 * Each game's drawing, by its kind:
 *   player(view, act, world) → { key, nodes }            a phone
 *   screen(view, world) → { key, nodes, light? }         the projector
 *   host(view, act) → { key, main: { label, go } | null, more: [buttons], steps: { at, of, done? }, side: { seat: { place, score, gain, done, tag } }, notes: [nodes] }
 * The console is the same for every game (host.js): a live copy of the projector, and beside it what only the host may
 * see. wall: false = a game without a projector (Mafioso, the different question): no copy and no talk of screens, the
 * notes take the big side, and side[seat].tag says beside each name what that one secretly is. A game gives its one next step,
 * (main.sure = it ends the game, so no key presses it; an extra button may take the space bar from it with keyed()), its extra buttons and its notes; never a second drawing of the question.
 */
const KINDS = { quiz: () => import('./quiz.js'), trial: () => import('./trial.js') };
export const drawing = async kind => (KINDS[kind] ? (await KINDS[kind]()).default : null);
