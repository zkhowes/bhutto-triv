"use client";

import { useState, useEffect, useMemo } from "react";
import ImageSearchModal from "./ImageSearchModal";

interface ImageAttachmentProps {
  imageUrl: string;
  imageSource: string;
  imageAttribution: string;
  questionText: string;
  onChange: (image: {
    url: string;
    source: string;
    attribution?: string;
  } | null) => void;
}

/** The optional picture on a question: an "add" row, or the picture with change and remove. */
export default function ImageAttachment({
  imageUrl,
  imageSource,
  imageAttribution,
  questionText,
  onChange,
}: ImageAttachmentProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);

  // Reset broken state when imageUrl changes
  useEffect(() => { setImgBroken(false); }, [imageUrl]);

  // Unsplash requires crediting the photographer.
  const credit = useMemo(() => {
    if (imageSource !== "unsplash" || !imageAttribution) return null;
    try {
      const attr = JSON.parse(imageAttribution);
      return { name: attr.name as string, profileUrl: attr.profileUrl as string };
    } catch {
      return { name: imageAttribution, profileUrl: "https://unsplash.com" };
    }
  }, [imageSource, imageAttribution]);

  return (
    <>
      {!imageUrl ? (
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-dashed border-[#5b4f8a] px-4 text-left text-[var(--mist)] transition-colors hover:border-[var(--saffron)] hover:text-[var(--snow)]"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="3" />
            <circle cx="9" cy="10" r="1.6" />
            <path d="M4 17l5-4.5 3.5 3 3-2.5L20 17" />
          </svg>
          <span className="flex-1 font-semibold">Add a picture</span>
          <span className="text-sm text-[var(--haze)]">Optional</span>
        </button>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--well)]">
          {imgBroken ? (
            <p className="grid h-28 place-items-center text-sm text-[var(--mist)]">This picture will not load. Pick another.</p>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="Question picture" className="max-h-48 w-full object-cover" onError={() => setImgBroken(true)} />
          )}
          <div className="flex items-center gap-1 pl-3 pr-1">
            <span className="min-w-0 flex-1 truncate text-sm text-[var(--haze)]">
              {credit && (
                <a href={credit.profileUrl} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--snow)]">
                  Photo by {credit.name}
                </a>
              )}
            </span>
            <button type="button" onClick={() => setIsModalOpen(true)} className="min-h-[44px] px-3 font-semibold text-[var(--saffron)]">Change</button>
            <button type="button" onClick={() => onChange(null)} className="min-h-[44px] px-3 font-semibold text-[var(--mist)] hover:text-red-300">Remove</button>
          </div>
        </div>
      )}

      {isModalOpen && (
        <ImageSearchModal
          initialQuery={questionText}
          onSelect={onChange}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </>
  );
}
