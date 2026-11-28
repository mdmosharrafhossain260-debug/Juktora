import React from 'react';
import { BadgeCheck } from 'lucide-react';

interface VerifiedBadgeProps {
  type?: 'blue' | 'green' | 'red';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({
  type = 'blue',
  size = 'md',
  className = '',
}) => {
  const sizeClasses = {
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4',
    lg: 'w-5 h-5',
    xl: 'w-6 h-6',
  }[size];

  const colorClasses = {
    blue: 'text-[#1877F2]',
    green: 'text-[#10B981]',
    red: 'text-[#EF4444]',
  }[type || 'blue'];

  const titles = {
    blue: 'Official Blue Verified Badge',
    green: 'Official Green Verified Badge',
    red: 'Exclusive Red Verified Badge',
  }[type || 'blue'];

  return (
    <span title={titles} className={`inline-flex items-center shrink-0 ${className}`}>
      <BadgeCheck className={`${sizeClasses} ${colorClasses} fill-current/20`} />
    </span>
  );
};
