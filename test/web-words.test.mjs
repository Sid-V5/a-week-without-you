import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sharedWords } from '../web/words.js';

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
