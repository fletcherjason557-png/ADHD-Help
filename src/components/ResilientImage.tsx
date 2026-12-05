import { useState } from 'react';
import { Compass, Flame, Shield } from 'lucide-react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackIcon?: 'compass' | 'shield' | 'flame';
  fallbackLabel?: string;
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackIcon = 'compass',
  fallbackLabel,
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    const Icon = fallbackIcon === 'shield' ? Shield : fallbackIcon === 'flame' ? Flame : Compass;
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-linen text-umber select-none ${className}`}
      >
        <Icon className="w-7 h-7 text-sage/75 mb-1.5" strokeWidth={1.6} />
        {fallbackLabel && (
          <span className="text-xs font-medium tracking-tight text-umber/80 px-2 text-center">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
