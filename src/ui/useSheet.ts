import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Which window is open over the page, kept in the address (`?sheet=route`): a reload opens it
 * again, and Back closes it.
 */
export function useSheet() {
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const sheet = new URLSearchParams(search).get('sheet');
  const to = (next: string | null) => {
    const params = new URLSearchParams(search);
    if (next) params.set('sheet', next);
    else params.delete('sheet');
    return { search: params.toString() };
  };
  return {
    sheet,
    show: (name: string) => navigate(to(name), { state: { opened: name } }),
    hide: () => {
      if (!sheet) return;
      // Step back over the entry that opened it; one reached by its address is simply taken out.
      if (state?.opened === sheet) navigate(-1);
      else navigate(to(null), { replace: true });
    },
  };
}
