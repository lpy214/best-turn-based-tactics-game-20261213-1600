// input.js — pointer/keyboard translation into board tiles and named actions.
import { BOARD_X, BOARD_Y, COLS, ROWS, TILE } from './config.js';

export function tileFromPoint(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE), y = Math.floor((py - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}
export const tileCenter = (x, y) => ({ x: BOARD_X + x * TILE + TILE / 2, y: BOARD_Y + y * TILE + TILE / 2 });

const KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  a: 'left', d: 'right', w: 'up', s: 'down',
  Enter: 'confirm', ' ': 'confirm', Tab: 'cycle', e: 'endTurn', E: 'endTurn',
  q: 'ability', Q: 'ability', h: 'heal', H: 'heal', u: 'undo', U: 'undo',
  Escape: 'cancel', m: 'mute', M: 'mute', '?': 'help',
};
export function keyAction(event) {
  if (/^[1-6]$/.test(event.key)) return 'select' + event.key;
  return KEYS[event.key] || null;
}
