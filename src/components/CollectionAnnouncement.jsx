import React from "react";
import ToolNavigation from "./ToolNavigation.jsx";
export default function CollectionAnnouncement({ scope: s }) {
  if (s.view !== "announcement") return null;
  const n = s.sourceMessage;
  return (
    <div className="collection-announcement-page">
      <ToolNavigation title="通知详情" onBack={() => s.back()} />
      {n?.body ? (
        <>
          <article className="collection-announcement-content">
            <p className="collection-announcement-meta">
              {n.type === "project" ? "项目通知" : "系统通知"}
            </p>
            <h2 data-i18n-dynamic="true">{n.title}</h2>
            <p className="collection-announcement-meta">
              <span data-i18n-dynamic={n.projectName ? "true" : undefined}>
                {n.projectName || "知拍"}
              </span>{" "}
              · {n.time}
            </p>
            {n.body.split("\n\n").map((text, i) => (
              <p key={i} data-i18n-dynamic="true">
                {text}
              </p>
            ))}
          </article>
          {n.projectId && (
            <footer className="collection-announcement-footer">
              <button
                className="collection-primary"
                onClick={() => s.openAnnouncementProject()}
              >
                查看项目
              </button>
            </footer>
          )}
        </>
      ) : (
        <div className="collection-empty" role="alert">
          <p>通知暂时无法查看，请返回通知中心重新读取。</p>
          <button className="account-text" onClick={() => s.back()}>
            返回通知中心
          </button>
        </div>
      )}
    </div>
  );
}
