// Human Anatomy AZE: which keys the focused element keeps for itself, so the game's
// shortcuts never steal typing, yet still work after a click on a scene or a button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { focusKeepsKey } from '../js/games/anatomy/keys.js';

const input = (type) => ({ tagName: 'INPUT', type });

test('a field for typing keeps every key', () => {
  for (const el of [input('text'), input('search'), input('email'), input('number'), { tagName: 'INPUT' },
    { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }, { tagName: 'DIV', isContentEditable: true }]) {
    for (const key of ['2', 'g', ' ']) assert.equal(focusKeepsKey(el, key), true, `${el.tagName} ${el.type} ${key}`);
  }
});

test('after picking a scene, number and letter keys still reach the game', () => {
  const radio = input('radio');
  for (const key of ['1', '0', 's', 'g', 'a', 'h', 'r', 'Escape']) assert.equal(focusKeepsKey(radio, key), false, key);
  assert.equal(focusKeepsKey(input('checkbox'), '2'), false);
});

test('buttons and choices keep Space, which presses them', () => {
  for (const el of [{ tagName: 'BUTTON' }, input('radio'), input('checkbox'), input('button'), input('submit')]) {
    assert.equal(focusKeepsKey(el, ' '), true, `${el.tagName} ${el.type}`);
    assert.equal(focusKeepsKey(el, '3'), false, `${el.tagName} ${el.type}`);
  }
});

test('with nothing in particular focused, every key is the game\'s', () => {
  for (const el of [{ tagName: 'BODY' }, { tagName: 'CANVAS' }, null, undefined]) {
    for (const key of [' ', '2', 'Escape']) assert.equal(focusKeepsKey(el, key), false);
  }
});
