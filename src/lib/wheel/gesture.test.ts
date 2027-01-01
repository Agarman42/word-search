import { describe, expect, it } from 'vitest';
import {
  emptyGesture,
  gestureBackspace,
  gestureDown,
  gestureEnter,
  gestureNudge,
  gestureType,
  gestureUp,
} from './gesture';

describe('wheel gesture', () => {
  it('appends taps and starts a drag fresh', () => {
    let state = emptyGesture();
    state = gestureDown(state, 0);
    state = gestureUp(state).state;
    expect(state.path).toEqual([0]);
    expect(state.chain).toBe(true);
    state = gestureDown(state, 1);
    expect(state.path).toEqual([0, 1]);
    state = gestureUp(state).state;
    state = gestureDown(state, 0);
    expect(state.path).toEqual([0]);
  });

  it('submits a drag of three or more and rewinds to the previous letter', () => {
    let state = gestureDown(emptyGesture(), 0);
    state = gestureNudge(state);
    state = gestureEnter(state, 1);
    state = gestureEnter(state, 2);
    state = gestureEnter(state, 1);
    expect(state.path).toEqual([0, 1]);
    state = gestureEnter(state, 2);
    state = gestureEnter(state, 3);
    const ended = gestureUp(state);
    expect(ended.submit).toEqual([0, 1, 2, 3]);
    expect(ended.state.path).toEqual([]);
    expect(ended.state.chain).toBe(false);
  });

  it('keeps a short drag as a preview without submitting', () => {
    let state = gestureDown(emptyGesture(), 2);
    state = gestureNudge(state);
    state = gestureEnter(state, 3);
    const ended = gestureUp(state);
    expect(ended.submit).toBeNull();
    expect(ended.state.path).toEqual([2, 3]);
    expect(ended.state.chain).toBe(false);
  });

  it('types unused letters and removes them with backspace', () => {
    let state = gestureType(emptyGesture(), 1);
    state = gestureType(state, 1);
    state = gestureType(state, 4);
    expect(state.path).toEqual([1, 4]);
    state = gestureBackspace(state);
    expect(state.path).toEqual([1]);
  });
});
