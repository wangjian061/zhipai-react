import { collectionHistoryState, universityPath } from "../domain/collection-history.js";
import React from "react";
import { getStore } from "../runtime/state.js";

const entries = [
  {
    category: "graduate",
    href: universityPath,
    title: "毕业生采集",
    subtitle: "毕业图像采集",
    enKeyword: "Graduates",
    enSuffix: "",
    enSubtitle: "Graduation photo",
    asset: "graduate",
  },
  {
    category: "enrollment",
    title: "新生采集",
    subtitle: "大学入学证照",
    enKeyword: "Freshmen",
    enSuffix: "",
    enSubtitle: "Enrollment photo",
    asset: "enrollment",
  },
  {
    category: "association",
    title: "其它采集",
    subtitle: "机构行业证照",
    enTitle: "Others",
    enSubtitle: "Work & org photo",
    asset: "other",
  },
];
export default function HomeCollectionCard() {
  const isEnglish = !!getStore("i18n")?.isEnglish;
  return (
    <section
      className="collection-card home-collection-card home-collection-categories"
      aria-labelledby="home-collection-title"
    >
      <h2 id="home-collection-title">证照采集</h2>
      <div className="home-collection-grid">
        {entries.map((item) => (
          <a
            key={item.category}
            className="home-collection-category"
            data-category={item.category}
            draggable={false}
            href={item.href || `/?page=collection&view=projects&category=${item.category}&from=home&section=home`}
            onClick={(event) => {
              if (
                event.defaultPrevented ||
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              )
                return;
              event.preventDefault();
              history.pushState(
                collectionHistoryState(event.currentTarget.href),
                "",
                event.currentTarget.href,
              );
              window.dispatchEvent(new Event("zhipai-route"));
            }}
          >
            <span className="home-collection-art">
              <img
                src={`/assets/home-collection-${item.asset}-20261105.webp`}
                width="600"
                height="720"
                alt=""
                decoding="async"
                draggable="false"
              />
            </span>
            <span className="home-collection-caption">
              <strong>
                {isEnglish ? (
                  item.category === "association" ? (
                    item.enTitle
                  ) : (
                    <>
                      <span className="home-collection-keyword">
                        {item.enKeyword}
                      </span>
                      {item.enSuffix}
                    </>
                  )
                ) : item.category === "association" ? (
                  item.title
                ) : (
                  <>
                    <span className="home-collection-keyword">
                      {item.title.slice(0, -2)}
                    </span>
                    采集
                  </>
                )}
              </strong>
              <span>{isEnglish ? item.enSubtitle : item.subtitle}</span>
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}
