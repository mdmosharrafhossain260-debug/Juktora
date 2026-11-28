import React, { useId } from 'react';

/**
 * Authentic Facebook Messenger Icon with vibrant Emerald/Green gradient & signature white lightning bolt
 */
export const MessengerIcon: React.FC<{ className?: string; size?: number }> = ({
  className = 'w-5 h-5',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `fb-messenger-green-grad-${uid}`;
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path
        d="M14 2C7.373 2 2 7.02 2 13.213c0 3.535 1.745 6.69 4.475 8.756V26l3.962-2.18c1.11.31 2.293.477 3.563.477 6.627 0 12-5.02 12-11.213C26 7.02 20.627 2 14 2z"
        fill={`url(#${gradId})`}
      />
      <path
        d="M7.6 16.4l4.4-7 3.6 3.5 5.2-3.5-4.4 7-3.6-3.5-5.2 3.5z"
        fill="#FFFFFF"
      />
      <defs>
        <linearGradient
          id={gradId}
          x1="2"
          y1="2"
          x2="26"
          y2="26"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#25D366" />
          <stop offset="0.5" stopColor="#00A884" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
    </svg>
  );
};

/**
 * Authentic Facebook Watch Video Icon
 */
export const FacebookWatchIcon: React.FC<{ className?: string; active?: boolean }> = ({
  className = 'w-6 h-6',
  active = false,
}) => {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <rect
        x="3"
        y="4"
        width="22"
        height="16"
        rx="4"
        stroke="currentColor"
        strokeWidth="2.2"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? '0.18' : '0'}
      />
      <path d="M12 9l6 3.5-6 3.5V9z" fill="currentColor" />
      <path
        d="M10 24h8M14 20v4"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
};

/**
 * Authentic Facebook Reels Video Icon with vibrant green accent
 */
export const FacebookReelsIcon: React.FC<{ className?: string; active?: boolean }> = ({
  className = 'w-6 h-6',
  active = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `fb-reels-green-fill-${uid}`;
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <rect
        x="4"
        y="4"
        width="20"
        height="20"
        rx="5"
        stroke={active ? '#10B981' : 'currentColor'}
        strokeWidth="2.2"
        fill={active ? `url(#${gradId})` : 'none'}
        fillOpacity={active ? '0.25' : '0'}
      />
      <path
        d="M4 10h20M9 4.5l-2 5M15 4.5l-2 5M21 4.5l-2 5"
        stroke={active ? '#10B981' : 'currentColor'}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path d="M12 14l5 3-5 3v-6z" fill={active ? '#10B981' : 'currentColor'} />
      <defs>
        <linearGradient
          id={gradId}
          x1="4"
          y1="4"
          x2="24"
          y2="24"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#10B981" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
    </svg>
  );
};

/**
 * Authentic Facebook Groups Icon (Multi-user community circle)
 */
export const FacebookGroupsIcon: React.FC<{ className?: string; active?: boolean }> = ({
  className = 'w-6 h-6',
  active = false,
}) => {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <circle
        cx="14"
        cy="14"
        r="11.5"
        stroke="currentColor"
        strokeWidth="2.2"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? '0.18' : '0'}
      />
      {/* Center member */}
      <circle cx="14" cy="10.5" r="3" fill="currentColor" />
      <path
        d="M8.5 21.5c.3-3 2.5-4.8 5.5-4.8s5.2 1.8 5.5 4.8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Left member */}
      <circle cx="7.8" cy="12" r="2.2" fill="currentColor" fillOpacity="0.85" />
      <path
        d="M4.5 20.8c.2-2 1.5-3.4 3.2-3.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Right member */}
      <circle cx="20.2" cy="12" r="2.2" fill="currentColor" fillOpacity="0.85" />
      <path
        d="M23.5 20.8c-.2-2-1.5-3.4-3.2-3.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
};

/**
 * Official Facebook Messenger Blue-Purple Gradient Share Icon
 */
