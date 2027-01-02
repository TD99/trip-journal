import { DraftNotice } from './drafts.tsx';
import { ButtonGuard } from './Guard.tsx';
import { NetStatus } from './NetStatus.tsx';
import { NoticeBell } from './Notices.tsx';

/** What the bar and the sidebar say on every page: the connection, messages and drafts. Each fails on its own. */
export const BarStatus = ({ email, className }: { email: string; className?: string }) => (
  <>
    <ButtonGuard label="Connection">
      <NetStatus className={className} />
    </ButtonGuard>
    <ButtonGuard label="Messages">
      <NoticeBell email={email} className={className} />
    </ButtonGuard>
    <ButtonGuard label="Drafts">
      <DraftNotice className={className} />
    </ButtonGuard>
  </>
);
