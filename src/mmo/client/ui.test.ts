import { expect, it } from 'vitest';
import { dialogueOptionAt, dialogueRows, mapArrow, type DialogueView } from './ui';

const box = { x: 8, y: 235, w: 360, h: 108 };

it('points to Mum on the map and stays clickable when she is off the edge', () => {
  expect(mapArrow(0, 0, 48)).toBeNull();
  expect(mapArrow(-12, 16, 48)).toMatchObject({ x: -12, y: 16 });
  const far = mapArrow(60, 80, 48)!;
  expect(far.x / far.y).toBeCloseTo(0.75);
  expect(Math.hypot(far.x, far.y) + 6).toBeLessThan(48);
});
const prompt: DialogueView = {
  speaker: 'Mum (downstairs)', text: 'One minute.', shown: 11, head: null, headRight: false,
  options: ['Just one more log!', "It won’t let me log out!", 'The price of logs is about to go up!', 'You can’t rush genius.'],
  hover: -1, timeLeft: 0.7,
};

it('keeps the countdown clear of all four replies even without a portrait', () => {
  for (const headRight of [false, true]) {
    const view = { ...prompt, headRight };
    const { rows, timer } = dialogueRows(box, view);
    expect(rows.x >= timer.x + timer.w || rows.x + rows.w <= timer.x).toBe(true);
    expect(dialogueOptionAt(box, view, timer.x + 5, timer.y)).toBe(-1);
    for (let i = 0; i < view.options.length; i++) {
      expect(dialogueOptionAt(box, view, rows.x + 4, rows.y + i * 12 + 3)).toBe(i);
    }
  }
});
