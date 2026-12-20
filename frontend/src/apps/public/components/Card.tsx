import React from 'react';
import { cn } from '../lib/utils';
import { InteractiveCard } from './MotionPrimitives';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverEffect?: boolean;
  bordered?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  className,
  hoverEffect = false,
  bordered = true,
  ...props
}) => {
  const cardBody = (
    <div
      className={cn(
        'bg-white rounded-2xl p-6 transition-all duration-300 h-full',
        bordered && 'border border-slate-200/80',
        hoverEffect && 'hover:shadow-elevated hover:border-[#FF6B35]/35',
        !hoverEffect && 'shadow-soft',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );

  if (hoverEffect) {
    return <InteractiveCard className="rounded-2xl h-full">{cardBody}</InteractiveCard>;
  }

  return cardBody;
};
