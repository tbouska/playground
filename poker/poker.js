// Texas Hold'em hand evaluator. Card = "As", "Td", "9h" (rank + suit s/h/d/c).
{
  const RANKS = '23456789TJQKA';
  const NAMES = ['Nejvyšší karta', 'Jeden pár', 'Dva páry', 'Trojice', 'Postupka',
    'Barva', 'Full House', 'Čtveřice', 'Postupka v barvě'];
  const HIGH = ['nejvyšší karta', '2. karta', '3. karta', '4. karta', '5. karta'];
  const ROLES = [HIGH, ['pár', '1. kicker', '2. kicker', '3. kicker'],
    ['vyšší pár', 'nižší pár', 'kicker'], ['trojice', '1. kicker', '2. kicker'],
    ['nejvyšší karta postupky'], HIGH, ['trojice', 'pár'], ['čtveřice', 'kicker'],
    ['nejvyšší karta postupky']];
  const rankOf = c => RANKS.indexOf(c[0]) + 2;

  // Returns [category, ...tiebreak ranks]; compare lexicographically.
  function eval5(cards) {
    const counts = {};
    for (const c of cards) counts[rankOf(c)] = (counts[rankOf(c)] || 0) + 1;
    const groups = Object.entries(counts).map(([r, n]) => [+r, n])
      .sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    const order = groups.map(g => g[0]);
    const flush = cards.every(c => c[1] === cards[0][1]);
    let high = 0;
    if (groups.length === 5) {
      if (order[0] - order[4] === 4) high = order[0];
      else if (order.join() === '14,5,4,3,2') high = 5; // wheel: ace counts as 1
    }
    if (high && flush) return [8, high];
    if (groups[0][1] === 4) return [7, ...order];
    if (groups[0][1] === 3 && groups[1][1] === 2) return [6, ...order];
    if (flush) return [5, ...order];
    if (high) return [4, high];
    if (groups[0][1] === 3) return [3, ...order];
    if (groups[0][1] === 2 && groups[1][1] === 2) return [2, ...order];
    if (groups[0][1] === 2) return [1, ...order];
    return [0, ...order];
  }

  const cmp = (a, b) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  };

  const combos = (arr, k) => k === 0 ? [[]] : arr.length < k ? [] :
    [...combos(arr.slice(1), k - 1).map(c => [arr[0], ...c]), ...combos(arr.slice(1), k)];

  // Best 5 of 5..7 cards. ponytail: brute force, at most 21 combos.
  function best(cards) {
    let top = null;
    for (const five of combos(cards, 5)) {
      const score = eval5(five);
      if (!top || cmp(score, top.score) > 0) top = { score, five };
    }
    return top;
  }

  const handName = s => (s[0] === 8 && s[1] === 14 ? 'Královská postupka' : NAMES[s[0]]);

  const api = { RANKS, NAMES, ROLES, rankOf, eval5, best, cmp, handName };
  if (typeof module !== 'undefined') module.exports = api;
  else window.Poker = api;
}
