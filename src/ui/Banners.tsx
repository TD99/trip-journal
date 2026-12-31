// What concerns everyone who has the app open: a maintenance, and the admins' announcement.
import { useState } from 'react';
import { useSettings } from '../data/settings.ts';
import { today } from '../domain/dates.ts';
import { announcementId, current, type Announcement } from '../domain/settings.ts';
import { Icon } from './bits.tsx';

const DISMISSED = 'announcement-dismissed';
const localToday = () => today(Intl.DateTimeFormat().resolvedOptions().timeZone, Date.now());

export function Banners() {
  const { maintenance, announcement } = useSettings().app;
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED) ?? '');
  const shown = current(announcement, localToday());
  const news = shown && announcementId(shown) !== dismissed ? shown : null;
  if (!maintenance && !news) return null;
  return (
    <div className="banners">
      {maintenance && (
        <div className="banner warn" role="status">
          <Icon name="alert" size={20} />
          <p>
            <strong>Maintenance.</strong> You can look around; changes are paused.
          </p>
        </div>
      )}
      {news && (
        <Banner
          announcement={news}
          onDismiss={() => {
            localStorage.setItem(DISMISSED, announcementId(news));
            setDismissed(announcementId(news));
          }}
        />
      )}
    </div>
  );
}

export function Banner({ announcement, onDismiss }: { announcement: Announcement; onDismiss?: () => void }) {
  return (
    <div className="banner" role="status">
      <Icon name="info" size={20} />
      <p>{announcement.text}</p>
      {onDismiss && (
        <button type="button" className="banner-close" aria-label="Dismiss" title="Dismiss" onClick={onDismiss}>
          <Icon name="x" size={18} />
        </button>
      )}
    </div>
  );
}
