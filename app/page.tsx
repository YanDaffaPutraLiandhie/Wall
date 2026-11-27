
"use client";

import { useEffect, useState } from "react";
import type { ChangeEvent } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";

type Post = {
  id: string;
  author_name: string;
  body: string;
  created_at: string;
  photo_url?: string | null;
};

const AUTHOR = "Yan Daffa Putra Liandhie";
const MAX_LENGTH = 280;
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

export default function Home() {
  const [message, setMessage] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");

  const [photo, setPhoto] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Photo preview
  useEffect(() => {
    if (!photo) {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(photo);
    setPreviewUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [photo]);

  // Fetch posts and realtime
  useEffect(() => {
    const fetchPosts = async () => {
      const { data, error } = await supabase
        .from("posts")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) {
        setError("Unable to load posts.");
      } else {
        setPosts(data || []);
      }

      setLoading(false);
    };

    fetchPosts();

    const channel = supabase
      .channel("wall-posts")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "posts",
        },
        (payload) => {
          const newPost = payload.new as Post;

          setPosts((current) => {
            if (
              current.some(
                (post) => post.id === newPost.id
              )
            ) {
              return current;
            }

            return [newPost, ...current].slice(0, 50);
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Select photo
  const handlePhotoChange = (
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const selectedFile = e.target.files?.[0];

    e.target.value = "";

    if (!selectedFile) return;

    setError("");

    if (!selectedFile.type.startsWith("image/")) {
      setError("Please select an image file.");
      return;
    }

    if (selectedFile.size > MAX_PHOTO_SIZE) {
      setError("Photo size must be 5 MB or less.");
      return;
    }

    setPhoto(selectedFile);
  };

  // Submit post
  const handleSubmit = async () => {
    const trimmed = message.trim();

    if (!trimmed || sharing) return;

    setSharing(true);
    setError("");

    try {
      let photoUrl: string | null = null;

      if (photo) {
        const safeName = photo.name.replace(
          /[^a-zA-Z0-9._-]/g,
          "_"
        );

        const filePath = `${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("wall-photos")
          .upload(filePath, photo, {
            cacheControl: "3600",
            upsert: false,
            contentType: photo.type,
          });

        if (uploadError) {
          throw new Error(
            `Photo upload failed: ${uploadError.message}`
          );
        }

        const { data: publicData } = supabase.storage
          .from("wall-photos")
          .getPublicUrl(filePath);

        photoUrl = publicData.publicUrl;
      }

      const { data, error: insertError } = await supabase
        .from("posts")
        .insert({
          author_name: AUTHOR,
          body: trimmed,
          photo_url: photoUrl,
        })
        .select()
        .single();

      if (insertError) throw insertError;

      if (data) {
        setPosts((current) => {
          if (
            current.some(
              (post) => post.id === data.id
            )
          ) {
            return current;
          }

          return [data as Post, ...current].slice(0, 50);
        });
      }

      setMessage("");
      setPhoto(null);
    } catch (err) {
      console.error("Share error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Failed to share your post. Please try again."
      );
    } finally {
      setSharing(false);
    }
  };

  // Time formatting
  const formatTime = (date: string) => {
    const diff = Math.floor(
      (Date.now() - new Date(date).getTime()) / 1000
    );

    if (diff < 60) return "now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h`;

    return new Date(date).toLocaleDateString();
  };

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#e7ebf0] text-[#1c1e21]">

      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#3b5998] px-4 py-3 text-white shadow-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            WALL
          </h1>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl flex-col md:flex-row">

        {/* Profile Sidebar */}
        <aside className="w-full border-b border-[#d3dbe7] bg-[#f7f8fa] p-4 md:min-h-screen md:w-[270px] md:shrink-0 md:border-b-0 md:border-r md:p-5">

          {/* Mobile profile layout */}
          <div className="flex items-center gap-4 md:flex-col md:items-stretch md:gap-4">

            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded border border-gray-200 bg-gray-200 sm:h-24 sm:w-24 md:h-60 md:w-full">
              <Image
                src="/profile.jpg"
                alt="Profile"
                fill
                priority
                sizes="(max-width: 768px) 96px, 230px"
                className="object-cover"
              />
            </div>

            <div className="min-w-0 flex-1 md:flex-none">
              <h2 className="break-words text-base font-bold leading-snug text-[#3b5998] sm:text-lg md:text-xl">
                {AUTHOR}
              </h2>

              <p className="mt-2 text-xs text-gray-400 md:hidden">
                Indonesia
              </p>
            </div>
          </div>

          {/* Information */}
          <div className="mt-4 hidden border border-[#d3dbe7] bg-white p-4 md:block">
            <h3 className="mb-3 border-b border-gray-200 pb-2 font-bold text-[#3b5998]">
              Information
            </h3>

            <p className="text-xs text-gray-400">
              Networks
            </p>

            <p className="mb-4 text-sm">
              My Network
            </p>

            <p className="text-xs text-gray-400">
              Current City
            </p>

            <p className="text-sm">
              Indonesia
            </p>
          </div>

        </aside>

        {/* Wall */}
        <section className="min-w-0 w-full flex-1 bg-white p-3 sm:p-5 md:p-7">

          {/* Composer */}
          <div className="mb-6 border border-[#c8d4e5] bg-[#f5f7fa] p-3 shadow-sm sm:mb-7 sm:p-4">

            <h2 className="mb-3 border-b border-[#d5dfed] pb-2 text-sm font-bold text-[#3b5998] sm:text-base">
              What&apos;s on your mind?
            </h2>

            {/* Message */}
            <textarea
              value={message}
              onChange={(e) =>
                setMessage(e.target.value.slice(0, MAX_LENGTH))
              }
              placeholder="What's on your mind?"
              maxLength={MAX_LENGTH}
              rows={3}
              className="min-h-[90px] w-full resize-y border border-[#cbd5e1] bg-white p-3 text-sm outline-none transition focus:border-[#7b9bc9] focus:ring-2 focus:ring-blue-100"
            />

            {/* Character Counter */}
            <div className="mt-1 flex justify-between gap-2 text-[10px] text-gray-500 sm:text-xs">
              <span>
                {MAX_LENGTH - message.length} characters remaining
              </span>

              <span
                className={
                  message.length >= MAX_LENGTH
                    ? "font-semibold text-red-500"
                    : ""
                }
              >
                {message.length}/{MAX_LENGTH}
              </span>
            </div>

            {/* Photo Preview */}
            {previewUrl && (
              <div className="relative mt-3 inline-block max-w-full border border-gray-200 bg-white p-2">

                <Image
                  src={previewUrl}
                  alt="Selected photo preview"
                  width={800}
                  height={600}
                  unoptimized
                  className="h-auto max-h-[260px] max-w-full object-contain sm:max-h-[300px]"
                />

                <button
                  type="button"
                  onClick={() => setPhoto(null)}
                  className="mt-2 block min-h-8 text-xs font-medium text-red-600 hover:text-red-800"
                >
                  ✕ Remove photo
                </button>

              </div>
            )}

            {/* Error */}
            {error && (
              <p className="mt-3 break-words border border-red-200 bg-red-50 p-2 text-xs text-red-600 sm:text-sm">
                {error}
              </p>
            )}

            {/* Photo Upload */}
            <div className="mt-3">
              <label
                className={`relative flex min-h-[76px] w-full cursor-pointer flex-col items-center justify-center border border-dashed border-gray-300 bg-white px-3 py-3 transition hover:bg-gray-50 ${
                  sharing
                    ? "pointer-events-none opacity-50"
                    : ""
                }`}
              >
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  className="hidden"
                  disabled={sharing}
                  onChange={handlePhotoChange}
                />

                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="mb-1 text-gray-400"
                >
                  <rect
                    x="3"
                    y="3"
                    width="18"
                    height="18"
                    rx="2"
                  />

                  <circle cx="8.5" cy="8.5" r="1.5" />

                  <path d="m21 15-5-5L5 21" />
                </svg>

                <span className="text-xs font-medium text-gray-600">
                  {photo
                    ? "Click to change photo"
                    : "Click to add photo"}
                </span>

                <span className="mt-1 text-[10px] text-gray-400">
                  JPG, PNG, GIF, WEBP · Up to 5 MB
                </span>
              </label>
            </div>

            {/* Share */}
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!message.trim() || sharing}
                className="min-h-[42px] w-full bg-[#3b5998] px-6 py-2 text-sm font-bold text-white transition hover:bg-[#304c82] disabled:cursor-not-allowed disabled:bg-gray-300 sm:w-auto"
              >
                {sharing ? "Sharing..." : "Share"}
              </button>
            </div>

          </div>

          {/* Feed */}
          <div>

            <h2 className="mb-3 border-b border-[#d5dfed] pb-2 text-sm font-bold text-[#3b5998] sm:text-base">
              Recent Posts
            </h2>

            {loading ? (
              <div className="animate-pulse py-8 text-center text-sm text-gray-500">
                Loading posts...
              </div>
            ) : posts.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-500">
                No posts yet. Be the first to share!
              </p>
            ) : (
              posts.map((post) => (
                <article
                  key={post.id}
                  className="border-b border-[#dbe2eb] py-4 sm:py-5"
                >

                  {/* Post Header */}
                  <div className="mb-2 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                    <h3 className="min-w-0 break-words text-sm font-bold text-[#3b5998] sm:text-base">
                      {post.author_name}
                    </h3>

                    <span className="shrink-0 text-[10px] text-gray-400 sm:text-xs">
                      {formatTime(post.created_at)}
                    </span>
                  </div>

                  {/* Post Text */}
                  {post.body && (
                    <p className="mb-3 whitespace-pre-wrap break-words text-sm leading-6 sm:leading-7">
                      {post.body}
                    </p>
                  )}

                  {/* Post Photo */}
                  {post.photo_url && (
                    <div className="relative mt-3 w-full overflow-hidden sm:max-w-[500px]">
                      <Image
                        src={post.photo_url}
                        alt="Post photo"
                        width={1200}
                        height={1200}
                        unoptimized
                        className="block h-auto max-h-[500px] w-full object-contain object-left"
                        loading="lazy"
                      />
                    </div>
                  )}

                </article>
              ))
            )}

          </div>

        </section>
      </div>
    </main>
  );
}
