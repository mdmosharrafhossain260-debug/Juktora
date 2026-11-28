import React from 'react';
import {
  Mail,
  Tv,
  Newspaper,
  Briefcase,
  PlaySquare,
  Users,
  Store,
  Gamepad2,
  Flag,
  Calendar,
  Bookmark,
  Settings,
} from 'lucide-react';
import { SectionIconKey } from '../config/sectionsConfig';
import {
  FacebookReelsIcon,
  FacebookGroupsIcon,
  FacebookStarIcon,
} from './FacebookIcons';

interface SectionIconProps {
  iconKey: SectionIconKey;
  className?: string;
  active?: boolean;
}

/**
 * Unified icon resolver for PLATFORM_SECTIONS.
 * Update or swap icons for any section in one place.
 */
export const SectionIcon: React.FC<SectionIconProps> = ({
  iconKey,
  className = 'w-5 h-5',
  active = false,
}) => {
  switch (iconKey) {
    case 'mail':
      return <Mail className={className} />;
    case 'live_tv':
      return <Tv className={className} />;
    case 'news':
      return <Newspaper className={className} />;
    case 'jobs':
      return <Briefcase className={className} />;
    case 'juktoratube':
      return <PlaySquare className={className} />;
    case 'reels':
      return <FacebookReelsIcon className={className} active={active} />;
    case 'friends':
      return <Users className={className} />;
    case 'wallet':
      return <FacebookStarIcon className={className} />;
    case 'groups':
      return <FacebookGroupsIcon className={className} active={active} />;
    case 'marketplace':
      return <Store className={className} />;
    case 'gaming':
      return <Gamepad2 className={className} />;
    case 'pages':
      return <Flag className={className} />;
    case 'events':
      return <Calendar className={className} />;
    case 'saved':
      return <Bookmark className={className} />;
    case 'settings':
      return <Settings className={className} />;
    default:
      return <PlaySquare className={className} />;
  }
};
