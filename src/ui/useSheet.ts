import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Which window is open over the page, kept in the address (`?sheet=route`): a reload opens it
 * again, and Back closes it.
 */
export function useSheet() {
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const sheet = new URLSearchParams(search).get('sheet');
  const depth = (state?.depth as number | undefined) ?? 1;
  const to = (next: string | null) => {
    const params = new URLSearchParams(search);
    if (next) params.set('sheet', next);
    else params.delete('sheet');
    return { search: params.toString() };
  };
  return {
    sheet,
    /** What the window is about, where that must not be in the address, such as someone's email. */
    who: state?.who as string | undefined,
    /** Opened from within a window, this is one step further in: `back` returns, `hide` closes it all. */
    show: (name: string, who?: string) => navigate(to(name), { state: { opened: name, who, depth: sheet && state?.opened === sheet ? depth + 1 : 1 } }),
    back: () => navigate(-1),
    hide: () => {
      if (!sheet) return;
      // Step back over the entry that opened it; one reached by its address is simply taken out.
      if (state?.opened === sheet) navigate(-depth);
      else navigate(to(null), { replace: true });
    },
  };
}
