"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Sheet from "@/components/ui/Sheet";
import Spinner from "@/components/ui/Spinner";

interface ImageResult {
  url: string;
  thumbnail: string;
  attribution?: {
    name: string;
    profileUrl: string;
  };
}

interface SelectedImage {
  url: string;
  source: "unsplash" | "google" | "upload" | "url";
  attribution?: string;
}

interface ImageSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (image: SelectedImage) => void;
  initialQuery: string;
}

export default function ImageSearchModal({
  isOpen,
  onClose,
  onSelect,
  initialQuery,
}: ImageSearchModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [searchAvailable, setSearchAvailable] = useState(false);
  const [sourcesLoaded, setSourcesLoaded] = useState(false);
  const [results, setResults] = useState<ImageResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [selected, setSelected] = useState<SelectedImage | null>(null);

  // Upload state
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // URL paste state
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [pasteUrl, setPasteUrl] = useState("");
  const [urlError, setUrlError] = useState("");
  const [urlLoading, setUrlLoading] = useState(false);

  // Fetch available sources on open
  useEffect(() => {
    if (!isOpen) return;
    setSourcesLoaded(false);
    fetch("/api/images/search")
      .then((r) => r.json())
      .then((data: { sources: ("unsplash" | "google")[] }) => {
        const srcs = data.sources ?? [];
        setSearchAvailable(srcs.includes("unsplash"));
        setSourcesLoaded(true);
      })
      .catch(() => {
        setSearchAvailable(false);
        setSourcesLoaded(true);
      });
  }, [isOpen]);

  // Run initial search when sources load and we have a query
  useEffect(() => {
    if (!sourcesLoaded || !isOpen) return;
    if (searchAvailable && query.trim()) {
      runSearch("unsplash", query.trim());
    }
  }, [sourcesLoaded, isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setResults([]);
      setSelected(null);
      setSearchError("");
      setUploadError("");
      setUrlError("");
      setPasteUrl("");
      setShowUrlInput(false);
      setQuery(initialQuery);
    }
  }, [isOpen, initialQuery]);

  const runSearch = useCallback(
    async (source: "unsplash" | "google", q: string) => {
      if (!q.trim()) return;
      setSearchLoading(true);
      setSearchError("");
      setResults([]);
      try {
        const res = await fetch("/api/images/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: q.trim(), source }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Search failed");
        setResults(data.results ?? []);
        if ((data.results ?? []).length === 0) {
          setSearchError("Nothing found. Try fewer or different words.");
        }
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : "Search failed");
      } finally {
        setSearchLoading(false);
      }
    },
    []
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || !searchAvailable) return;
    runSearch("unsplash", query);
  };

  const handleImageSelect = (result: ImageResult, source: "unsplash" | "google") => {
    const img: SelectedImage = {
      url: result.url,
      source,
    };
    if (source === "unsplash" && result.attribution) {
      img.attribution = JSON.stringify(result.attribution);
    }
    setSelected(img);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadLoading(true);
    setUploadError("");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/images/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setSelected({ url: data.url, source: "upload" });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadLoading(false);
      // Reset file input so same file can be re-selected
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError("");

    if (!pasteUrl.trim()) return;

    if (!pasteUrl.trim().startsWith("https://")) {
      setUrlError("URL must start with https://");
      return;
    }

    setUrlLoading(true);
    try {
      const res = await fetch("/api/images/validate-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: pasteUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid URL");
      setSelected({ url: data.url, source: "url" });
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : "Could not validate URL");
    } finally {
      setUrlLoading(false);
    }
  };

  const handleConfirm = () => {
    if (!selected) return;
    onSelect(selected);
    onClose();
  };

  if (!isOpen) return null;

  const fromSearch = selected?.source === "unsplash" || selected?.source === "google";

  return (
    <Sheet
      title="Add a picture"
      onClose={onClose}
      footer={
        <div className="flex items-center gap-3">
          {selected && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={selected.url} alt="" className="w-12 h-12 shrink-0 rounded-xl object-cover border border-[var(--line)]" />
          )}
          <button type="button" onClick={handleConfirm} disabled={!selected} className="btn-primary flex-1">
            {selected ? "Use this picture" : "Choose a picture"}
          </button>
        </div>
      }
    >
      {searchAvailable && (
        <form onSubmit={handleSearch} role="search" className="sticky top-0 z-10 -mx-5 flex gap-2 bg-[var(--ink)] px-5 pb-3">
          <input
            type="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search photos"
            aria-label="Search photos"
            className="input-field min-w-0 flex-1"
          />
          <button type="submit" disabled={searchLoading || !query.trim()} className="btn-secondary shrink-0">
            Search
          </button>
        </form>
      )}

      {sourcesLoaded && !searchAvailable && (
        <p className="mb-3 text-sm text-[var(--mist)]">Photo search is unavailable right now. Upload a picture or paste a link.</p>
      )}

      {searchLoading && (
        <div className="grid place-items-center py-10 text-[var(--mist)]" role="status">
          <Spinner />
          <span className="sr-only">Searching</span>
        </div>
      )}

      {!searchLoading && searchError && (
        <p role="status" className="py-6 text-center text-sm text-[var(--mist)]">{searchError}</p>
      )}

      {!searchLoading && results.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {results.map((result) => {
            const isSelected = fromSearch && selected?.url === result.url;
            return (
              <li key={result.url}>
                <button
                  type="button"
                  onClick={() => handleImageSelect(result, "unsplash")}
                  aria-pressed={isSelected}
                  aria-label={result.attribution ? `Photo by ${result.attribution.name}` : "Photo"}
                  className={`relative block aspect-[4/3] w-full overflow-hidden rounded-xl border-2 bg-[var(--well)] transition-colors ${
                    isSelected ? "border-[var(--saffron)]" : "border-transparent hover:border-[#5b4f8a]"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={result.thumbnail || result.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                  {result.attribution && (
                    <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/80 to-transparent px-2 pb-1 pt-4 text-left text-[11px] leading-tight text-white/85">
                      {result.attribution.name}
                    </span>
                  )}
                  {isSelected && (
                    <span className="pop-in absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-[var(--saffron)] font-bold text-[#1b1530]">✓</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileSelect} className="hidden" />
        <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploadLoading}
          className="btn-secondary flex items-center justify-center gap-2 px-3">
          {uploadLoading ? "Uploading..." : "Upload"}
        </button>
        <button type="button" onClick={() => setShowUrlInput((v) => !v)} aria-expanded={showUrlInput}
          className="btn-secondary px-3">
          Paste a link
        </button>
      </div>
      {uploadError && <p role="alert" className="mt-2 text-sm text-red-300">{uploadError}</p>}

      {showUrlInput && (
        <form onSubmit={handleUrlSubmit} className="rise-in mt-3 flex gap-2">
          <input
            type="url"
            inputMode="url"
            autoFocus
            value={pasteUrl}
            onChange={(e) => { setPasteUrl(e.target.value); setUrlError(""); }}
            placeholder="https://..."
            aria-label="Picture link"
            className="input-field min-w-0 flex-1"
          />
          <button type="submit" disabled={urlLoading || !pasteUrl.trim()} className="btn-secondary shrink-0">
            {urlLoading ? "Checking..." : "Add"}
          </button>
        </form>
      )}
      {urlError && <p role="alert" className="mt-2 text-sm text-red-300">{urlError}</p>}
    </Sheet>
  );
}
