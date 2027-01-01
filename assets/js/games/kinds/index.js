/** Each game's drawing, by its kind: { player(view, act), host(view, act), screen(view) } → { key, nodes }. */
const KINDS = { quiz: () => import('./quiz.js'), trial: () => import('./trial.js') };
export const drawing = async kind => (KINDS[kind] ? (await KINDS[kind]()).default : null);
