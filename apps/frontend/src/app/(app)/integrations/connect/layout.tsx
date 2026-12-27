import { Metadata } from 'next';
import { ReactNode } from 'react';
import { brandName } from '@gitroom/frontend/components/launches/brand';
import { ConnectSkin } from '@gitroom/frontend/components/launches/connect.skin';

export const metadata: Metadata = {
  title: `${brandName} - Connect Channel`,
};

export default async function ConnectLinkLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <ConnectSkin>{children}</ConnectSkin>;
}
