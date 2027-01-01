// Какой участок строить. Пометка живёт до следующей загрузки страницы: прочитали и стёрли.
let go = null; try { go = sessionStorage.getItem('dacha.go'); sessionStorage.removeItem('dacha.go'); } catch { /* закрыто */ }
export const GO = go, OLD = go === 'old';
export function swap() { try { sessionStorage.setItem('dacha.go', OLD ? 'new' : 'old'); } catch { return false; } location.reload(); return true; }
