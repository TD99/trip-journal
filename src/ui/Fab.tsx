import { Afloat } from './Afloat.tsx';
import { Icon } from './bits.tsx';

/**
 * The page's main action: floating over the tab bar on phones and
 * tablets, an ordinary button where it is written beside the sidebar.
 */
export function Fab({ label, icon = 'plus', onClick }: { label: string; icon?: 'plus' | 'pen'; onClick: () => void }) {
  return (
    <Afloat when="(max-width: 899px)">
      {(floating) => (
        <button type="button" className={floating ? 'fab' : 'btn solid small'} aria-label={label} title={label} onClick={onClick}>
          <Icon name={icon} size={floating ? 24 : 18} />
          {!floating && label}
        </button>
      )}
    </Afloat>
  );
}
