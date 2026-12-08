import { recentPhotos } from "../domain/photo-actions.js";
import { APP_CURRENT_VERSION } from "../domain/my.js";
import { resolveTeacherIdentity, openTeacherWorkbench } from "../domain/teacher.js";
import { getStore } from "../runtime/state.js";
import MyPhotoShowcase from "./MyPhotoShowcase.jsx";
import React from "react";

function Icon({ name, ...props }) {
  return (
    <svg aria-hidden="true" {...props}>
      <use href={`#i-${name}`} />
    </svg>
  );
}

// 机构采集管理特别入口卡：仅机构管理员/老师账号可见，带知拍品牌蓝底色与几何花纹，独立一行展示。
export function TeacherEntry({ identity }) {
  if (!identity || getStore("i18n")?.isEnglish) return null;
  const ongoing = identity.ongoingCount || 0;
  return (
    <div className="my-teacher-entry">
      <button
        type="button"
        className="my-teacher-card"
        onClick={() => openTeacherWorkbench()}
      >
        <svg
          className="my-teacher-pattern"
          viewBox="0 0 320 96"
          preserveAspectRatio="xMaxYMid slice"
          aria-hidden="true"
        >
          <circle cx="272" cy="18" r="56" />
          <circle cx="294" cy="76" r="42" />
          <path d="M226 16h12v12M296 16h12v12M226 80h12V68M296 80h12V68" />
          <circle cx="204" cy="24" r="2" className="my-teacher-dot" />
          <circle cx="216" cy="24" r="2" className="my-teacher-dot" />
          <circle cx="204" cy="36" r="2" className="my-teacher-dot" />
          <circle cx="216" cy="36" r="2" className="my-teacher-dot" />
        </svg>
        <span className="my-teacher-icon">
          <Icon name="workbench" />
        </span>
        <span className="my-teacher-copy">
          <strong className="my-teacher-title">采集管理</strong>
          <small className="my-teacher-org">{identity.orgName}</small>
        </span>
        <span
          className="my-teacher-badge"
          data-active={ongoing > 0 || undefined}
        >
          {ongoing > 0 ? `进行中 ${ongoing} 项` : "暂无进行中"}
        </span>
        <Icon name="chevron" className="my-teacher-chevron" />
      </button>
    </div>
  );
}

export default function MyOverview({ scope: s }) {
  if (s.myView !== "overview") return null;
  const account = s.$store.account;
  const isEnglish = !!(s.$store.i18n?.isEnglish ?? getStore("i18n")?.isEnglish);
  const teacherIdentity = isEnglish
    ? null
    : resolveTeacherIdentity(account, s.$store.teacher?.tasks);
  const library = s.$store.photoLibrary || { finished: [], ready: true };
  const recent = recentPhotos(library);
  const groups = [
    {
      label: "订单与服务",
      items: [
        {
          title: "我的订单",
          icon: "document",
          action: () => s.openOrders(),
        },
        {
          title: "客服中心",
          icon: "nav-service",
          action: () => s.showPanel("support"),
        },
        {
          title: "意见反馈",
          icon: "feedback",
          action: () => s.showPanel("feedback"),
        },
      ],
    },
    {
      label: "偏好与设置",
      items: [
        {
          title: "切换语言",
          icon: "language",
          detail: s.$store.i18n?.label || "简体中文",
          action: () => s.showPanel("language"),
        },
        {
          title: "账号安全",
          icon: "settings",
          action: () =>
            s.accountRoute(
              account.loggedIn ? "security" : "welcome",
              "/?page=my",
            ),
        },
        {
          title: "隐私协议",
          icon: "document",
          action: () => s.accountRoute("privacy", "/?page=my"),
        },
        { title: "分享知拍", icon: "share", action: () => s.openShare() },
        {
          title: "版本信息",
          icon: "book",
          detail: s.currentVersion || APP_CURRENT_VERSION,
          action: () => s.showPanel("version"),
        },
      ],
    },
  ];
  return (
    <div className="my-overview">
      <section
        className="my-personal-hero brand-page-header brand-page-header--info brand-page-sticky"
        data-over-content={s.headerOverContent}
        aria-label="个人账号"
      >
        <button
          className="my-profile-entry"
          onClick={() =>
            s.accountRoute(
              account.loggedIn ? "security" : "welcome",
              "/?page=my",
            )
          }
        >
          <span className="my-profile-avatar">
            <Icon name="user" />
          </span>
          <span className="my-profile-copy">
            <h1 className="brand-page-title">
              {account.loggedIn ? account.masked : "登录 / 注册"}
            </h1>
            <span className="brand-page-caption">
              {account.loggedIn ? "账号安全" : "登录后管理个人服务"}
              <Icon name="chevron" />
            </span>
          </span>
        </button>
        <span className="brand-page-mascot" aria-hidden="true">
          <img
            src="assets/bear-personal-center.png"
            width="1254"
            height="1254"
            alt=""
          />
        </span>
      </section>
      <div className="my-personal-content">
        <MyPhotoShowcase
          photos={recent}
          ready={library.ready}
          paused={s.page !== "my" || s.$store.photoActions?.opened}
          onOpen={(photo) => s.$store.photoActions?.show(photo)}
          onPrint={(photo) => s.openPrint?.(photo, "finished", "album")}
          onOutfit={(photo) => s.openPhotoTool?.("outfit", photo, "finished")}
          onMake={() =>
            s.openCamera ? s.openCamera("capture") : s.go("camera")
          }
          onDirectPrint={() => s.openPrint?.(null, null, "home")}
        />
        <TeacherEntry identity={teacherIdentity} />
        {groups.map((group) => (
          <section
            className="my-menu-group"
            key={group.label}
            aria-label={group.label}
          >
            <div className="my-menu-card">
              {group.items.map((item) => (
                <button
                  type="button"
                  className="my-menu-row"
                  key={item.title}
                  onClick={item.action}
                >
                  <span className="my-menu-icon">
                    <Icon name={item.icon} />
                  </span>
                  <span className="my-menu-label">{item.title}</span>
                  {item.detail && <small>{item.detail}</small>}
                  <Icon name="chevron" className="my-menu-chevron" />
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
