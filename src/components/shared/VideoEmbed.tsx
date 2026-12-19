// The one YouTube / Instagram player: a thumbnail with a play button that
// loads the embed only when tapped. Used by the reader pages, About and the
// films inside a Read story. YouTube plays from its privacy-enhanced domain
// (youtube-nocookie.com), so nothing of YouTube's is set until a reader plays.
import React, { useEffect, useRef, useState } from 'react';
import { Icons } from '../Icons';

// Supports YouTube (videoId) and Instagram Reels (instagramId)
interface VideoEmbedProps {
  videoId?: string;        // YouTube video ID
  instagramId?: string;    // Instagram Reel shortcode
  isVertical?: boolean;
  className?: string;
  onPlay?: () => void;
  /** What the film is, read out for the thumbnail and the player. */
  title?: string;
  /** Starts the film when it turns true, for a Watch button elsewhere on the page. */
  play?: boolean;
}

// Global registry of video players for pause-on-swipe
export const videoPlayerRegistry: Map<string, { pause: () => void }> = new Map();

export const VideoEmbed: React.FC<VideoEmbedProps> = ({ videoId, instagramId, isVertical = false, className = "", onPlay, title, play }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [thumbnailLoaded, setThumbnailLoaded] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerIdRef = useRef(`video-${videoId || instagramId}-${Date.now()}`);

  const isInstagram = !!instagramId;
  const isYouTube = !!videoId;

  // Thumbnail URLs
  const youtubeThumbnail = videoId ? `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg` : '';
  const youtubeFallback = videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : '';
  // Instagram doesn't provide easy thumbnail access, use a placeholder approach
  const thumbnailUrl = isYouTube ? youtubeThumbnail : '';
  const fallbackThumbnail = isYouTube ? youtubeFallback : '';

  // Register player for external pause control (YouTube only - Instagram doesn't support postMessage control)
  React.useEffect(() => {
    if (isPlaying && iframeRef.current && isYouTube) {
      videoPlayerRegistry.set(playerIdRef.current, {
        pause: () => {
          if (iframeRef.current?.contentWindow) {
            iframeRef.current.contentWindow.postMessage(
              JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
              '*'
            );
          }
        }
      });
    }
    return () => {
      videoPlayerRegistry.delete(playerIdRef.current);
    };
  }, [isPlaying, isYouTube]);

  const handlePlay = () => {
    setIsPlaying(true);
    onPlay?.();
  };
  useEffect(() => { if (play) setIsPlaying(true); }, [play]);

  // Build embed URLs
  const origin = typeof window !== 'undefined' && window.location.origin !== 'null' ? window.location.origin : undefined;
  const originParam = origin ? `&origin=${encodeURIComponent(origin)}` : '';

  // YouTube embed URL
  const youtubeEmbedUrl = videoId
    ? `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1${originParam}`
    : '';

  // Instagram Reel embed URL
  const instagramEmbedUrl = instagramId
    ? `https://www.instagram.com/reel/${instagramId}/embed/`
    : '';

  const embedUrl = isInstagram ? instagramEmbedUrl : youtubeEmbedUrl;

  return (
    <div
      className={`relative overflow-hidden bg-black ${className}`}
      style={{ aspectRatio: isVertical ? '9/16' : '16/9' }}
    >
      {isPlaying ? (
        <iframe
          ref={iframeRef}
          src={embedUrl}
          className="absolute inset-0 w-full h-full"
          frameBorder="0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          scrolling="no"
          title={title ?? (isInstagram ? "Instagram Reel" : "YouTube video")}
        />
      ) : (
        <>
          {/* Thumbnail - YouTube only, Instagram shows play button directly */}
          {isYouTube && thumbnailUrl && (
            <img
              src={thumbnailLoaded ? thumbnailUrl : fallbackThumbnail}
              onLoad={() => setThumbnailLoaded(true)}
              onError={(e) => {
                // Try the smaller picture once; if that fails too (YouTube blocked or offline), stop
                // asking, or the page re-requests the same failing picture forever.
                const img = e.currentTarget;
                if (fallbackThumbnail && !img.src.endsWith(fallbackThumbnail)) img.src = fallbackThumbnail;
                else img.style.visibility = 'hidden';
              }}
              className="absolute inset-0 w-full h-full object-cover"
              alt={title ?? "Video thumbnail"}
            />
          )}

          {/* Instagram placeholder background */}
          {isInstagram && (
            <div className="absolute inset-0 bg-gradient-to-br from-tea-readgold via-tea-readgold to-tea-gold" />
          )}

          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-tea-bg/60 via-tea-bg/20 to-tea-bg/40" />

          {/* Custom Play Button - Tea themed */}
          <button
            type="button"
            onClick={handlePlay}
            aria-label={title ? `Play ${title}` : "Play video"}
            className="absolute inset-0 flex items-center justify-center group cursor-pointer"
          >
            <div className="w-20 h-20 bg-tea-bg/90 backdrop-blur-sm rounded-full flex items-center justify-center border border-tea-border shadow-lg transition-all duration-300 group-hover:bg-tea-surface group-active:scale-95">
              <Icons.Play className="w-8 h-8 text-tea-text ml-1" />
            </div>
          </button>
        </>
      )}
    </div>
  );
};
