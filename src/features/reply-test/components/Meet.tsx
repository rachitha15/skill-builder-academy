import { useState } from 'react';
import { useBrowserState } from '@/features/challenge/api';
import { JoinChallenge } from '@/features/challenge/JoinChallenge';
import { REPORT } from '../core';
import { EmailDraft, Situation } from './Email';
import { InternSays } from './Intern';
import { Disclosure, ScreenHeading } from './ui';

export function Meet({ counted }: { /** Usage events are on. */ counted: boolean }) {
  const { joined } = useBrowserState();
  const [wasJoined] = useState(joined); // So the thank-you stays after joining here.
  return (
    <>
      {!wasJoined && (
        <div className="mb-5">
          <Disclosure summary={<span>This is Challenge #1 of my 90-day AI challenge.{!joined && <span className="text-primary"> Join first</span>}</span>}>
            {!joined && <p className="mb-4 max-w-prose text-pretty leading-relaxed text-muted-foreground">I’m Rachitha, and I’m helping 100 working professionals get better at AI. Joining is optional: you can also do it at the end.</p>}
            <JoinChallenge source="reply-test" next={<p className="leading-relaxed">Your intern is waiting below.</p>} />
          </Disclosure>
        </div>
      )}
      <ScreenHeading eyebrow="Train your AI intern in 60 seconds">Meet your AI intern</ScreenHeading>
      <InternSays pose="proud">I wrote your reply to Maya. I made it sound <em>extra</em> professional!</InternSays>
      <Situation task={REPORT} title={`To ${REPORT.recipient}`} />
      <EmailDraft testId="draft" title="Your intern’s draft" text={REPORT.drafts.none} />
      <p className="mt-3 text-sm text-muted-foreground">A made-up example, written in advance. No live AI.{counted && ' We count visits and taps to improve this, without cookies.'}</p>
    </>
  );
}
