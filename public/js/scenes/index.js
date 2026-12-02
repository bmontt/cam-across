// ── scenes ── which scene shows for which palette ────────────────────────────────
// One module per palette id (PALETTE_IDS in ../palette.js), named after it. A scene module
// default-exports an object with `id` and `paint` (the Scene typedef in ../ambient.js). The engine
// asks for the scene of the palette on the page.
import field from './field.js';
import newYearsDay from './new-years-day.js';
import mlkDay from './mlk-day.js';
import valentinesDay from './valentines-day.js';
import presidentsDay from './presidents-day.js';
import stPatricksDay from './st-patricks-day.js';
import easter from './easter.js';
import memorialDay from './memorial-day.js';
import juneteenth from './juneteenth.js';
import independenceDay from './independence-day.js';
import laborDay from './labor-day.js';
import columbusDay from './columbus-day.js';
import halloween from './halloween.js';
import veteransDay from './veterans-day.js';
import thanksgiving from './thanksgiving.js';
import christmasEve from './christmas-eve.js';
import christmas from './christmas.js';
import newYearsEve from './new-years-eve.js';
import moodHome from './mood-home.js';
import moodPuzzles from './mood-puzzles.js';
import moodMathcs from './mood-mathcs.js';
import moodMusic from './mood-music.js';
import moodScience from './mood-science.js';
import moodWorld from './mood-world.js';
import moodFood from './mood-food.js';
import moodFilm from './mood-film.js';
import moodSport from './mood-sport.js';
import moodTravel from './mood-travel.js';
import dayHarbor from './day-harbor.js';
import dayMoss from './day-moss.js';
import dayClay from './day-clay.js';
import dayPlum from './day-plum.js';
import dayIndigo from './day-indigo.js';
import dayOchre from './day-ochre.js';
import daySage from './day-sage.js';
import dayRose from './day-rose.js';
import dayCopper from './day-copper.js';
import dayLavender from './day-lavender.js';
import dayPine from './day-pine.js';

/** Scenes by palette id. */
const SCENES = {
  'new-years-day': newYearsDay,
  'mlk-day': mlkDay,
  'valentines-day': valentinesDay,
  'presidents-day': presidentsDay,
  'st-patricks-day': stPatricksDay,
  'easter': easter,
  'memorial-day': memorialDay,
  'juneteenth': juneteenth,
  'independence-day': independenceDay,
  'labor-day': laborDay,
  'columbus-day': columbusDay,
  'halloween': halloween,
  'veterans-day': veteransDay,
  'thanksgiving': thanksgiving,
  'christmas-eve': christmasEve,
  'christmas': christmas,
  'new-years-eve': newYearsEve,
  'mood-home': moodHome,
  'mood-puzzles': moodPuzzles,
  'mood-mathcs': moodMathcs,
  'mood-music': moodMusic,
  'mood-science': moodScience,
  'mood-world': moodWorld,
  'mood-food': moodFood,
  'mood-film': moodFilm,
  'mood-sport': moodSport,
  'mood-travel': moodTravel,
  'day-harbor': dayHarbor,
  'day-moss': dayMoss,
  'day-clay': dayClay,
  'day-plum': dayPlum,
  'day-indigo': dayIndigo,
  'day-ochre': dayOchre,
  'day-sage': daySage,
  'day-rose': dayRose,
  'day-copper': dayCopper,
  'day-lavender': dayLavender,
  'day-pine': dayPine,
};

/**
 * The scene for a palette; the crossword field for an id that has none.
 * @param {string | undefined} paletteId the id on `data-palette`
 * @returns {import('../ambient.js').Scene}
 */
export function sceneFor(paletteId) {
  return SCENES[paletteId] ?? field;
}
