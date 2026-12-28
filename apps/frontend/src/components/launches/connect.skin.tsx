import { ReactNode } from 'react';
import { Fraunces, Outfit, Plus_Jakarta_Sans } from 'next/font/google';
import clsx from 'clsx';
import { SourceLink } from '@gitroom/frontend/components/launches/brand';

// Fork change (FORK_CHANGES.md change 7): the pages a customer sees wear the
// look they use in the app that sent them. The looks are .connect-skin in
// global.scss; founder reads in Plus Jakarta Sans, cool in Outfit with
// Fraunces headings.
const jakarta = Plus_Jakarta_Sans({
  variable: '--font-jakarta',
  subsets: ['latin'],
});
const outfit = Outfit({ variable: '--font-outfit', subsets: ['latin'] });
const fraunces = Fraunces({ variable: '--font-fraunces', subsets: ['latin'] });

// The app ends its link with the look, as "#founder-dark-empire" (look, day or
// night, painting). It is kept in this origin's storage because the
// return from the platform carries no hash. Runs before the page paints.
const lookScript = `(function(){try{var e=document.currentScript.parentElement,m=/^#(?:cool|founder)-(?:light|dark)-[a-z]+$/.exec(location.hash);if(m)localStorage.connectLook=m[0].slice(1);m=/^([a-z]+-[a-z]+)-([a-z]+)$/.exec(localStorage.connectLook||"");if(m){e.dataset.look=m[1];e.dataset.wall=m[2]}}catch(x){}})()`;

export const ConnectSkin = ({ children }: { children: ReactNode }) => (
  // w-full: the page can be taller than a small window, and w-screen then adds
  // a horizontal scrollbar next to the vertical one
  <div
    suppressHydrationWarning
    className={clsx(
      jakarta.variable,
      outfit.variable,
      fraunces.variable,
      'connect-skin flex flex-col flex-1 min-h-screen w-full'
    )}
  >
    <script dangerouslySetInnerHTML={{ __html: lookScript }} />
    {children}
    <SourceLink />
  </div>
);
