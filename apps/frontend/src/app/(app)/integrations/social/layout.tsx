import { Metadata } from 'next';
import { ReactNode } from 'react';
import {
  brandName,
  SourceLink,
} from '@gitroom/frontend/components/launches/brand';

export const metadata: Metadata = {
  title: `${brandName} - Connect Channel`,
};

export default async function IntegrationLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="connect-skin flex flex-col flex-1 min-h-screen w-screen">
      {children}
      <SourceLink />
    </div>
  );
}
