export interface GestureState {
  path: number[];
  mode: 'idle' | 'down';
  moved: boolean;
  chain: boolean;
}

export function emptyGesture(): GestureState {
  return { path: [], mode: 'idle', moved: false, chain: false };
}

export function gestureDown(state: GestureState, index: number): GestureState {
  let path: number[];
  if (state.path.includes(index)) path = [index];
  else if (state.chain) path = [...state.path, index];
  else path = [index];
  return { path, mode: 'down', moved: false, chain: false };
}

export function gestureNudge(state: GestureState): GestureState {
  if (state.mode !== 'down' || state.moved) return state;
  return { ...state, moved: true };
}

export function gestureEnter(state: GestureState, index: number): GestureState {
  if (state.mode !== 'down') return state;
  const last = state.path[state.path.length - 1];
  if (index === last) return state;
  if (state.path.length >= 2 && index === state.path[state.path.length - 2]) {
    return { ...state, path: state.path.slice(0, -1), moved: true };
  }
  if (state.path.includes(index)) return { ...state, moved: true };
  return { ...state, path: [...state.path, index], moved: true };
}

export function gestureUp(state: GestureState): { state: GestureState; submit: number[] | null } {
  const submit = state.moved && state.path.length >= 3 ? [...state.path] : null;
  return {
    submit,
    state: {
      path: submit ? [] : state.path,
      mode: 'idle',
      moved: false,
      chain: submit ? false : !state.moved,
    },
  };
}

export function gestureType(state: GestureState, index: number): GestureState {
  if (state.path.includes(index)) return state;
  return { path: [...state.path, index], mode: 'idle', moved: false, chain: true };
}

export function gestureBackspace(state: GestureState): GestureState {
  return { path: state.path.slice(0, -1), mode: 'idle', moved: false, chain: true };
}

export function gestureClear(): GestureState {
  return emptyGesture();
}
