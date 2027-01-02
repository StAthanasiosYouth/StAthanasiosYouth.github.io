/**
 * The looks a game can wear on the wall, by their ids. How each one looks and what it is called is the page's business
 * (assets/js/games/looks.js, the same ids: worker/test/games-looks.test.mjs holds the two lists together).
 * A game keeps its usual two in its content: `look`, what is behind, and `frame`, whose plaques its question and choices
 * stand in (none = the look's own); who runs it may choose others for the session.
 */
export const LOOKS = ['manara', 'family', 'church', 'desert', 'ark', 'christmas', 'easter', 'nile', 'sea', 'space', 'stadium', 'eden'];
export const isLook = id => LOOKS.includes(id);
export const lookOf = (...ids) => ids.find(isLook) || LOOKS[0];
export const FRAMES = ['enamel', 'glass', 'neon', 'gem', 'balloon', 'papyrus', 'ribbon', 'wood', 'stone', 'stained', 'mosaic', 'ice', 'metal', 'race', 'leaf', 'pearl', 'bricks', 'bulbs', 'marble', 'chalk', 'leather', 'pixel'];
export const isFrame = id => FRAMES.includes(id);
export const looksOf = (...from) => { const frame = from.map(x => x.frame).find(isFrame); return { look: lookOf(...from.map(x => x.look)), ...(frame ? { frame } : {}) }; };
