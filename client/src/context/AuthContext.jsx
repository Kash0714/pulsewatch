import { createContext, useContext, useState } from 'react';
import api, { tokenStore } from '../api/client.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(tokenStore.get());
  const [email, setEmail] = useState(localStorage.getItem('pulsewatch_email'));

  async function authenticate(mode, creds) {
    const { data } = await api.post(`/auth/${mode}`, creds);
    tokenStore.set(data.token);
    localStorage.setItem('pulsewatch_email', data.user.email);
    setToken(data.token);
    setEmail(data.user.email);
  }

  function logout() {
    tokenStore.clear();
    localStorage.removeItem('pulsewatch_email');
    setToken(null);
    setEmail(null);
  }

  return (
    <AuthContext.Provider value={{ token, email, login: (c) => authenticate('login', c), register: (c) => authenticate('register', c), logout }}>
      {children}
    </AuthContext.Provider>
  );
}
