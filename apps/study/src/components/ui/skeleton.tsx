import type { ComponentProps } from 'react';

function Skeleton({ className = '', ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      className={`bg-accent animate-pulse rounded-md ${className}`.trim()}
      {...props}
    />
  );
}

export { Skeleton };
