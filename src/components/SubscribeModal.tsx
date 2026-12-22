import { useEffect, useState } from "react";

interface Props {
  open: boolean;
  onClose: () => void;
}

// Brevo 订阅表单地址（构建时由 VITE_BREVO_FORM_URL 注入，未配置时显示提示）
const BREVO_FORM_URL = import.meta.env.VITE_BREVO_FORM_URL?.trim();

interface FeedOption {
  key: "daily" | "new";
  name: string;
  desc: string;
  file: string;
  url: string;
}

export default function SubscribeModal({ open, onClose }: Props) {
  const [copiedKey, setCopiedKey] = useState<FeedOption["key"] | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) setCopiedKey(null);
  }, [open]);

  if (!open) return null;

  const feeds: FeedOption[] = [
    {
      key: "daily",
      name: "日榜 Top 10",
      desc: "每天一条，当日榜单前 10 名。",
      file: "./feed.xml",
      url: new URL("./feed.xml", window.location.href).href,
    },
    {
      key: "new",
      name: "今日新上榜",
      desc: "每天一条，只含昨日日榜未出现、今日新进入的项目；当天没有新上榜则不更新。",
      file: "./new-feed.xml",
      url: new URL("./new-feed.xml", window.location.href).href,
    },
  ];

  const copyFeedUrl = async (feed: FeedOption) => {
    try {
      await navigator.clipboard.writeText(feed.url);
      setCopiedKey(feed.key);
      window.setTimeout(() => {
        setCopiedKey((cur) => (cur === feed.key ? null : cur));
      }, 2000);
    } catch {
      // 剪贴板不可用时忽略，用户可手动复制
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="subscribe-modal-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-gray-200 bg-white p-5 shadow-xl dark:border-gray-800 dark:bg-gray-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="subscribe-modal-title" className="text-lg font-bold">
              订阅每日榜单
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              选择 RSS 或邮件订阅，获取 GitHub Trending 更新。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭订阅弹框"
            title="关闭"
            className="inline-flex shrink-0 items-center justify-center rounded-md border border-gray-200 p-1.5 text-gray-600 hover:bg-gray-100 dark:border-gray-800 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <section className="mt-5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-orange-500"
            >
              <path d="M4 11a9 9 0 0 1 9 9" />
              <path d="M4 4a16 16 0 0 1 16 16" />
              <circle cx="5" cy="19" r="1" />
            </svg>
            RSS 订阅
          </div>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
            使用任意 RSS 阅读器订阅，可按需选择日榜 Top 10 或今日新上榜。
          </p>
          <div className="mt-2 space-y-2">
            {feeds.map((feed) => (
              <div
                key={feed.key}
                className="rounded-lg border border-gray-200 p-2.5 dark:border-gray-700"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{feed.name}</span>
                  <button
                    type="button"
                    onClick={() => copyFeedUrl(feed)}
                    className="shrink-0 rounded-md bg-gray-900 px-3 py-1 text-xs font-medium text-white hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
                  >
                    {copiedKey === feed.key ? "已复制" : "复制"}
                  </button>
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{feed.desc}</p>
                <code className="mt-1.5 block truncate rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
                  {feed.url}
                </code>
                <a
                  href={feed.file}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1.5 inline-block text-xs text-blue-600 hover:underline dark:text-blue-400"
                >
                  在新窗口打开 {feed.key === "daily" ? "feed.xml" : "new-feed.xml"}
                </a>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-5 border-t border-gray-200 pt-4 dark:border-gray-800">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-blue-500"
            >
              <rect width="20" height="16" x="2" y="4" rx="2" />
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
            </svg>
            邮件订阅
          </div>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
            每天北京时间 10:00 发送一封邮件，包含「今日新上榜」与「日榜 Top 10」，邮件由 Brevo
            提供并发送。
          </p>
          {BREVO_FORM_URL ? (
            <>
              <a
                href={BREVO_FORM_URL}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                前往邮件订阅
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M15 3h6v6" />
                  <path d="M10 14 21 3" />
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                </svg>
              </a>
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                将在新窗口打开 Brevo 订阅页面，提交后需在邮箱中确认。
              </p>
            </>
          ) : (
            <div className="mt-3 rounded-lg border border-dashed border-gray-300 p-4 text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
              邮件订阅即将开放，当前请使用上方 RSS 订阅。
            </div>
          )}
        </section>

        <p className="mt-5 border-t border-gray-200 pt-3 text-xs leading-relaxed text-gray-500 dark:border-gray-800 dark:text-gray-400">
          邮件订阅由 Brevo 提供并发送。提交表单后需在邮箱中确认订阅（双重确认），每封邮件底部均可一键退订。
        </p>
      </div>
    </div>
  );
}
