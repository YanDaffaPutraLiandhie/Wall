"use client";

import { useEffect, useState } from "react";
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
const MAX_PHOTO_SIZE = 5 * 1024 * 1024; // 5 MB

export default function Home() {
  const [message, setMessage] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");

  // Photo states
  const [photo, setPhoto] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Generate photo preview
  useEffect(() => {
    if (!photo) {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(photo);
    setPreviewUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [photo]);

  // Fetch posts & realtime
  useEffect(() => {
    const fetchPosts = async () => {
      const { data, error } = await supabase
        .from("posts")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) {
        console.error("Fetch posts error:", error);
        setError("Unable to load posts. Please refresh the page.");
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
            if (current.some((post) => post.id === newPost.id)) {
              return current;
            }

            return [newPost, ...current].slice(0, 50);
          });
        },
      )
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR") {
          console.error("Realtime connection error");
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Select photo
  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];

    // Reset input so the same photo can be selected again
    e.target.value = "";

    if (!selectedFile) return;

    setError("");

    if (!selectedFile.type.startsWith("image/")) {
      setError("Please select a valid image.");
      return;
    }

    if (selectedFile.size > MAX_PHOTO_SIZE) {
      setError("Photo size must be 5 MB or less.");
      return;
    }

    setPhoto(selectedFile);
  };

  // Remove selected photo
  const handleRemovePhoto = () => {
    setPhoto(null);
  };

  // Share post
  const handleSubmit = async () => {
    const trimmed = message.trim();

    if (!trimmed || sharing) return;

    setSharing(true);
    setError("");

    let uploadedPath: string | null = null;

    try {
      let photoUrl: string | null = null;

      // Upload photo if selected
      if (photo) {
        const safeName = photo.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const filePath = `${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("wall-photos")
          .upload(filePath, photo, {
            cacheControl: "3600",
            upsert: false,
            contentType: photo.type,
          });

        if (uploadError) {
          throw new Error(uploadError.message);
        }

        uploadedPath = filePath;

        const { data: publicData } = supabase.storage
          .from("wall-photos")
          .getPublicUrl(filePath);

        photoUrl = publicData.publicUrl;
      }

      // Insert post into database
      const { data, error: insertError } = await supabase
        .from("posts")
      .insert({
        author_name: AUTHOR,
        body: trimmed,
        photo_url: photoUrl,
      })
      .select()
      .single();

      if (insertError) {
        throw new Error(insertError.message);
      }

      if (data) {
        setPosts((current) => {
          if (current.some((post) => post.id === data.id)) {
            return current;
          }

          return [data as Post, ...current].slice(0, 50);
        });
      }

      // Reset composer
      setMessage("");
      setPhoto(null);
    } catch (err) {
      console.error("Share error:", err);

      // Cleanup uploaded photo if post creation failed
      if (uploadedPath) {
        await supabase.storage
          .from("wall-photos")
          .remove([uploadedPath]);
      }

      setError(
        err instanceof Error
          ? err.message
          : "Failed to share your post. Please try again.",
      );
    } finally {
      setSharing(false);
    }
  };

  // Time formatting
  const formatTime = (date: string) => {
    const diff = Math.floor((Date.now() - new Date(date).getTime()) / 1000);

    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)} minutes ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;

    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#e7ebf0] text-[#1c1e21]">
      {/* ================= HEADER ================= */}
      <header className="sticky top-0 z-20 bg-[#3b5998] px-3 py-2.5 text-white shadow-sm sm:px-5 sm:py-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              facebook
            </h1>
            <span className="hidden text-xs text-blue-100 sm:block">
              The Facebook Wall
            </span>
          </div>

          <span className="text-xs text-blue-100 sm:text-sm">
            Welcome!
          </span>
        </div>
      </header>

      {/* ================= MAIN LAYOUT ================= */}
      <div className="mx-auto flex w-full max-w-6xl flex-col md:flex-row">
        {/* ================= PROFILE SIDEBAR ================= */}
        <aside className="w-full border-b border-[#d3dbe7] bg-[#f7f8fa] p-3 sm:p-5 md:min-h-screen md:w-[270px] md:border-b-0 md:border-r">
          <div className="flex flex-row items-center gap-3 sm:gap-4 md:flex-col md:items-stretch md:gap-4">
            {/* Profile photo */}
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded border border-gray-200 bg-gray-200 sm:h-24 sm:w-24 md:h-60 md:w-full">
              <img
                src="/profile.jpg"
                alt="Profile"
                className="h-full w-full object-cover"
              />
            </div>

            {/* Profile name */}
            <div className="min-w-0 flex-1 md:flex-none">
              <h2 className="break-words text-sm font-bold leading-tight text-[#3b5998] sm:text-lg md:text-xl">
                {AUTHOR}
              </h2>

              <p className="mt-1 text-xs text-gray-500 sm:text-sm">
                Personal Profile
              </p>

              <p className="mt-2 text-xs text-[#3b5998] hover:underline md:hidden">
                My Profile · My Wall
              </p>
            </div>
          </div>

          {/* Profile information (desktop only) */}
          <div className="mt-4 hidden border border-[#d3dbe7] bg-white p-4 md:block">
            <h3 className="mb-3 border-b border-gray-200 pb-2 font-bold text-[#3b5998]">
              Information
            </h3>

            <p className="text-xs text-gray-400">Networks</p>
            <p className="mb-4 text-sm">My Network</p>

            <p className="text-xs text-gray-400">Current City</p>
            <p className="text-sm">Indonesia</p>
          </div>

          {/* Sidebar links (desktop only) */}
          <div className="mt-4 hidden border border-[#d3dbe7] bg-white p-3 md:block">
            <h3 className="mb-2 font-bold text-[#3b5998]">Navigation</h3>

            <div className="flex flex-col gap-2 text-sm text-[#3b5998]">
              <a href="#" className="hover:underline">
                My Profile
              </a>
              <a href="#" className="hover:underline">
                My Friends
              </a>
              <a href="#" className="hover:underline">
                My Photos
              </a>
              <a href="#" className="hover:underline">
                My Wall
              </a>
            </div>
          </div>
        </aside>

        {/* ================= WALL CONTENT ================= */}
        <section className="min-w-0 flex-1 bg-white p-3 sm:p-5 md:p-7">
          {/* ================= COMPOSER ================= */}
          <div className="mb-5 border border-[#c8d4e5] bg-[#f5f7fa] p-3 shadow-sm sm:mb-7 sm:p-4">
            <h2 className="mb-3 border-b border-[#d5dfed] pb-2 font-bold text-[#3b5998]">
              What's on your mind?
            </h2>

            {/* Text input */}
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, MAX_LENGTH))}
              placeholder="Write something to share..."
              maxLength={MAX_LENGTH}
              rows={3}
              className="w-full resize-y border border-[#cbd5e1] bg-white p-3 text-sm outline-none transition focus:border-[#7b9bc9] focus:ring-2 focus:ring-blue-100 sm:p-4"
            />

            {/* Character counter */}
            <div className="mt-1 flex justify-between text-xs text-gray-500">
              <span>{MAX_LENGTH - message.length} characters remaining</span>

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

            {/* ================= PHOTO PREVIEW ================= */}
            {previewUrl && (
              <div className="relative mt-3 inline-block max-w-full border border-gray-200 bg-white p-2">
                <img
                  src={previewUrl}
                  alt="Selected photo preview"
                  className="max-h-64 max-w-full object-contain sm:max-h-96"
                />

                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  disabled={sharing}
                  className="mt-2 text-sm font-medium text-red-600 transition hover:text-red-800 disabled:opacity-50"
                >
                  ✕ Remove photo
                </button>
              </div>
            )}

            {/* ================= ERROR MESSAGE ================= */}
            {error && (
              <p className="mt-3 break-words border border-red-200 bg-red-50 p-2 text-sm text-red-600">
                {error}
              </p>
            )}

            {/* ================= ACTION BUTTONS ================= */}
            <div className="mt-3 flex flex-col gap-3 border-t border-[#d5dfed] pt-3 sm:flex-row sm:items-center sm:justify-between">
              {/* Add photo */}
              <label
                className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 border border-[#c8d4e5] bg-white px-3 py-2.5 text-sm text-[#3b5998] transition hover:bg-[#eaf1fb] ${
                  sharing ? "pointer-events-none opacity-50" : ""
                }`}
              >
                <span>📷</span>
                <span>{photo ? "Change Photo" : "Add Photo"}</span>

                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={sharing}
                  onChange={handlePhotoChange}
                />
              </label>

              {/* Share */}
              <button
                onClick={handleSubmit}
                disabled={!message.trim() || sharing}
                className="w-full min-h-11 bg-[#3b5998] px-6 py-3 text-sm font-bold text-white transition duration-200 hover:bg-[#304c82] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-gray-300 sm:w-auto sm:py-2"
              >
                {sharing ? "Sharing..." : "Share"}
              </button>
            </div>
          </div>

          {/* ================= FEED ================= */}
          <div>
            <h2 className="mb-3 border-b border-[#d5dfed] pb-2 font-bold text-[#3b5998]">
              Recent Posts
            </h2>

            {/* Loading state */}
            {loading ? (
              <div className="space-y-4 py-4">
                {[1, 2].map((item) => (
                  <div
                    key={item}
                    className="animate-pulse border-b border-gray-200 py-5"
                  >
                    <div className="mb-3 h-4 w-32 rounded bg-gray-200" />
                    <div className="h-3 w-full rounded bg-gray-100" />
                    <div className="mt-2 h-3 w-3/4 rounded bg-gray-100" />
                  </div>
                ))}
                <p className="text-center text-sm text-gray-400">
                  Loading posts...
                </p>
              </div>
            ) : posts.length === 0 ? (
              /* Empty state */
              <div className="py-10 text-center">
                <p className="text-sm text-gray-500">
                  No posts yet. Be the first to share!
                </p>
              </div>
            ) : (
              /* Post list */
              posts.map((post) => (
                <article
                  key={post.id}
                  className="border-b border-[#dbe2eb] py-4 transition-colors hover:bg-[#fcfdff] sm:py-5"
                >
                  {/* Post header */}
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="h-9 w-9 shrink-0 overflow-hidden border border-gray-200 bg-gray-100">
                        <img
                          src="/profile.jpg"
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <h3 className="break-words text-sm font-bold text-[#3b5998] sm:text-base">
                        {post.author_name}
                      </h3>
                    </div>

                    <span className="shrink-0 text-[11px] text-gray-400 sm:text-xs">
                      {formatTime(post.created_at)}
                    </span>
                  </div>

                  {/* Post text */}
                  {post.body && (
                    <p className="mb-3 whitespace-pre-wrap break-words text-sm leading-6 sm:leading-7">
                      {post.body}
                    </p>
                  )}

                  {/* Post photo */}
                  {post.photo_url && (
                    <div className="mt-2 overflow-hidden border border-gray-200 bg-gray-50">
                      <img
                        src={post.photo_url}
                        alt="Post photo"
                        className="h-auto max-h-[450px] w-full object-contain sm:max-h-[600px]"
                        loading="lazy"
                      />
                    </div>
                  )}

                  {/* Post actions */}
                  <div className="mt-3 flex gap-4 text-xs text-[#3b5998]">
                    <button
                      type="button"
                      className="transition hover:underline active:opacity-60"
                    >
                      Like
                    </button>

                    <button
                      type="button"
                      className="transition hover:underline active:opacity-60"
                    >
                      Comment
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </div>

      {/* ================= FOOTER ================= */}
      <footer className="border-t border-[#d3dbe7] bg-[#f7f8fa] px-4 py-5 text-center text-xs text-gray-400">
        The Facebook Wall · 2008 Style
      </footer>
    </main>
  );
}