export const FbShareMessengerIcon: React.FC<{ className?: string }> = ({
  className = 'w-12 h-12',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `fb-msg-share-grad-${uid}`;
  return (
    <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <circle cx="24" cy="24" r="24" fill={`url(#${gradId})`} />
      <path
        d="M24 11C16.544 11 10.5 16.56 10.5 23.42c0 3.91 1.96 7.4 5.03 9.69v4.89l4.59-2.52c1.22.34 2.52.52 3.88.52 7.456 0 13.5-5.56 13.5-12.58C37.5 16.56 31.456 11 24 11z"
        fill="#FFFFFF"
      />
      <path
        d="M16.6 27.1l4.95-7.85 4.05 3.95 5.85-3.95-4.95 7.85-4.05-3.95-5.85 3.95z"
        fill={`url(#${gradId})`}
      />
      <defs>
        <linearGradient id={gradId} x1="6" y1="42" x2="42" y2="6" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0099FF" />
          <stop offset="0.6" stopColor="#A033FF" />
          <stop offset="1" stopColor="#FF5280" />
        </linearGradient>
      </defs>
    </svg>
  );
};

/**
 * Official WhatsApp Green Share Icon
 */
export const WhatsAppBrandIcon: React.FC<{ className?: string }> = ({
  className = 'w-12 h-12',
}) => (
  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <circle cx="24" cy="24" r="24" fill="#25D366" />
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M24.02 11.5c-6.86 0-12.44 5.56-12.44 12.41 0 2.19.57 4.33 1.66 6.21L11.5 36.5l6.55-1.72a12.46 12.46 0 005.96 1.52h.01c6.86 0 12.48-5.57 12.48-12.42 0-3.32-1.29-6.44-3.64-8.79a12.37 12.37 0 00-8.84-3.59zm7.28 17.75c-.3.85-1.76 1.63-2.44 1.73-.63.1-1.42.14-2.3-.14-.53-.17-1.21-.4-2.09-.78-3.68-1.59-6.08-5.29-6.26-5.54-.18-.24-1.5-1.99-1.5-3.8 0-1.8.95-2.69 1.29-3.06.34-.37.74-.46.99-.46.25 0 .5.01.71.02.23.01.53-.09.83.63.31.74 1.04 2.55 1.13 2.74.09.18.15.4.03.65-.12.25-.18.4-.37.62-.18.21-.39.48-.55.64-.18.18-.38.38-.16.75.21.37.95 1.56 2.04 2.53 1.4 1.25 2.58 1.64 2.95 1.82.37.18.58.15.8-.09.21-.25.92-1.07 1.16-1.44.25-.37.49-.31.83-.18.34.12 2.15 1.01 2.52 1.2.37.18.61.28.7.43.09.16.09.89-.21 1.74z"
      fill="#FFFFFF"
    />
  </svg>
);

/**
 * Official Telegram Blue Share Icon
 */
export const TelegramBrandIcon: React.FC<{ className?: string }> = ({
  className = 'w-12 h-12',
}) => (
  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <circle cx="24" cy="24" r="24" fill="#229ED9" />
    <path
      d="M34.65 15.18l-3.82 18.02c-.29 1.28-1.05 1.59-2.12.99l-5.86-4.32-2.83 2.72c-.31.31-.58.58-1.18.58l.42-5.97 10.87-9.82c.47-.42-.1-.65-.73-.23L16 25.62l-5.78-1.81c-1.26-.39-1.28-1.26.26-1.86l22.58-8.7c1.05-.39 1.97.24 1.59 1.93z"
      fill="#FFFFFF"
    />
  </svg>
);

/**
 * Official X (Twitter) Share Icon
 */
export const XTwitterBrandIcon: React.FC<{ className?: string }> = ({
  className = 'w-12 h-12',
}) => (
  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <circle cx="24" cy="24" r="23.25" fill="#0F1419" stroke="#334155" strokeWidth="1.5" />
    <path
      d="M26.18 22.18L34.42 13h-1.95l-7.16 7.97L19.6 13H13l8.64 12.28L13 35h1.95l7.56-8.42L28.55 35h6.6l-8.97-12.82zm-2.67 2.98l-.88-1.22L15.65 14.4h3l5.62 7.85.88 1.22 7.31 10.2h-3l-5.95-8.51z"
      fill="#FFFFFF"
    />
  </svg>
);

/**
 * Official Facebook Circle Share Icon
 */
export const FacebookBrandCircleIcon: React.FC<{ className?: string }> = ({
  className = 'w-12 h-12',
}) => (
  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <circle cx="24" cy="24" r="24" fill="#1877F2" />
    <path
      d="M26.5 36V25.2h3.62l.54-4.2H26.5v-2.68c0-1.22.34-2.05 2.08-2.05h2.23v-3.76c-.39-.05-1.71-.17-3.25-.17-3.22 0-5.42 1.96-5.42 5.57V21h-3.64v4.2h3.64V36h4.36z"
      fill="#FFFFFF"
    />
  </svg>
);

/**
 * Updated Facebook Messenger Bolt Symbol for Profile / Card "Message" Buttons
 * Crisp speech-bubble + lightning bolt that adapts to currentColor or vibrant Messenger fill
 */
export const MessengerBoltIcon: React.FC<{ className?: string; variant?: 'solid' | 'gradient' }> = ({
  className = 'w-4 h-4',
  variant = 'solid',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `fb-msg-btn-grad-${uid}`;
  if (variant === 'gradient') {
    return (
      <svg viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <path
          d="M14 2C7.373 2 2 7.02 2 13.213c0 3.535 1.745 6.69 4.475 8.756V26l3.962-2.18c1.11.31 2.293.477 3.563.477 6.627 0 12-5.02 12-11.213C26 7.02 20.627 2 14 2z"
          fill={`url(#${gradId})`}
        />
        <path
          d="M7.6 16.4l4.4-7 3.6 3.5 5.2-3.5-4.4 7-3.6-3.5-5.2 3.5z"
          fill="#FFFFFF"
        />
        <defs>
          <linearGradient id={gradId} x1="2" y1="26" x2="26" y2="2" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0084FF" />
            <stop offset="0.55" stopColor="#7C3AED" />
            <stop offset="1" stopColor="#EC4899" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.145 2 11.258c0 2.91 1.454 5.512 3.727 7.213V22l3.405-1.87c.909.252 1.87.386 2.868.386 5.523 0 10-4.145 10-9.258C22 6.145 17.523 2 12 2zm1.06 12.46l-2.55-2.72-4.97 2.72 5.47-5.81 2.61 2.72 4.91-2.72-5.47 5.81z"
        fill="currentColor"
      />
    </svg>
  );
};

/**
 * Authentic Facebook Golden Star Gift Icon
 */
export const FacebookStarIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `fb-star-coin-grad-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <circle cx="12" cy="12" r="10.5" fill={`url(#${gradId})`} stroke="#F59E0B" strokeWidth="1" />
      <path
        d="M12 5.6l1.92 3.89 4.29.62-3.1 3.03.73 4.27L12 15.39l-3.84 2.02.73-4.27-3.1-3.03 4.29-.62L12 5.6z"
        fill="#FFFBEB"
      />
      <defs>
        <linearGradient id={gradId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBBF24" />
          <stop offset="0.55" stopColor="#F59E0B" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
    </svg>
  );
};

/**
 * Crisp Modern Paper-Plane Send Icon for Comments & Messenger
 */
export const PremiumSendIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path
        d="M3.478 2.404a.75.75 0 0 0-.926.941l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0 .926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 0 0 3.478 2.404Z"
        fill="currentColor"
      />
    </svg>
  );
};

/**
 * Authentic Facebook Curved Forward Share Arrow Icon (Used on Feed Posts & Small Video Reels)
 */
export const FacebookShareArrowIcon: React.FC<{
  className?: string;
  filled?: boolean;
}> = ({ className = 'w-5 h-5', filled = false }) => {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path
        d="M13.8 4.6L21.2 11.4L13.8 18.2V13.9C8.2 13.9 4.7 15.6 2.8 19.2C3.6 13.5 6.8 8.7 13.8 8.1V4.6Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={filled ? '1.2' : '1.9'}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
};

/**
 * Sleek Dual-Arc Gradient Reload & Pull-to-Refresh Symbol
 */
export const PremiumReloadSymbol: React.FC<{
  className?: string;
  spinning?: boolean;
  progress?: number; // 0..1 when pulling down
  ready?: boolean;
}> = ({ className = 'w-6 h-6', spinning = false, progress = 1, ready = false }) => {
  const uid = useId().replace(/:/g, '');
  const gradPrimary = `jk-reload-grad-a-${uid}`;
  const gradAccent = `jk-reload-grad-b-${uid}`;
  const clamped = Math.max(0.15, Math.min(1, progress));
  const rotationDeg = Math.round(clamped * 280);

  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={!spinning ? { transform: `rotate(${rotationDeg}deg)` } : undefined}
      className={`${className} ${spinning ? 'jk-reload-orbit' : 'transition-transform duration-100'}`}
    >
      {/* Subtle Ambient Track */}
      <circle
        cx="14"
        cy="14"
        r="9.5"
        stroke="rgba(56, 151, 255, 0.16)"
        strokeWidth="2.4"
      />

      {/* Primary Gradient Arc + Crisp Arrowhead */}
      <path
        d="M14 4.5A9.5 9.5 0 0 1 22.9 10.6"
        stroke={`url(#${gradPrimary})`}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M23.3 6.9V11.1H19.1"
        stroke={ready || spinning ? '#38BDF8' : '#1877F2'}
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Opposing Momentum Arc + Arrowhead */}
      <path
        d="M14 23.5A9.5 9.5 0 0 1 5.1 17.4"
        stroke={`url(#${gradAccent})`}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeOpacity={spinning || ready ? 1 : Math.max(0.45, clamped)}
      />
      <path
        d="M4.7 21.1V16.9H8.9"
        stroke={ready || spinning ? '#60A5FA' : '#3897FF'}
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={spinning || ready ? 1 : Math.max(0.45, clamped)}
      />

      {/* Luminous Center Core Dot */}
      <circle
        cx="14"
        cy="14"
        r={ready || spinning ? '2.1' : '1.6'}
        fill={ready || spinning ? '#38BDF8' : '#1877F2'}
      />

      <defs>
        <linearGradient id={gradPrimary} x1="14" y1="4" x2="24" y2="13" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1877F2" />
          <stop offset="0.6" stopColor="#3897FF" />
          <stop offset="1" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id={gradAccent} x1="14" y1="24" x2="4" y2="15" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.5" stopColor="#1877F2" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
      </defs>
    </svg>
  );
};
