import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backBy, dayAndTime, sharedWords } from '../web/words.js';
import { same } from '../web/yours.js';

const shown = (call, quote) => {
  const shared = sharedWords(call, quote);
  return shared && [call.slice(...shared.call), shared.note];
};

test('only the words he read off the note are marked, however he puts them', () => {
  const wifi = 'Wifi: you know this one!';
  assert.deepEqual(shown("It's Keith. No wifi. 'You know this one', says the note.", wifi), ['You know this one', 'you know this one!']);
  assert.deepEqual(shown("It's Keith. The wifi, 'you know this one', and I don't.", wifi), ['you know this one', 'you know this one!']);
  assert.deepEqual(shown("The note says wifi: you know this one. I don't.", wifi), ['wifi: you know this one', wifi]);
  assert.deepEqual(shown('Just ring Dave, the note says. There are three Daves in here.', 'If it plays up again just ring Dave, he knows our boiler.'), ['Just ring Dave', 'just ring Dave']);
  assert.deepEqual(shown("They won't have it. 'Don’t tell Tom', it says.", "Whatever you do, don't tell Tom."), ['Don’t tell Tom', "don't tell Tom."]);
});

test('one word in common is a coincidence', () => {
  assert.equal(shown('The safe is locked.', 'Safe: the usual four numbers'), null);
  assert.equal(shown("The notes don't mention it.", 'Jonah: Thursdays'), null);
});

test('you have to be back for the first thing that nobody else can do', () => {
  const jobs = [{ at: '2027-01-10T09:00' }, { at: '2027-01-07T15:15' }];
  assert.equal(dayAndTime(backBy(jobs)), 'Thursday at 15:15');
  assert.equal(backBy([]), undefined);
});

test('your own note: a password has to be exactly right, and anything else only has to be the same thing', () => {
  assert.equal(same('Abc1!', 'Abc1!', true), true);
  assert.equal(same('It is Abc1! I think', 'Abc1!', true), true);
  for (const wrong of ['abc1', 'abc1!', 'Abc1', 'Abc1!!', '']) assert.equal(same(wrong, 'Abc1!', true), false, wrong);
  assert.equal(same('Under the blue pot', 'the BLUE pot!'), true);
  assert.equal(same('0114 496 0143', '01144960143'), true);
  assert.equal(same('the red pot', 'the blue pot'), false);
});
