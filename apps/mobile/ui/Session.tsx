import { createContext, useContext, useState, useRef, type ReactNode } from 'react';
import type { Preferences, Role } from '@muse/design';
type Options = {
  prefs: Preferences;
  select: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
};
type Demo = Options & {
  role: Role;
  changeRole: (next: Role, save?: string) => void;
  saved: string[];
  toggle: (id: string) => void;
  offsets: Map<string, number>;
};
const Context = createContext<Demo | null>(null);
export function Session({ children, ...options }: Options & { children: ReactNode }) {
  const [role, setRole] = useState<Role>('guest');
  const [saved, setSaved] = useState<string[]>([]);
  const offsets = useRef(new Map<string, number>());
  function changeRole(next: Role, save?: string) {
    if (next !== role) setSaved(save && next !== 'guest' ? [save] : []);
    setRole(next);
  }
  function toggle(id: string) {
    if (role !== 'guest')
      setSaved((old) => (old.includes(id) ? old.filter((key) => key !== id) : [...old, id]));
  }
  return (
    <Context.Provider
      value={{ ...options, role, changeRole, saved, toggle, offsets: offsets.current }}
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
