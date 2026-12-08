import React, { useRef, useLayoutEffect, useCallback } from "react";
import CollectionHeader from "./CollectionHeader.jsx";
import { CollectionIcon } from "./CollectionHome.jsx";
const filters = [
  { id: "all", label: "全部" },
  { id: "system", label: "系统" },
  { id: "project", label: "项目" },
  { id: "collection", label: "采集" },
];
export default function CollectionNotifications({ scope: s }) {
  const list = useRef(null);
  const attach = useCallback(
    (element) => {
      list.current = element;
      s.$refs.collectionMessageList = element;
    },
    [s],
  );
  useLayoutEffect(() => {
    if (list.current)
      list.current.scrollTop = s.sectionScroll.notifications || 0;
  }, [s, s.view]);
  if (s.view !== "notifications") return null;
  return (
    <div className="collection-section collection-notifications-page">
      <CollectionHeader
        title="通知中心"
        subtitle="项目动态 · 采集进度"
        image="assets/collection-icon-notification.webp"
        onBack={() => s.back()}
      />
      <div className="collection-home-inner">
        <nav className="collection-message-tabs" aria-label="通知类型">
          {filters.map((f) => (
            <button
              key={f.id}
              aria-pressed={s.notificationFilter === f.id}
              className={s.notificationFilter === f.id ? "selected" : ""}
              onClick={() => {
                s.notificationFilter = f.id;
              }}
            >
              {f.label}
            </button>
          ))}
        </nav>
        <div className="collection-message-scroll" ref={attach}>
          {!s.notificationsLoading &&
            s.notificationsShown.map((n) => (
              <button
                className={"collection-message-card " + (n.status || n.type)}
                data-status-tone={
                  n.type === "collection"
                    ? s.statusFor(n.status || n.record?.status).tone
                    : undefined
                }
                key={n.type + n.id}
                data-message-id={n.type + ":" + n.id}
                onClick={() => s.openNotification(n)}
              >
                <span className="collection-notification-mark">
                  <CollectionIcon
                    name={n.type === "collection" ? "document" : "notification"}
                  />
                </span>
                <span className="collection-notification-copy">
                  <span className="collection-notification-title">
                    <strong data-i18n-dynamic="true">{n.title}</strong>
                    {n.read === false && (
                      <span
                        className="collection-message-unread"
                        role="img"
                        aria-label="未读"
                      />
                    )}
                    <time>{n.time}</time>
                  </span>
                  <span
                    className="collection-notification-project"
                    data-i18n-dynamic={n.projectName ? "true" : undefined}
                  >
                    {n.projectName ||
                      (n.type === "system" ? "系统通知" : "项目通知")}
                  </span>
                  <span
                    className="collection-notification-description"
                    data-i18n-dynamic="true"
                  >
                    {n.text}
                  </span>
                </span>
                <CollectionIcon name="chevron" />
              </button>
            ))}
          {s.notificationsLoading && (
            <p className="collection-empty" role="status">
              正在读取通知…
            </p>
          )}
          {s.account && !s.account.loggedIn && (
            <div className="collection-empty">
              <p>登录后查看你的通知</p>
              <button
                className="account-text"
                onClick={() => s.loginForRecords()}
              >
                去登录
              </button>
            </div>
          )}
          {s.notificationsError && (
            <div className="collection-empty" role="alert">
              <p>{s.notificationsError}</p>
              <button
                type="button"
                className="account-text"
                onClick={() => s.retryNotifications?.()}
              >
                重新读取
              </button>
            </div>
          )}
          {!s.notificationsLoading &&
            !s.notificationsError &&
            (!s.account || s.account.loggedIn) &&
            !s.notificationsShown.length && (
              <div className="collection-empty">
                <CollectionIcon name="notification" />
                <p>
                  {s.notificationFilter === "all" ? "暂无通知" : "暂无此类通知"}
                </p>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
