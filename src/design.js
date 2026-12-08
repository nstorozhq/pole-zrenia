function generator(seed) {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}
function shuffled(values, random) {
  const result = values.slice();
  for (let i=result.length-1;i>0;i--) {
    const j = Math.floor(random()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
// Each pair of participants sees identical grids and receives complementary questions.
function makeRounds(seat) {
  const random = generator(581341 + Math.ceil(seat / 2) * 1747);
  const values = (min, max) => shuffled(Array.from({length: max - min + 1}, (_, i) => min + i), random);
  const pools = {1: values(2, 9), 2: values(22, 89), 3: values(220, 899)};
  const contexts = [[1, 2], [2, 1], [2, 3], [3, 2]];
  const rounds = [];
  for (let block = 0; block < 2; block++) {
    const positions = shuffled([0, 1, 2, 3], random);
    const offset = 1 + Math.floor(random() * 3);
    contexts.forEach(([usualDigits, oddDigits], index) => {
      const oddPos = positions[index];
      const usualPos = (oddPos + offset) % 4;
      const grid = positions.map((_, pos) => pools[pos === oddPos ? oddDigits : usualDigits].pop());
      const isOdd = (seat + block) % 2 === 1;
      rounds.push({grid, pos: isOdd ? oddPos : usualPos, oddPos, isOdd});
    });
  }
  return shuffled(rounds, random);
}
function score(seat, answers) {
  const correct = {odd: 0, usual: 0};
  makeRounds(seat).forEach(({grid, pos, isOdd}, i) => {
    if (answers[i] === grid[pos]) correct[isOdd ? 'odd' : 'usual']++;
  });
  return correct;
}
function validMemoryAnswer(n) {
  return n === null || (Number.isInteger(n) && n >= 1 && n <= 999);
}
function validResponse(test, value) {
  return test === 'photo' ? ['horizontal', 'vertical', 'equal'].includes(value) :
    test === 'memoryRange' && Array.isArray(value) && value.length === 8 && value.every(validMemoryAnswer);
}
async function digest(text) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,'0')).join('');
}
