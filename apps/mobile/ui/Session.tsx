import { usePathname } from 'expo-router';
import { createContext, useContext, useReducer, useEffect, useState, useRef, type ReactNode } from 'react';
import {
  journey,
  initial,
  defaultCollection,
  type Journey,
  type JourneyEvent,
  type Preferences,
  type Role,
} from '@muse/design';
type Options = {
  prefs: Preferences;
  select: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
};
type Demo = Options & {
  welcomeOnLaunch: boolean;
  state: Journey;
  dispatch: (event: JourneyEvent) => void;
  role: Role;
  changeRole: (next: Role) => void;
  saved: string[];
  toggle: (id: string) => void;
  offsets: Map<string, number>;
};
const Context = createContext<Demo | null>(null);
export function Session({ children, ...options }: Options & { children: ReactNode }) {
  const pathname = usePathname();
  const [welcomeOnLaunch, setWelcomeOnLaunch] = useState(() => pathname === '/');
  useEffect(() => {
    if (pathname !== '/') setWelcomeOnLaunch(false);
  }, [pathname]);
  const [state, dispatch] = useReducer(journey, initial);
  const { role } = state;
  const saved = state.saved.map((mark) => mark.id);
  const offsets = useRef(new Map<string, number>());
  function changeRole(next: Role) {
    dispatch({ type: 'role', role: next });
  }
  function toggle(id: string) {
    dispatch(
      saved.includes(id)
        ? { type: 'remove', id }
        : { type: 'save', id, collection: defaultCollection },
    );
  }
  return (
    <Context.Provider
      value={{
        ...options,
        welcomeOnLaunch,
        state,
        dispatch,
        role,
        changeRole,
        saved,
        toggle,
        offsets: offsets.current,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useSession() {
  const value = useContext(Context);
  if (!value) throw new Error('Missing Muse demo session');
  return value;
}
