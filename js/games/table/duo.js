// VAZEDGAME — two people at one device: their names, who gets the device next
// and how, and the result in words that suit both of them. No DOM; the table
// (table.js) draws it.

export const NAME_MAX = 16;
export const DEFAULT_NAMES = ['1-ci oyunçu', '2-ci oyunçu'];

/** Two short, different names out of whatever was typed (or saved). */
export function cleanNames(raw) {
  const names = [0, 1].map((i) => {
    const typed = raw && typeof raw[i] === 'string' ? raw[i].replace(/\s+/g, ' ').trim() : '';
    return [...typed].slice(0, NAME_MAX).join('').trim() || DEFAULT_NAMES[i];
  });
  if (names[0].toLocaleLowerCase('az') === names[1].toLocaleLowerCase('az')) names[1] = `${[...names[1]].slice(0, NAME_MAX - 2).join('').trim()} 2`;
  return names;
}

/**
 * What happens at the table now.
 *   seat   who has the device (null at the start)
 *   turn   who is to move: 0, 1, 'either', or null when the game is over
 *   secret the players must not see each other's side
 *   turns  the board turns round to the side that is to move
 *   open   nobody's turn came before this one: the start, a new round
 * Returns { seat, look, curtain }: who gets the device; whether the last move
 * is shown to the one who made it first; whether a closed screen waits until
 * the next player says they are ready.
 */
export function handOver({ seat, turn, secret, turns, open }) {
  const next = typeof turn === 'number' ? turn : seat ?? 0;
  const passes = next !== seat;
  return { seat: next, look: passes && !open && (secret || turns), curtain: secret && (passes || open) };
}

const DRAWS = {
  stalemate: 'Pat: hərəkət edə bilən fiqur qalmadı.',
  material: 'Mat vermək üçün fiqur qalmadı.',
  fifty: 'Son 50 gedişdə nə vurma, nə piyada gedişi oldu.',
  repetition: 'Eyni mövqe üç dəfə təkrarlandı.',
};
export const drawText = (reason) => DRAWS[reason] || 'Oyun bərabərliklə bitdi.';

/** Headline and explanation of a finished game. Names stay in the nominative: suffixes on them could be wrong. */
export function duoResult(result, names) {
  if (!result) return ['', ''];
  if (result.winner === null) return ['Heç-heçə', drawText(result.reason)];
  const won = names[result.winner];
  const lost = names[1 - result.winner];
  const detail = {
    checkmate: 'Şah-mat.',
    resign: `${lost} təslim oldu.`,
    mars: `Mars! ${lost} bir daş da çıxara bilmədi, qələbə iki xal sayılır.`,
    koks: `Koks! ${lost} bir daş da çıxara bilmədi, daşı hələ barda və ya rəqibin evində qaldı: qələbə üç xal sayılır.`,
    normal: `${won} bütün daşlarını birinci çıxardı.`,
    101: `${lost} 101 cərimə xalına çatdı.`,
    telefon: `${won} 365 xala birinci çatdı.`,
    fleet: `${won} rəqibin bütün gəmilərini batırdı.`,
  }[result.reason] || '';
  return [`${won} qazandı!`, detail];
}
