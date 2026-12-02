// Run: node poker/poker.test.js
const assert = require('node:assert');
const P = require('./poker.js');

const h = s => s.split(' ');
const score = s => P.best(h(s)).score;
const beats = (a, b) => P.cmp(score(a), score(b)) > 0;
const ties = (a, b) => P.cmp(score(a), score(b)) === 0;

// Ranking ladder from the cheatsheet, strongest first.
const ladder = ['Ts Js Qs Ks As', '5h 6h 7h 8h 9h', 'Ks Kh Kd Kc 3s', 'Qs Qh Qd 8c 8s',
  '2d 5d 7d Jd Kd', '4s 5h 6c 7d 8s', '9s 9h 9d 3c 5s', 'Js Jh 5d 5c As',
  'As Ah 4d 7c 9s', 'As Jh 8d 5c 2s'];
const cats = [8, 8, 7, 6, 5, 4, 3, 2, 1, 0]; // royal flush = ace-high straight flush
ladder.forEach((hand, i) => assert.strictEqual(score(hand)[0], cats[i], hand));
for (let i = 1; i < ladder.length; i++) assert(beats(ladder[i - 1], ladder[i]));
assert.strictEqual(P.handName(score(ladder[0])), 'Královská postupka');

// Ace: lowest straight is 5-high, wrap-around is not a straight.
assert.deepStrictEqual(score('As 2h 3c 4d 5s'), [4, 5]);
assert(beats('2s 3h 4c 5d 6s', 'As 2h 3c 4d 5s'), 'six-high straight beats the wheel');
assert.strictEqual(score('Qs Kh Ac 2d 3s')[0], 0, 'Q-K-A-2-3 is not a straight');
assert.deepStrictEqual(score('As 2s 3s 4s 5s'), [8, 5], 'steel wheel is a 5-high straight flush');

// Tie examples as real deals (hole cards + board).
const board1 = 'Kc Jd 7c 4s 2h';
assert(beats(`Ks 8h ${board1}`, `Ad Js ${board1}`), 'kings beat jacks with ace');
const board2 = 'Kc 9d 7c 4s 2h';
assert(beats(`Ad Ks ${board2}`, `Qd Kh ${board2}`), 'ace kicker beats queen kicker');
const board3 = '6s 7h 8d 9c 2h';
assert(beats(`Ts 3d ${board3}`, `5s 3c ${board3}`), '10-high straight beats 9-high');
const boardW = '3c 4d 5h 9s Kc';
assert(beats(`6h 2c ${boardW}`, `As 2d ${boardW}`), 'six-high straight beats the wheel in a deal');
const board4 ='Ts Jh Qc Kd As';
assert(ties(`2c 3d ${board4}`, `Ah Kh ${board4}`), 'board plays: split pot');

// Only the best five count: a 6th card never breaks a tie.
const board5 = 'Ac Ad Kh Ks Qd';
assert(ties(`2c 3c ${board5}`, `Jh 9h ${board5}`), 'two pair + Q kicker on board ties');
// Three pairs: two best pairs, kicker is the highest card left (a queen from the third pair).
assert.deepStrictEqual(score('Ah Ad Kc Ks Qh Qd 2s'), [2, 14, 13, 12]);
// Quads on board: the kicker decides.
assert(beats('Ah 2c 9s 9h 9d 9c 3s', 'Kh Qc 9s 9h 9d 9c 3s'));
// Flush vs flush: compared card by card.
assert(beats('Ah 9h 7h 4h 3h', 'Ah 9h 7h 4h 2h'));
// Suits never matter.
assert(ties('As Kh Qd Jc 9s', 'Ah Kd Qc Js 9h'));

console.log('ok');
