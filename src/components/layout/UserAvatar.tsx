'use client';

import React, { useState } from 'react';
import { UserRound } from 'lucide-react';

/** A person's picture, or a plain person icon when there is none (or it does not load) */
export const UserAvatar: React.FC<{ src?: string; className?: string; iconClassName?: string }> = ({
  src,
  className = 'w-10 h-10 rounded-lg',
  iconClassName = 'w-6 h-6',
}) => {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" onError={() => setFailed(true)} className={`${className} object-cover flex-shrink-0`} />;
  }
  return (
    <span aria-hidden className={`${className} bg-brand-100 text-brand-700 flex items-center justify-center flex-shrink-0`}>
      <UserRound className={iconClassName} strokeWidth={2.25} />
    </span>
  );
};
